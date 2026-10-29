import os
import sys
import signal
import logging
from datetime import datetime, timezone

from pyspark.sql import SparkSession
from pyspark.sql.functions import col, from_json
from pyspark.sql.types import StructType, StructField, StringType, BooleanType

import pymongo
from pymongo import UpdateOne
from text_utils import clean_text, extract_keywords

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] [spark-streaming] %(message)s'
)
logger = logging.getLogger("spark_streaming")

# Configuration from environment variables
KAFKA_BOOTSTRAP_SERVERS = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "kafka:29092")
KAFKA_TOPIC = os.getenv("KAFKA_TOPIC", "raw-posts")
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://mongodb:27017/capstone")
MONGODB_COLLECTION = os.getenv("MONGODB_COLLECTION", "posts")
CHECKPOINT_DIR = os.getenv("CHECKPOINT_DIR", "/tmp/spark-checkpoints/raw-posts")
TRIGGER_INTERVAL = os.getenv("SPARK_TRIGGER_PROCESSING_TIME", "2 seconds")
ML_SERVICE_URL = os.getenv("ML_SERVICE_URL", "http://ml-service:8000")
ML_SERVICE_TIMEOUT = float(os.getenv("ML_SERVICE_TIMEOUT_SECS", "3.0"))

# Explicit schema matching messages published to raw-posts
RAW_POST_SCHEMA = StructType([
    StructField("externalId", StringType(), True),
    StructField("source", StringType(), True),
    StructField("title", StringType(), True),
    StructField("text", StringType(), True),
    StructField("url", StringType(), True),
    StructField("author", StringType(), True),
    StructField("timestamp", StringType(), True),
    StructField("ingestionMode", StringType(), True),
    StructField("isSimulated", BooleanType(), True),
])

def get_mongo_collection():
    """Returns a connected pymongo collection."""
    client = pymongo.MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
    # Parse DB name from URI path or default to 'capstone'
    db_name = "capstone"
    try:
        parsed_path = client.get_default_database()
        if parsed_path is not None:
            db_name = parsed_path.name
    except Exception:
        pass
    db = client[db_name]
    return client, db[MONGODB_COLLECTION]

def parse_iso_timestamp(ts_str):
    """Safely parses ISO timestamp string into UTC datetime object."""
    if not ts_str:
        return datetime.now(timezone.utc)
    try:
        clean_ts = str(ts_str).strip().replace('Z', '+00:00')
        dt = datetime.fromisoformat(clean_ts)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return datetime.now(timezone.utc)

def query_ml_batch_inference(items):
    """
    Sends a bounded batch of texts to the ML inference service.
    Returns a dictionary mapping record id -> prediction dict.
    If the ML service is unreachable or errors, logs an explicit warning
    and returns empty dict (unprocessed records are NOT marked as analyzed).
    """
    if not items or not ML_SERVICE_URL:
        return {}

    try:
        import urllib.request
        import json

        endpoint = f"{ML_SERVICE_URL.rstrip('/')}/predict_batch"
        payload = json.dumps({"items": items}).encode("utf-8")
        req = urllib.request.Request(
            endpoint,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=ML_SERVICE_TIMEOUT) as resp:
            if resp.status == 200:
                body = json.loads(resp.read().decode("utf-8"))
                if body.get("success") and "predictions" in body:
                    return {str(p["id"]): p for p in body["predictions"]}
        logger.warning(f"ML service returned non-200 status or malformed body: status={resp.status}")
        return {}
    except Exception as e:
        logger.warning(
            f"Temporary ML service communication failure ({type(e).__name__}: {e}). "
            f"Records will be stored with deterministic features; sentiment marked as unclassified."
        )
        return {}

def process_micro_batch(batch_df, epoch_id):
    """
    ForeachBatch writer:
    1. Collects rows from the micro-batch DataFrame.
    2. Filters malformed records safely without crashing the stream.
    3. Executes bounded batch inference against the ML service.
    4. Computes deterministic text features (cleanedText, keywords, textLength, wordCount).
    5. Executes idempotent MongoDB upserts using UpdateOne with $set and $setOnInsert.
    """
    row_count = batch_df.count()
    if row_count == 0:
        logger.info(f"Batch {epoch_id}: Empty batch (0 records), skipping.")
        return

    logger.info(f"Batch {epoch_id}: Processing {row_count} records from Kafka...")
    rows = batch_df.collect()

    client = None
    try:
        client, collection = get_mongo_collection()
        operations = []
        malformed_count = 0

        # Step 1: Pre-validate and gather valid items for batch ML inference
        valid_items_for_ml = []
        valid_rows_data = []

        for row in rows:
            data = row.asDict() if hasattr(row, 'asDict') else dict(row)
            external_id = data.get("externalId") or data.get("kafka_key")
            source = data.get("source")

            # Validate mandatory identifiers
            if not external_id or not source:
                malformed_count += 1
                logger.warning(
                    f"Batch {epoch_id}: Skipping malformed record (externalId={external_id}, source={source}, "
                    f"offset={data.get('offset')}, partition={data.get('partition')})"
                )
                continue

            raw_text = data.get("text") or data.get("title") or ""
            valid_items_for_ml.append({"id": str(external_id).strip(), "text": str(raw_text)[:5000]})
            valid_rows_data.append((data, str(external_id).strip(), str(source).strip(), raw_text))

        # Step 2: Query bounded batch inference from ML service
        ml_predictions = {}
        if valid_items_for_ml:
            ml_predictions = query_ml_batch_inference(valid_items_for_ml)
            logger.info(
                f"Batch {epoch_id}: ML inference completed ({len(ml_predictions)}/{len(valid_items_for_ml)} classified)"
            )

        # Step 3: Build idempotent upsert operations
        now_utc = datetime.now(timezone.utc)

        for data, external_id, source, raw_text in valid_rows_data:
            cleaned = clean_text(raw_text)
            keywords = extract_keywords(cleaned, max_keywords=5)
            text_length = len(cleaned)
            word_count = len(cleaned.split()) if cleaned else 0
            ts_parsed = parse_iso_timestamp(data.get("timestamp"))

            filter_query = {
                "source": source,
                "externalId": external_id,
            }

            # Fields to add or update during enrichment (never overwrites existing text with null)
            set_fields = {
                "cleanedText": cleaned,
                "keywords": keywords,
                "textLength": text_length,
                "wordCount": word_count,
                "processedAt": now_utc,
                "updatedAt": now_utc,
            }

            # Attach ML predictions if available; otherwise leave unclassified (do not invent sentiment)
            pred = ml_predictions.get(external_id)
            if pred:
                set_fields["sentiment"] = pred["sentiment"]
                set_fields["confidence"] = pred["confidence"]
                set_fields["sentimentScore"] = pred["sentiment_score"]
                set_fields["topic"] = pred["topic"]
                set_fields["modelName"] = pred["model_name"]
                set_fields["modelVersion"] = pred["model_version"]
                set_fields["processedBy"] = "spark+ml-service"
                if pred.get("keywords"):
                    merged_kw = list(dict.fromkeys(keywords + pred["keywords"]))[:5]
                    set_fields["keywords"] = merged_kw
            else:
                set_fields["processedBy"] = "spark-structured-streaming-3.5.1"

            if data.get("ingestionMode"):
                set_fields["ingestionMode"] = str(data["ingestionMode"]).strip()
            if data.get("isSimulated") is not None:
                set_fields["isSimulated"] = bool(data["isSimulated"])

            # Fields set ONLY if this is a newly inserted record not previously persisted
            set_on_insert = {
                "source": source,
                "externalId": external_id,
                "text": raw_text,
                "timestamp": ts_parsed,
                "createdAt": now_utc,
            }
            if data.get("author"):
                set_on_insert["author"] = str(data["author"]).strip()
            if data.get("title"):
                set_on_insert["title"] = str(data["title"]).strip()
            if data.get("url"):
                set_on_insert["url"] = str(data["url"]).strip()
            if data.get("ingestionMode"):
                set_on_insert["ingestionMode"] = str(data["ingestionMode"]).strip()
            if data.get("isSimulated") is not None:
                set_on_insert["isSimulated"] = bool(data["isSimulated"])

            op = UpdateOne(
                filter_query,
                {
                    "$set": set_fields,
                    "$setOnInsert": set_on_insert,
                },
                upsert=True
            )
            operations.append(op)

        if operations:
            bulk_result = collection.bulk_write(operations, ordered=False)
            logger.info(
                f"Batch {epoch_id} COMPLETE: {len(operations)} operations executed "
                f"(upserted: {bulk_result.upserted_count}, modified/enriched: {bulk_result.modified_count}, "
                f"matched: {bulk_result.matched_count}, malformed skipped: {malformed_count}, "
                f"ML classified: {len(ml_predictions)})"
            )
        else:
            logger.info(f"Batch {epoch_id}: 0 valid operations to execute ({malformed_count} malformed).")

    except Exception as err:
        logger.error(f"Batch {epoch_id} FAILED during MongoDB bulk write: {err}", exc_info=True)
        # Re-raise to let Spark trigger retry recovery according to Structured Streaming semantics
        raise err
    finally:
        if client:
            client.close()

def main():
    logger.info("Initializing Capstone Spark Structured Streaming Worker...")
    logger.info(f"Kafka Bootstrap Servers: {KAFKA_BOOTSTRAP_SERVERS}")
    logger.info(f"Kafka Topic: {KAFKA_TOPIC}")
    logger.info(f"Checkpoint Directory: {CHECKPOINT_DIR}")

    # Build SparkSession
    spark = SparkSession.builder \
        .appName("CapstoneSparkStructuredStreaming") \
        .config("spark.sql.shuffle.partitions", "2") \
        .config("spark.sql.streaming.forceDeleteTempCheckpointLocation", "true") \
        .getOrCreate()

    spark.sparkContext.setLogLevel("WARN")

    # Read stream from Kafka
    logger.info(f"Subscribing to Kafka topic: {KAFKA_TOPIC} (startingOffsets: earliest)...")
    kafka_stream = spark.readStream \
        .format("kafka") \
        .option("kafka.bootstrap.servers", KAFKA_BOOTSTRAP_SERVERS) \
        .option("subscribe", KAFKA_TOPIC) \
        .option("startingOffsets", "earliest") \
        .option("failOnDataLoss", "false") \
        .load()

    # Parse JSON payload
    parsed_stream = kafka_stream.select(
        col("key").cast("string").alias("kafka_key"),
        col("value").cast("string").alias("json_payload"),
        col("topic"),
        col("partition"),
        col("offset"),
        col("timestamp").alias("kafka_timestamp")
    ).withColumn("parsed", from_json(col("json_payload"), RAW_POST_SCHEMA)) \
     .select(
        col("kafka_key"),
        col("partition"),
        col("offset"),
        col("parsed.externalId").alias("externalId"),
        col("parsed.source").alias("source"),
        col("parsed.title").alias("title"),
        col("parsed.text").alias("text"),
        col("parsed.url").alias("url"),
        col("parsed.author").alias("author"),
        col("parsed.timestamp").alias("timestamp")
    )

    # Start streaming query with foreachBatch sink
    logger.info("Starting streaming query with MongoDB foreachBatch sink...")
    query = parsed_stream.writeStream \
        .foreachBatch(process_micro_batch) \
        .outputMode("update") \
        .trigger(processingTime=TRIGGER_INTERVAL) \
        .option("checkpointLocation", CHECKPOINT_DIR) \
        .start()

    # Handle termination signals
    def shutdown_handler(signum, frame):
        logger.info(f"Received termination signal ({signum}), stopping streaming query gracefully...")
        query.stop()
        spark.stop()
        logger.info("Spark Structured Streaming query terminated cleanly.")
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown_handler)
    signal.signal(signal.SIGTERM, shutdown_handler)

    logger.info("Spark Structured Streaming pipeline is active and listening for Kafka records.")
    query.awaitTermination()

if __name__ == "__main__":
    main()

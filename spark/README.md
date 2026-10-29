# Apache Spark Structured Streaming Worker (Phase 6)

## 1. Overview
The Spark Structured Streaming worker is an automated stream-processing component that consumes raw messages from the Apache Kafka topic `raw-posts`, parses the JSON payload according to an explicit schema, extracts deterministic text features, and idempotently upserts enriched records into MongoDB (`capstone.posts`).

```
Kafka (`raw-posts`)
       │ (JSON stream: externalId, source, text, author, timestamp, url)
       ▼
Spark Structured Streaming (`spark-worker`)
       │
       ├─► Schema Validation & Malformed Message Filter
       │
       ├─► Deterministic Feature Engineering:
       │     • `cleanedText`: HTML tag stripping, entity decoding, whitespace normalization
       │     • `textLength`: character count
       │     • `wordCount`: token count
       │     • `keywords`: top 5 frequency-based candidate keywords (stopwords removed)
       │     • `processedBy`: "spark-structured-streaming-3.5.1"
       │     • `processedAt`: UTC processing timestamp
       │
       ▼ (foreachBatch Idempotent Upsert)
MongoDB (`capstone.posts`)
```

---

## 2. Configuration & Network Endpoints

| Component | Network Endpoint | Description |
|-----------|------------------|-------------|
| Kafka Broker | `kafka:29092` | Internal Docker listener on `capstone-network` |
| Kafka Topic | `raw-posts` | Source stream topic |
| MongoDB | `mongodb://mongodb:27017/capstone` | Target MongoDB database |
| Collection | `posts` | Target collection (reused by Express backend) |
| Checkpoint Dir | `/tmp/spark-checkpoints/raw-posts` | Persisted on named Docker volume `spark_checkpoints` |
| Micro-batch Trigger | `2 seconds` | Processing interval |

---

## 3. Key Design Decisions

### Idempotent Upsert via PyMongo `foreachBatch`
- **Rationale**: The official `mongo-spark-connector` performs batch appends or whole-document replacements, which can overwrite existing ingestion fields with nulls or generate duplicate documents.
- **Implementation**: The PySpark `foreachBatch` writer executes `pymongo.UpdateOne(filter, {"$set": ..., "$setOnInsert": ...}, upsert=True)`.
  - Filter: `{"source": record.source, "externalId": record.externalId}`.
  - `$set`: updates `cleanedText`, `keywords`, `textLength`, `wordCount`, `processedAt`, `processedBy`, `updatedAt`.
  - `$setOnInsert`: only sets base fields (`text`, `author`, `timestamp`, `createdAt`) if the record was not previously saved by the backend ingestion pipeline.
  - Existing MongoDB `_id` and document creation timestamps are fully preserved.

### Checkpointing & Fault Tolerance
- Checkpoints are saved to durable Docker named volume `spark_checkpoints` (`/tmp/spark-checkpoints/raw-posts`).
- On worker crash or container restart, Spark resumes exactly from the last committed Kafka partition offsets.
- Failed micro-batch database writes raise an exception, preventing offset commits and triggering Spark's built-in retry mechanism.

### Malformed Record Isolation
- The JSON stream is parsed with `from_json` using an explicit `RAW_POST_SCHEMA`.
- Records missing mandatory `externalId` or `source` are logged as warnings and skipped without crashing the streaming query.

---

## 4. Operation Commands

### Start the Worker
```powershell
docker compose up -d spark-worker
```

### Inspect Streaming Logs in Real Time
```powershell
docker compose logs -f spark-worker
```

### Stop the Worker
```powershell
docker compose stop spark-worker
```

### Inspect Processed Records in MongoDB
```powershell
docker exec mongodb mongosh capstone --eval "db.posts.find({ processedBy: { \$exists: true } }).limit(2).pretty()"
```

---

## 5. Known Limitations
- Keyword extraction is frequency-based with stopword filtering; full NLP semantic sentiment classification is scheduled for Phase 7 (ML Service).
- Dual-write across Kafka and MongoDB during edge outages remains subject to the delivery semantics established in Phase 5.

import json
import time
import logging
from typing import Optional, Dict, Any, List
from kafka import KafkaProducer
from kafka.errors import KafkaError

try:
    from .queue import SQLiteDurableQueue
except (ImportError, ValueError):
    from queue import SQLiteDurableQueue

logger = logging.getLogger("edge_publisher")

class KafkaDurablePublisher:
    """
    Manages resilient transmission of queued edge records to the Kafka cluster.
    
    EXACTLY-ONCE SEMANTICS NOTE:
    Broker acknowledgements confirm that records were successfully persisted to the
    'raw-posts' topic. However, broker acks alone do NOT guarantee end-to-end exactly-once
    processing across network partitions or sudden restarts (at-least-once delivery).
    True end-to-end idempotency is guaranteed by the downstream Spark consumer which
    uses stable externalIds for deterministic MongoDB upserts ($set / $setOnInsert).
    """

    def __init__(
        self,
        bootstrap_servers: str = "localhost:9092",
        topic: str = "raw-posts",
        timeout_secs: float = 4.0,
        base_backoff_secs: float = 1.0,
        max_backoff_secs: float = 30.0,
        backoff_factor: float = 2.0,
    ):
        self.bootstrap_servers = bootstrap_servers
        self.topic = topic
        self.timeout_secs = timeout_secs
        self.base_backoff_secs = base_backoff_secs
        self.max_backoff_secs = max_backoff_secs
        self.backoff_factor = backoff_factor

        self._producer: Optional[KafkaProducer] = None
        self._current_backoff = base_backoff_secs
        self._next_retry_time = 0.0
        self._connected = False

    def _ensure_producer(self) -> bool:
        """Lazily connects or reconnects to Kafka broker with backoff."""
        now = time.time()
        if now < self._next_retry_time:
            return False

        if self._producer is not None:
            return True

        try:
            logger.info(f"Connecting Kafka producer to {self.bootstrap_servers}...")
            self._producer = KafkaProducer(
                bootstrap_servers=self.bootstrap_servers,
                request_timeout_ms=int(self.timeout_secs * 1000),
                acks="all",  # Wait for all in-sync replicas to acknowledge
                retries=2,
                max_block_ms=3000,
                key_serializer=lambda k: k.encode("utf-8") if isinstance(k, str) else k,
                value_serializer=lambda v: json.dumps(v).encode("utf-8") if not isinstance(v, (str, bytes)) else v,
            )
            self._connected = True
            self._current_backoff = self.base_backoff_secs
            logger.info("Kafka producer successfully connected.")
            return True
        except Exception as err:
            self._connected = False
            self._producer = None
            self._next_retry_time = now + self._current_backoff
            logger.warning(
                f"Kafka broker unreachable ({err}). Backing off for {self._current_backoff:.1f}s. "
                "Records will remain safely buffered in local SQLite queue."
            )
            self._current_backoff = min(self._current_backoff * self.backoff_factor, self.max_backoff_secs)
            return False

    def is_connected(self) -> bool:
        return self._connected and self._producer is not None

    def close(self):
        """Flushes and closes the Kafka producer."""
        if self._producer is not None:
            try:
                self._producer.flush(timeout=3)
                self._producer.close(timeout=3)
            except Exception:
                pass
            self._producer = None
            self._connected = False

    def deliver_batch(self, queue: SQLiteDurableQueue, batch_size: int = 50) -> Dict[str, int]:
        """
        Drains pending records from the local SQLite queue and publishes them to Kafka.
        
        CRITICAL SAFETY:
        Records are ONLY marked as delivered after confirmed broker acknowledgement
        (future.get() completes with metadata). If broker is offline, the batch aborts
        and records remain pending for future retry.
        """
        pending_items = queue.get_pending_batch(limit=batch_size)
        if not pending_items:
            return {"delivered": 0, "failed": 0, "pending": 0}

        if not self._ensure_producer():
            for item in pending_items:
                queue.mark_failed_attempt(item["id"], f"Broker unreachable: {self.bootstrap_servers}")
            return {"delivered": 0, "failed": len(pending_items), "pending": len(pending_items)}

        delivered_ids: List[int] = []
        failed_count = 0

        for item in pending_items:
            record_id = item["id"]
            external_id = item["external_id"]
            payload = item["payload"]

            try:
                # Synchronous send with acknowledgement check
                future = self._producer.send(
                    self.topic,
                    key=external_id,
                    value=payload,
                )
                # Block for broker confirmation
                record_metadata = future.get(timeout=self.timeout_secs)
                delivered_ids.append(record_id)
                logger.debug(
                    f"Delivered {external_id} -> topic '{record_metadata.topic}' "
                    f"p:{record_metadata.partition} offset:{record_metadata.offset}"
                )
            except Exception as err:
                failed_count += 1
                error_msg = str(err)
                logger.warning(f"Failed to publish record {external_id} to Kafka: {error_msg}")
                queue.mark_failed_attempt(record_id, error_msg)

                # Broker connection likely severed; trigger backoff and abort remaining batch
                self.close()
                self._next_retry_time = time.time() + self._current_backoff
                self._current_backoff = min(self._current_backoff * self.backoff_factor, self.max_backoff_secs)
                break

        # Atomically mark confirmed records as delivered in SQLite
        if delivered_ids:
            queue.mark_delivered(delivered_ids)
            logger.info(f"Confirmed delivery of {len(delivered_ids)} records to Kafka.")

        stats = queue.get_stats()
        return {
            "delivered": len(delivered_ids),
            "failed": failed_count,
            "pending": stats["queued"],
        }

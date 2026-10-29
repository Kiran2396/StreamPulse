import os
import json
import sqlite3
import logging
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List

logger = logging.getLogger("edge_queue")

class SQLiteDurableQueue:
    """
    Durable offline queue backed by SQLite with transactional guarantees (WAL mode).
    Stores edge records locally during network or Kafka broker outages.
    Guarantees no records are lost across crashes or sudden reboots.
    """

    def __init__(self, db_path: str = "edge/data/edge_queue.db", max_queue_size: int = 5000):
        self.db_path = db_path
        self.max_queue_size = max_queue_size
        self._init_db()

    @contextmanager
    def _connection(self):
        """Creates a thread-safe connection with WAL mode and ensures proper closure."""
        os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA synchronous = NORMAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_db(self):
        """Initializes tables and indexes if they do not exist."""
        with self._connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS queue_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    external_id TEXT UNIQUE NOT NULL,
                    source TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    status TEXT NOT NULL CHECK(status IN ('pending', 'delivered', 'failed')),
                    attempts INTEGER NOT NULL DEFAULT 0,
                    last_error TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    delivered_at TEXT
                );
            """)
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_queue_status_id 
                ON queue_records (status, id ASC);
            """)
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_queue_external_id 
                ON queue_records (external_id);
            """)

    def enqueue(self, record: Dict[str, Any]) -> bool:
        """
        Enqueues a record into the durable local queue.
        
        Idempotency:
        Uses externalId as unique constraint. Duplicate externalIds are rejected
        to ensure no duplicate records enter the pipeline.
        
        Returns:
            True if inserted, False if duplicate or queue is full.
        """
        external_id = record.get("externalId")
        if not external_id:
            raise ValueError("Record must contain a non-empty externalId.")

        source = record.get("source", "edge-collector")
        now_utc = datetime.now(timezone.utc).isoformat()
        payload_str = json.dumps(record)

        with self._connection() as conn:
            # Check maximum queue capacity
            cur = conn.cursor()
            cur.execute("SELECT COUNT(*) FROM queue_records WHERE status = 'pending';")
            pending_count = cur.fetchone()[0]
            if pending_count >= self.max_queue_size:
                logger.warning(
                    f"Local queue has reached max capacity ({self.max_queue_size} pending records). "
                    f"Rejecting record {external_id} until queue is drained."
                )
                return False

            try:
                cur.execute(
                    """
                    INSERT INTO queue_records (
                        external_id, source, payload, status, attempts, created_at, updated_at
                    ) VALUES (?, ?, ?, 'pending', 0, ?, ?);
                    """,
                    (external_id, source, payload_str, now_utc, now_utc),
                )
                return True
            except sqlite3.IntegrityError:
                # Duplicate external_id
                logger.debug(f"Duplicate record ignored (externalId already in queue): {external_id}")
                return False

    def get_pending_batch(self, limit: int = 50) -> List[Dict[str, Any]]:
        """
        Retrieves a batch of pending records in FIFO order for transmission.
        Does NOT alter status or delete records.
        """
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                SELECT id, external_id, source, payload, attempts, created_at
                FROM queue_records
                WHERE status = 'pending'
                ORDER BY id ASC
                LIMIT ?;
                """,
                (limit,),
            )
            rows = cur.fetchall()
            results = []
            for row in rows:
                results.append({
                    "id": row["id"],
                    "external_id": row["external_id"],
                    "source": row["source"],
                    "payload": json.loads(row["payload"]),
                    "attempts": row["attempts"],
                    "created_at": row["created_at"],
                })
            return results

    def mark_delivered(self, record_ids: List[int]):
        """
        Marks records as successfully delivered after confirmed Kafka broker acknowledgement.
        CRITICAL: Never delete or mark delivered before broker acks!
        """
        if not record_ids:
            return

        now_utc = datetime.now(timezone.utc).isoformat()
        placeholders = ",".join("?" for _ in record_ids)
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute(
                f"""
                UPDATE queue_records
                SET status = 'delivered',
                    delivered_at = ?,
                    updated_at = ?
                WHERE id IN ({placeholders});
                """,
                [now_utc, now_utc] + record_ids,
            )

    def mark_failed_attempt(self, record_id: int, error_message: str, max_attempts: int = 10):
        """
        Increments attempt count and records failure reason.
        If attempts exceed max_attempts, marks status as 'failed'.
        """
        now_utc = datetime.now(timezone.utc).isoformat()
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                UPDATE queue_records
                SET attempts = attempts + 1,
                    last_error = ?,
                    updated_at = ?,
                    status = CASE WHEN attempts + 1 >= ? THEN 'failed' ELSE 'pending' END
                WHERE id = ?;
                """,
                (error_message[:500], now_utc, max_attempts, record_id),
            )

    def get_stats(self) -> Dict[str, int]:
        """Returns counts for queued (pending), delivered, failed, and total records."""
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute("""
                SELECT 
                    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS queued,
                    SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered,
                    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
                    COUNT(*) AS total
                FROM queue_records;
            """)
            row = cur.fetchone()
            return {
                "queued": row["queued"] or 0,
                "delivered": row["delivered"] or 0,
                "failed": row["failed"] or 0,
                "total": row["total"] or 0,
            }

    def prune_delivered(self, keep_last_n: int = 1000):
        """Prunes old delivered records to prevent unbounded database growth on edge devices."""
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                DELETE FROM queue_records
                WHERE status = 'delivered'
                  AND id NOT IN (
                      SELECT id FROM queue_records
                      WHERE status = 'delivered'
                      ORDER BY id DESC
                      LIMIT ?
                  );
                """,
                (keep_last_n,),
            )

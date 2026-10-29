# Edge Collector with Durable Offline Buffering

The **Edge Collector** is a resilient edge ingestion service designed for field deployment (e.g., Raspberry Pi devices or edge gateway nodes). It acquires sensor telemetry and posts, buffers them locally in a transactional SQLite queue when connectivity is severed, and automatically transmits pending records to Kafka upon reconnection.

---

## 1. Architecture Overview

```
[Acquisition Adapter]
  (Simulated / Future RPi Hardware)
         │
         ▼
[SQLite Durable Queue] ◄── WAL Mode, Immediate Transactions, Duplicate Suppression
  (`edge/data/edge_queue.db`)
         │
         ▼ (FIFO Batch Drain)
[Kafka Durable Publisher] ──► [Kafka: `raw-posts`] ──► [Spark Streaming] ──► [MongoDB]
  (Synchronous Broker Acks)
```

### Key Capabilities
- **Durable Local Buffering**: Uses SQLite in Write-Ahead Logging (`WAL`) mode with atomic transactions so power cuts or crashes cannot lose queued records.
- **Offline Resilience**: When Kafka is unreachable, new records remain safely stored in the `pending` state; the collector applies bounded exponential backoff without crashing.
- **Broker Acknowledgement Verification**: Records are **only** marked `delivered` after the Kafka broker returns confirmed partition and offset metadata (`future.get()`).
- **Deduplication**: Rejects duplicate records using a `UNIQUE` constraint on `externalId`.
- **Downstream Schema Compatibility**: Emits normalized records conforming to `RawPostMessage` (`externalId`, `source`, `title`, `text`, `timestamp`, `author`, `url`), processed seamlessly by Spark and the NLP service.

---

## 2. Exactly-Once Processing Note

> [!NOTE]
> Kafka producer acknowledgements (`acks="all"`) verify that records have been committed to the broker log. However, broker acknowledgements alone do **not** guarantee end-to-end exactly-once semantics across network partitions (at-least-once edge delivery). 
> 
> End-to-end idempotency is achieved downstream by the **Apache Spark Structured Streaming** job, which executes idempotent MongoDB upserts (`UpdateOne` with `$set` / `$setOnInsert`) keyed on `externalId`.

---

## 3. Hardware Compliance & Demarcation

> [!IMPORTANT]
> - By default, the collector uses `SimulatedSensorAdapter` to generate synthetic telemetry and observation text for local testing.
> - `RaspberryPiSensorAdapter` is an extensible stub for physical GPIO / I2C sensors (e.g., BME280, DHT22).
> - In compliance with capstone requirements: **The system does NOT claim to collect physical sensor measurements unless physical hardware is connected and initialized on a Raspberry Pi host.**

---

## 4. Configuration & Environment Variables

| Variable | Default | Description |
|---|---|---|
| `KAFKA_BOOTSTRAP_SERVERS` | `localhost:9092` | Kafka broker address (`kafka:29092` in container) |
| `KAFKA_TOPIC` | `raw-posts` | Target ingestion topic |
| `EDGE_DB_PATH` | `edge/data/edge_queue.db` | Local SQLite database file path |
| `EDGE_DEVICE_ID` | `edge-node-01` | Unique edge node identifier |
| `EDGE_ACQUISITION_INTERVAL` | `3.0` | Seconds between sensor acquisition cycles |
| `EDGE_FLUSH_INTERVAL` | `1.0` | Seconds between Kafka flush cycles |
| `EDGE_MAX_QUEUE_SIZE` | `5000` | Maximum pending records stored locally |

---

## 5. Setup & Execution

### Option A: Local Host Execution (Recommended)

1. **Install Dependencies**:
   ```bash
   pip install -r edge/requirements.txt
   ```

2. **Check Queue Status**:
   ```bash
   python -m edge --status
   ```

3. **Run Single Acquisition & Flush Cycle**:
   ```bash
   python -m edge --run-once
   ```

4. **Start Continuous Collector Service**:
   ```bash
   python -m edge --acquisition-interval 3.0 --flush-interval 1.0
   ```

5. **Drain Pending Queue Only** (No new acquisitions):
   ```bash
   python -m edge --drain-only
   ```

6. **Run Resilience & Offline Buffering Tests**:
   ```bash
   python -m unittest edge/test_edge.py
   python edge/verify_edge_resilience.py
   ```

### Option B: Optional Docker Container

Build and run using the internal container network:
```bash
docker build -t capstone-edge-collector:1.0.0 edge/
docker run -d --name edge-collector \
  --network capstone_project_app-network \
  -e KAFKA_BOOTSTRAP_SERVERS="kafka:29092" \
  -v edge_data:/app/data \
  capstone-edge-collector:1.0.0
```

---

## 6. SQLite Database Schema

```sql
CREATE TABLE queue_records (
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
CREATE INDEX idx_queue_status_id ON queue_records (status, id ASC);
CREATE INDEX idx_queue_external_id ON queue_records (external_id);
```

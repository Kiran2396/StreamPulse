# Phase 5 — Kafka Integration Walkthrough & Verification Report

## 1. Overview
In **Phase 5**, Apache Kafka was integrated into the ingestion pipeline between data normalization/validation and MongoDB persistence.

```
Hacker News API
   → Adapter (`HackerNewsAdapter`)
   → Mapper (`HackerNewsMapper`)
   → Validation (`IngestionValidator`)
   → Duplicate Detection (`Post.findOne`)
   → MongoDB Persistence (`new Post().save()`)
   → Kafka Producer (`KafkaService` → topic: `raw-posts`)
   → Express API (`/api/posts`, `/api/health`, `/api/ingestion/run`)
```

---

## 2. Infrastructure & Configuration
- **Kafka Service**: Docker container `kafka` running official `apache/kafka:3.7.0` in KRaft mode.
- **Port Mapping**: Host port `9092` mapped to broker listener `EXTERNAL://localhost:9092`.
- **Application Topic**: `raw-posts` (1 partition, replication factor 1).
- **Client Configuration** (`.env` and `backend/src/config/index.ts`):
  ```env
  KAFKA_BROKER=localhost:9092
  KAFKA_CLIENT_ID=capstone-backend
  KAFKA_TOPIC=raw-posts
  ```

---

## 3. Investigation & Resolution of Issues

### Issue 1: Health Endpoint Reported Kafka Connected While Kafka Was Stopped
- **Root Cause**:
  `GET /api/health` was synchronous and inspected `kafkaService.isConnected()`, which returned an in-memory boolean flag (`this.connected`) initialized at server startup. KafkaJS producer maintains a connection pool and does not run continuous background polling on idle sockets. When the Kafka container was stopped, no publishing was in-flight and no event listener or network query was dispatched by `/api/health`, leaving the stale `true` flag unchanged.
- **Fix Implemented**:
  1. Configured a dedicated `healthKafka` client in `backend/src/kafka/kafka.client.ts` with 0 retries and a 2000ms timeout.
  2. Implemented `checkHealth()` on `KafkaService` in `backend/src/kafka/kafka.service.ts` that actively probes the Kafka broker via `admin.describeCluster()`.
  3. Made `GET /api/health` in `backend/src/app.ts` asynchronous, awaiting `kafkaService.checkHealth()`.
  4. Added listener for `this.producer.events.DISCONNECT` and `setConnected(status)` in `backend/src/kafka/kafka.producer.ts`.
- **Verification**:
  - When Kafka is stopped: `GET /api/health` returns:
    ```json
    {"success":true,"data":{"status":"degraded","service":"backend","database":"connected","kafka":"disconnected"}}
    ```
  - When Kafka is running: `GET /api/health` returns:
    ```json
    {"success":true,"data":{"status":"ok","service":"backend","database":"connected","kafka":"connected"}}
    ```

### Issue 2: Duplicate Runs Returned `kafkaPublished: 0, kafkaFailed: 0` Without Exercising Publishing
- **Root Cause**:
  When all fetched posts are already stored in MongoDB, duplicate detection properly skips them before Kafka publishing. Consequently, `duplicates: 10, kafkaPublished: 0, kafkaFailed: 0`. While duplicate suppression worked as designed, it did not exercise Kafka publishing or test partial failure when all top 10 items were duplicates.
- **Fix Implemented**:
  1. Preserved duplicate suppression: duplicates are strictly skipped and never republished.
  2. In `backend/src/ingestion/ingestion.service.ts`, persist newly accepted records to MongoDB first (`inserted++`), then publish to Kafka.
  3. If Kafka fails, accurately record partial failure (`kafkaFailed++`, `kafkaPublished: 0`).
  4. In `backend/src/controllers/ingestion.controller.ts`, return HTTP 207 Multi-Status with a detailed warning on partial failures: `"Partial failure: N record(s) persisted to MongoDB, but N record(s) failed to publish to Kafka broker."`
  5. Added connection cooldown in `KafkaProducerManager` (`lastConnectFailureTime` with 10s cooldown) so consecutive records during a Kafka outage fail immediately rather than waiting for repetitive connection timeout retries.
  6. Added an informative message when all items are duplicates: `"All fetched records are duplicates; none republished."`
  7. Added automated test runner in `backend/package.json`: `npm run test:kafka` (`backend/src/scripts/verify-kafka-health.ts`), which actively tests broker reachability and publishes a verified test message.
  8. Verified with higher limit (`limit=65`) to ingest 11 newly accepted stories, proving live delivery: `inserted: 11, kafkaPublished: 11, duplicates: 54, failed: 0`.

---

## 4. Message Schema & Keying
Published records follow the exact normalized schema without MongoDB internal metadata (`_id`, `__v`):
- **Kafka Message Key**: `record.externalId`
- **Kafka Message Payload**:
  ```json
  {
    "externalId": "50220322",
    "source": "hacker-news",
    "title": "I wish restaurants would stop asking for my phone number",
    "text": "I wish restaurants would stop asking for my phone number",
    "url": "https://www.theatlantic.com/culture/2026/10/restaurant-phone-number-question/688926/",
    "author": "bookofjoe",
    "timestamp": "2026-10-24T11:39:52.000Z"
  }
  ```

---

## 5. Verification Steps & Real Outputs

### A. Topic Verification
Command:
```powershell
docker exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic raw-posts
```
Output:
```text
Topic: raw-posts	TopicId: jbVW0_iuS8CtQ3xlCFg3dQ	PartitionCount: 1	ReplicationFactor: 1	Configs: 
	Topic: raw-posts	Partition: 0	Leader: 1	Replicas: 1	Isr: 1
```

### B. Automated Kafka Test Script
Command:
```powershell
cd backend && npm.cmd run test:kafka
```
Output:
```text
[test:kafka] Starting Kafka verification tests...
[test:kafka] 1. Checking active broker health...
[test:kafka] Broker active health check: PASSED (reachable)
[test:kafka] 2. Publishing verified test record...
[kafka-producer] Connecting to broker(s): localhost:9092...
[kafka-producer] Successfully connected to Kafka broker.
[test:kafka] Publish result: {
  "externalId": "health-verify-1792845651433",
  "success": true,
  "topic": "raw-posts",
  "partition": 0,
  "offset": "48"
}
[kafka-producer] Disconnecting from Kafka...
[kafka-producer] Disconnected successfully.
[test:kafka] Successfully confirmed delivery to raw-posts [partition: 0, offset: 48]
[test:kafka] All Kafka verification tests PASSED.
```

### C. Active Health Check Probe Verification
1. While Kafka was stopped:
   ```powershell
   curl.exe -s http://127.0.0.1:5000/api/health
   ```
   Output:
   ```json
   {"success":true,"data":{"status":"degraded","service":"backend","database":"connected","kafka":"disconnected"}}
   ```
2. When Kafka was restarted:
   ```powershell
   curl.exe -s http://127.0.0.1:5000/api/health
   ```
   Output:
   ```json
   {"success":true,"data":{"status":"ok","service":"backend","database":"connected","kafka":"connected"}}
   ```

### D. Ingestion Under Partial Failure (Kafka Stopped)
Command:
```powershell
curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?limit=25"
```
Output:
```json
{
  "success": false,
  "data": {
    "fetched": 25,
    "inserted": 10,
    "duplicates": 15,
    "failed": 0,
    "kafkaPublished": 0,
    "kafkaFailed": 10
  },
  "warning": "Partial failure: 10 record(s) persisted to MongoDB, but 10 record(s) failed to publish to Kafka broker."
}
```
*Result*: 10 new records persisted to MongoDB; Kafka failures recorded accurately as 10; 0 published; partial failure reported.

### E. Ingestion with Duplicates (Kafka Running)
Command:
```powershell
curl.exe -s -X POST http://127.0.0.1:5000/api/ingestion/run
```
Output:
```json
{
  "success": true,
  "data": {
    "fetched": 10,
    "inserted": 0,
    "duplicates": 10,
    "failed": 0,
    "kafkaPublished": 0,
    "kafkaFailed": 0
  },
  "message": "All fetched records are duplicates; none republished."
}
```

### F. Ingestion with Newly Accepted Records (Kafka Running)
Command:
```powershell
curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?limit=65"
```
Output:
```json
{
  "success": true,
  "data": {
    "fetched": 65,
    "inserted": 11,
    "duplicates": 54,
    "failed": 0,
    "kafkaPublished": 11,
    "kafkaFailed": 0
  }
}
```
*Result*: 11 new records inserted into MongoDB and published to Kafka; 54 duplicates skipped.

### G. Read-Back Verification from Kafka Console Consumer
Command:
```powershell
docker exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic raw-posts --offset 20 --partition 0 --max-messages 5 --property print.key=true --property key.separator=" : "
```
Output:
```text
50220322 : {"externalId":"50220322","source":"hacker-news","title":"I wish restaurants would stop asking for my phone number","text":"I wish restaurants would stop asking for my phone number","url":"https://www.theatlantic.com/culture/2026/10/restaurant-phone-number-question/688926/","author":"bookofjoe","timestamp":"2026-10-24T11:39:52.000Z"}
50220316 : {"externalId":"50220316","source":"hacker-news","title":"Portable SIMD is in C++26, and you can try it now","text":"Portable SIMD is in C++26, and you can try it now","url":"https://wrocpp.github.io/posts/portable-simd/","author":"Tomte","timestamp":"2026-10-24T11:38:39.000Z"}
50220308 : {"externalId":"50220308","source":"hacker-news","title":"What's at Stake in Serbia's Election","text":"What's at Stake in Serbia's Election","url":"https://rademeechtatic.substack.com/p/whats-at-stake-in-serbias-election","author":"samizdis","timestamp":"2026-10-24T11:37:31.000Z"}
50220301 : {"externalId":"50220301","source":"hacker-news","title":"Ask HN: Linux at work revoked due to MDM, how to fight?","text":"I&#x27;m a software engineer that likes Linux.<p>My employer is going all in on their B2B strategy. We&#x27;re implementing full mobile device management...","author":"aleda145","timestamp":"2026-10-24T11:37:08.000Z"}
50220419 : {"externalId":"50220419","source":"hacker-news","title":"Yeti, an MCP server that guides product design from requirements to Jira","text":"Yeti, an MCP server that guides product design from requirements to Jira","url":"https://github.com/macorifice/yeti","author":"macorifice","timestamp":"2026-10-24T11:53:26.000Z"}
Processed a total of 5 messages
```

---

## 6. Build Results
- **Backend Build** (`cd backend && npm.cmd run build`):
  Exited with code 0 (no TypeScript errors).
- **Frontend Build** (`cd frontend && npm.cmd run build`):
  Exited with code 0 (Vite bundle built successfully).

---

## 7. Delivery Semantics & Failure Window
- **Persistence & Publish Order**:
  1. Valid records that are not duplicates are saved to MongoDB (`inserted++`).
  2. The record is then published to Kafka topic `raw-posts` (`kafkaPublished++`).
- **Partial Failure Handling**:
  If Kafka publishing fails after MongoDB persistence, the response marks `success: false` (HTTP 207) and reports:
  `warning: "Partial failure: N record(s) persisted to MongoDB, but N record(s) failed to publish to Kafka broker."`
- **Known Delivery Limitation**:
  Because MongoDB insertion succeeded, subsequent runs will recognize the record as an existing duplicate and skip republishing. Without an automated Transactional Outbox pattern or retry queue, records that fail to publish during a Kafka outage remain in MongoDB and are not automatically re-streamed to Kafka. Full exactly-once distributed transactionality requires an outbox pattern (earmarked for future work).

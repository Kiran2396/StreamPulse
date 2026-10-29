# Capstone Project

## 1. Project overview
This system is an end-to-end data processing pipeline that acquires data at the edge, streams it, processes and analyzes it using AI/NLP, stores it, and presents it via a modern web dashboard.

## 2. Architecture
```
Hacker News / YouTube Data API / Edge Collector
   → Ingestion Adapters (HackerNewsAdapter, YouTubeAdapter, EdgeCollector)
   → ContentMapper (Normalized Content Contract)
   → IngestionValidator
   → MongoDB Initial Persistence
   → Kafka Producer (`raw-posts` topic)
   → Apache Spark Structured Streaming 3.5.1
   → Python NLP Inference Service (FastAPI + VADER, port 8000)
   → MongoDB Idempotent Upsert & Enrichment (`capstone.posts`)
   → Express REST API (port 5000)
   → React Dashboard (port 5173)
```

## 3. Technology stack
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Recharts
- **Backend**: Node.js, Express, TypeScript, KafkaJS
- **Database**: MongoDB, Mongoose
- **Streaming**: Apache Kafka (`apache/kafka:3.7.0`, KRaft mode)
- **Processing**: Apache Spark Structured Streaming (`apache/spark:3.5.1`)
- **NLP Service**: Python 3.14, FastAPI, VADER Sentiment Analysis
- **Edge Layer**: Python SQLite Durable Queue (WAL mode)
- **Infrastructure**: Docker, Docker Compose
- **Version control**: Git, GitHub

## 4. Current phase
**PHASE 11 — REDDIT API INTEGRATION (FOUNDATION FIRST)**
Official Reddit API integration using OAuth2 Application-Only authentication (`grant_type=client_credentials`), descriptive `User-Agent` compliance, and normalized `ExternalRecord` mapping. The `RedditAdapter` ingests eligible submissions and top-level comments across configurable subreddits with rate-limit tracking, bounded retries, and deleted-content suppression. Operates in credential-free development mode by default with deterministic offline test coverage.

---

## 5. Kafka Configuration & Role
- **Role**: Acts as the central streaming ingestion buffer, decoupling data source collection from downstream processing (Spark streaming & persistence).
- **Docker Image**: `apache/kafka:3.7.0` (KRaft broker/controller on host port 9092)
- **Client Library**: `kafkajs` (installed in `backend`)
- **Broker Address**: `KAFKA_BROKER=localhost:9092` (host-accessible endpoint for backend running on Windows host)
- **Client ID**: `KAFKA_CLIENT_ID=capstone-backend`
- **Application Topic**: `raw-posts` (1 partition, replication factor 1)

---

## 6. Message Schema & Normalization
Messages published to `raw-posts` are serialized JSON records keyed by their stable `externalId`:
```json
{
  "externalId": "reddit_submission_1abcde",
  "source": "reddit",
  "title": "Autonomous Streaming Systems",
  "text": "Comprehensive overview of distributed streaming architectures using Kafka and Spark.",
  "url": "https://www.reddit.com/r/technology/comments/1abcde/autonomous_streaming_systems/",
  "author": "stream_architect",
  "timestamp": "2026-10-25T10:00:00.000Z"
}
```
MongoDB-specific internal identifiers (`_id`, `__v`) and sensitive tokens (`access_token`, client secrets) are strictly excluded from the Kafka message payload.

---

## 7. Ingestion Pipeline & Delivery Semantics
Pipeline order:
1. **Fetch & Map**: Adapter retrieves source records and maps them to `ExternalRecord`.
2. **Validate**: `IngestionValidator` verifies mandatory fields (`source`, `text`, `timestamp`, `externalId`).
3. **Duplicate Detection**: Queries MongoDB for existing `(source, externalId)`. If present, increments `duplicates` count and skips without republishing.
4. **MongoDB Persistence**: Saves accepted record to MongoDB (`inserted++`).
5. **Kafka Publishing**: Publishes newly inserted record to `raw-posts` topic via `KafkaService`. If confirmed by broker, `kafkaPublished++`.
6. **Failure Strategy & Delivery Semantics**:
   - If Kafka publishing fails, the API accurately returns a partial failure warning: `"Partial failure: N record(s) persisted to MongoDB, but N record(s) failed to publish to Kafka broker."` with HTTP 207 Multi-Status.
   - Dual-write operations across Kafka and MongoDB are non-atomic. A record persisted to MongoDB during a Kafka outage remains in MongoDB; subsequent runs skip it via duplicate detection.
   - The health endpoint actively probes Kafka broker cluster responsiveness using `admin.describeCluster()`, distinguishing active vs stopped brokers in real time.

---

## 8. Verification & CLI Commands

### Automated Adapter Tests (Credential-Free)
```powershell
cd backend
# Reddit Data API test suite (Phase 11)
npm.cmd run test:reddit

# YouTube Data API test suite (Phase 10)
npm.cmd run test:youtube
```

### End-to-End Pipeline Verification Tests
```powershell
cd backend
npm.cmd run test:nlp
npm.cmd run test:posts
npm.cmd run test:kafka
npm.cmd run test:spark
```

### Trigger Ingestion
```powershell
# Default Hacker News ingestion
curl.exe -s -X POST http://127.0.0.1:5000/api/ingestion/run

# YouTube ingestion (requires YOUTUBE_ENABLED=true and YOUTUBE_API_KEY)
curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?source=youtube"

# Reddit ingestion (requires REDDIT_ENABLED=true and Reddit OAuth credentials)
curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?source=reddit&limit=10"
```

### Health Check
```powershell
curl.exe -s http://127.0.0.1:5000/api/health
```

### Build Checks
```powershell
# Backend
cd backend && npm.cmd run build

# Frontend
cd frontend && npm.cmd run build
```

---

## 9. Phase 10: YouTube Data API Integration Details

### How to Obtain and Configure an API Key
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project or select an existing one.
3. In **APIs & Services > Library**, search for **YouTube Data API v3** and click **Enable**.
4. In **APIs & Services > Credentials**, click **Create Credentials > API key**.
5. (Recommended) Restrict the key to the YouTube Data API v3 under API restrictions.
6. Copy the API key to your `.env` file:
   ```env
   YOUTUBE_ENABLED=true
   YOUTUBE_API_KEY=your_actual_api_key_here
   ```

### Environment Variables
| Variable | Default | Description |
| :--- | :--- | :--- |
| `YOUTUBE_ENABLED` | `false` | Master toggle. Must be `true` for live calls. |
| `YOUTUBE_API_KEY` | `""` | Official YouTube Data API v3 key. |
| `YOUTUBE_SEARCH_QUERIES` | `technology,programming,ai` | Comma-separated search topics. |
| `YOUTUBE_MAX_RESULTS` | `10` | Maximum items to fetch per query (clamped between 1 and 50). |
| `YOUTUBE_POLL_INTERVAL_SECONDS` | `300` | Recommended polling interval for scheduled cycles. |
| `YOUTUBE_FETCH_COMMENTS` | `true` | When `true`, retrieves top public comments for videos. |

---

## 10. Phase 11: Reddit API Integration Details

### Chosen OAuth Flow
- **Flow**: Reddit OAuth2 Application-Only (`grant_type=client_credentials`).
- **Endpoint**: `POST https://www.reddit.com/api/v1/access_token`
- **Authentication**: HTTP Basic Auth with `REDDIT_CLIENT_ID` as username and `REDDIT_CLIENT_SECRET` as password.
- **Resource Base URL**: `https://oauth.reddit.com`
- **Why this flow?**: This is Reddit's official, standard OAuth2 flow for backend services and daemons ingesting public subreddits, posts, and comments without requiring end-user browser delegation. Password grant is also optionally supported if personal developer account credentials are preferred.

### How to Register a Reddit Application
1. Log in to [Reddit](https://www.reddit.com/) and navigate to [https://www.reddit.com/prefs/apps](https://www.reddit.com/prefs/apps).
2. Click **Create App** (or **Create Another App**).
3. Select the **script** application type (for personal script / server daemon).
4. Provide an application name (e.g., `capstone-nlp-pipeline`) and description.
5. Set `redirect uri` to `http://localhost:5000` (required by Reddit form even for script apps).
6. Note your credentials:
   - **Client ID**: The string displayed immediately beneath the application name.
   - **Client Secret**: The string labeled **secret**.
7. Populate your local `.env`:
   ```env
   REDDIT_ENABLED=true
   REDDIT_CLIENT_ID=your_client_id_here
   REDDIT_CLIENT_SECRET=your_client_secret_here
   REDDIT_USER_AGENT=web:capstone-nlp-pipeline:v1.0.0 (by /u/your_reddit_username)
   ```

### Reddit Policy & User-Agent Requirements
- Reddit requires a unique, descriptive User-Agent string adhering to:
  `<platform>:<app ID>:<version string> (by /u/<reddit username>)`
- Generic User-Agents (e.g. `curl`, `python-requests`, `Mozilla/5.0`) are actively rate-limited or blocked by Reddit.

### Environment Variables
| Variable | Default | Description |
| :--- | :--- | :--- |
| `REDDIT_ENABLED` | `false` | Master toggle. Must be `true` for live ingestion. |
| `REDDIT_CLIENT_ID` | `""` | Reddit OAuth application client ID. |
| `REDDIT_CLIENT_SECRET` | `""` | Reddit OAuth application client secret. |
| `REDDIT_USER_AGENT` | `web:capstone-nlp-pipeline:v1.0.0 (by /u/developer)` | Descriptive User-Agent per Reddit policy. |
| `REDDIT_SUBREDDITS` | `technology,programming,artificial` | Comma-separated list of target subreddits. |
| `REDDIT_LIMIT` | `10` | Maximum submissions to fetch per cycle. |
| `REDDIT_FETCH_COMMENTS` | `true` | When `true`, retrieves top public comments per submission. |
| `REDDIT_MAX_COMMENTS_PER_SUBMISSION` | `5` | Maximum comments per submission (clamped 0-25). |
| `REDDIT_POLL_INTERVAL_SECONDS` | `300` | Recommended polling interval for scheduled ingestion. |
| `REDDIT_USERNAME` | `""` | Optional: Reddit account username for password grant. |
| `REDDIT_PASSWORD` | `""` | Optional: Reddit account password for password grant. |

### Normalization Contract: Submissions vs. Comments
The adapter ingests both content types under a unified, source-neutral contract:
1. **Submissions** (`contentType: "submission"`):
   - `externalId`: `reddit_submission_${submissionId}` (stable, source-qualified)
   - `title`: Post title
   - `text`: Post title and `selftext` (if present and not `[deleted]`/`[removed]`)
   - `url`: `https://www.reddit.com${permalink}`
   - `author`: Reddit author username (or `anonymous` if deleted)
   - `metadata`: `{ subreddit, score, upvoteRatio, numComments, isSelf, over18, domain }`
2. **Comments** (`contentType: "comment"`):
   - `externalId`: `reddit_comment_${commentId}` (stable, source-qualified)
   - `title`: `Comment on: ${submissionTitle}`
   - `text`: Comment body
   - `url`: `https://www.reddit.com${permalink}`
   - `author`: Comment author username
   - `metadata`: `{ subreddit, score, parentId, linkId, submissionId }`

### Rate Limits & Error Handling
- **Rate Limit Tracking**: Reddit provides `x-ratelimit-remaining`, `x-ratelimit-reset`, and `x-ratelimit-used` response headers.
- **`RATE_LIMIT_EXCEEDED` (HTTP 429)**: Throws `RedditRateLimitError` with `resetSeconds` extracted from headers. Retries stop immediately to preserve account standing.
- **`CONFIGURATION_ERROR` (HTTP 400)**: Thrown cleanly when `REDDIT_ENABLED=false` or credentials are missing.
- **`AUTHENTICATION_ERROR` (HTTP 401/403)**: Thrown if client ID or secret is invalid. Non-retryable.
- **Transient Failures (HTTP 5xx, 408)**: Managed with bounded exponential backoff and jitter (up to 2 retries).
- **Deleted/Removed Content**: Automatically filtered out; does not pollute the downstream NLP pipeline.

---

## 11. Phase 11B: Reddit Demonstration Mode & Provenance Tracking

### Objective & Architecture
While official Reddit Data API approval and OAuth credentials are pending, Phase 11B provides an isolated, deterministic demonstration mode. It exercises the entire pipeline (Mock Fixture → Kafka → Spark Streaming → Python ML Service → MongoDB → Express API) without requiring live internet access or Reddit credentials.

### Provenance Tracking & Source Attribution
Every record processed by the system preserves its exact ingestion provenance across all layers:
- `official_api`: Genuine records fetched from authorized, live platform APIs.
- `mock`: Deterministic synthetic demonstration records generated locally.
- `imported_data`: Historical or externally loaded dataset archives.

Mock Reddit records are explicitly marked across the entire stack:
- `ingestionMode`: `"mock"`
- `isSimulated`: `true`
- Synthetic external IDs: `reddit_mock_sub_...` and `reddit_mock_cmt_...`
- Synthetic authors: `mock_user_...`
- Synthetic URLs: `https://mock.reddit.local/...`
- Title prefix: `[SIMULATED DEMO]`
- Metadata marker: `syntheticFixture: true`

### Strict No-Silent-Fallback Policy
To prevent simulated data from being mistaken for live platform activity:
- Requesting live Reddit ingestion (`POST /api/ingestion/run?source=reddit`) without credentials **strictly fails with HTTP 400 `CONFIGURATION_ERROR`**. It never silently falls back to mock records.
- Demonstration mode is only activated when explicitly requested (`mode=mock` or `source=reddit-mock`).

### Verification & Demonstration Commands

#### 1. Run Offline Mock Test Suite
```powershell
cd backend
npm.cmd run test:reddit-mock
```
Runs 42 offline assertions verifying deterministic generation, simulation tagging, provenance preservation into Kafka and MongoDB, absence of network requests, and error boundary enforcement.

#### 2. Run End-to-End Pipeline Demonstration
```powershell
cd backend
npm.cmd run demo:reddit
```
Traces: Mock Fixture → MongoDB Insert → Kafka `raw-posts` → Spark Streaming Micro-Batch → Python VADER Inference → MongoDB Enrichment → Express REST API Read-Back.

#### 3. Trigger Mock Mode via REST API
```powershell
# Via query parameter
curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?source=reddit&mode=mock&limit=2"

# Or via dedicated mock source alias
curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?source=reddit-mock&limit=2"
```

#### 4. Health Check Distinction
`GET http://127.0.0.1:5000/api/health` distinguishes live capability from mock capability:
```json
"sources": {
  "youtube": { "enabled": true, "configured": true },
  "reddit": {
    "enabled": false,
    "configured": false,
    "liveApiEnabled": false,
    "mockAvailable": true
  }
}
```

#### 5. Dashboard Representation Note
The React dashboard renders posts returned from `GET /api/posts`. Simulated records are instantly recognizable by their synthetic authors (`mock_user_*`) and titles prefixed with `[SIMULATED DEMO]`. Dedicated UI badge chips for `isSimulated` can be added when front-end design enhancements are scheduled.




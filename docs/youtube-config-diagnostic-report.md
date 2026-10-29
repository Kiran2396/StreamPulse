# YouTube API Configuration Diagnostic and Repair — Phase 10 Report

**Date & Time:** 2026-10-28 12:38:00 IST  
**Environment:** Windows (PowerShell), Node.js v20+, Apache Kafka 3.7.0, Spark Structured Streaming, MongoDB 7.0, Python FastAPI ML Service  
**Project Root:** `C:\Users\asus\OneDrive\Documents\Capstone_project`  
**Report Output:** `docs/youtube-config-diagnostic-report.md`  

---

## 1. Observed Error

A client request was submitted to trigger YouTube data ingestion:
- **HTTP Method & URL:** `POST http://127.0.0.1:5000/api/ingestion/run?source=youtube`
- **HTTP Status Code:** `400 Bad Request`
- **Observed Response:**
  ```json
  {
    "success": false,
    "error": "CONFIGURATION_ERROR",
    "message": "YouTube ingestion is not enabled or YOUTUBE_API_KEY is not configured. Please set YOUTUBE_ENABLED=true and provide a valid YOUTUBE_API_KEY in your environment."
  }
  ```

---

## 2. Root Cause Analysis

Investigation revealed four interconnected factors causing the running backend process to reject YouTube ingestion despite the user having populated `.env`:

### Primary Root Cause: In-Memory Environment Staleness (PID 7028)
- The backend process listening on port 5000 was started at **11:45:12 AM** (Process ID: `7028`).
- The user subsequently created/updated `.env` with `YOUTUBE_ENABLED=true` and `YOUTUBE_API_KEY=<configured locally>` at approximately **12:20 PM**.
- Node.js loads environment variables into memory (`process.env`) via `dotenv.config()` **strictly once at process bootstrap**. Modifying `.env` on disk does not update the active memory space of an already-running process.
- Because port 5000 remained bound to the old process instance, all inbound requests were evaluated against the stale environment snapshot taken before the variables were added.

### Secondary Root Cause: Path Resolution Brittleness
- The original `dotenv.config()` call relied on Node's default resolution relative to `process.cwd()`.
- When invoked from child subdirectories (e.g., `Capstone_project/backend`), `process.cwd()` is `...\Capstone_project\backend`, while `.env` was positioned at workspace root `...\Capstone_project\.env`.

### Tertiary Root Cause: Strict Boolean Parsing and Whitespace Sensitivity
- The configuration parser checked `process.env.YOUTUBE_ENABLED === 'true'`. Any trailing whitespace, carriage returns (`\r\n` on Windows), or quotes (e.g. `"true"`) caused the expression to evaluate to `false`.
- Similarly, `process.env.YOUTUBE_API_KEY` could retain surrounding quotes if defined as `YOUTUBE_API_KEY="..."`.

### Quaternary Root Cause: Static Adapter Initialization
- `YouTubeAdapter` instances created without explicit configuration arguments initialized `this.apiKey` and `this.enabled` from the cached `config` export at construct time. If `config.youtubeApiKey` was empty at initial import, the adapter instance retained an empty string rather than querying dynamically resolved environment properties.

---

## 3. Incorrect Configuration & Startup Behavior Identified

1. **Daemon Lifecycle Detached from Configuration Updates:**  
   The backend daemon was running in the background (`task-349`) and was never stopped and restarted after editing `.env`.
2. **Missing Multi-Path Environment Discovery:**  
   The configuration loader did not check both parent workspace paths and child directories.
3. **Absence of Source Health Probe:**  
   The `/api/health` endpoint previously inspected Database, Kafka, Spark, Edge, and ML services, but did not reflect whether external ingestion sources were enabled or configured.

---

## 4. Files Inspected

| File Path | Description / Inspection Findings |
|---|---|
| `C:\Users\asus\OneDrive\Documents\Capstone_project\.env` | Confirmed root configuration exists. Verified without exposing secret: `YOUTUBE_ENABLED` present (length 4), `YOUTUBE_API_KEY` present (non-empty string, length 39). |
| `C:\Users\asus\OneDrive\Documents\Capstone_project\backend\.env` | Confirmed absent; root `.env` serves as the single centralized environment source. |
| `C:\Users\asus\OneDrive\Documents\Capstone_project\.env.example` | Verified template contains blank placeholder `YOUTUBE_API_KEY=` and `YOUTUBE_ENABLED=false`. No secrets committed. |
| `C:\Users\asus\OneDrive\Documents\Capstone_project\.gitignore` | Confirmed `.env` and `.env.*` variants are explicitly ignored. |
| `backend/src/config/index.ts` | Evaluated environment loading logic, path resolution, and string parsing. |
| `backend/src/ingestion/sources/youtube.adapter.ts` | Inspected credential validation, retry mechanics, backoff logic, and credential redaction. |
| `backend/src/app.ts` | Inspected health check diagnostics and route declarations. |
| `backend/package.json` | Verified build scripts, test scripts, and execution dependencies. |
| `docker-compose.yml` | Verified Kafka, MongoDB, Spark Master/Worker, and ML service container definitions. |

---

## 5. Files Modified & Justification

### 1. `backend/src/config/index.ts`
- **Changes:**
  - Added multi-path `.env` resolution scanning `path.resolve(__dirname, '../../../.env')` (workspace root), `path.resolve(__dirname, '../../.env')` (backend root), and `path.resolve(process.cwd(), '.env')`.
  - Added robust sanitization: `(process.env.YOUTUBE_ENABLED || '').trim().toLowerCase()`, accepting `true`, `1`, and `yes`.
  - Added quote stripping for API key: `(process.env.YOUTUBE_API_KEY || '').trim().replace(/^["']|["']$/g, '')`.
- **Reason:** Guarantees reliable detection of environment variables regardless of the directory from which the process or CLI script is invoked.

### 2. `backend/src/ingestion/sources/youtube.adapter.ts`
- **Changes:**
  - Refactored `getApiKey()` to dynamically check `process.env.YOUTUBE_API_KEY` and `config.youtubeApiKey` when no overriding option was passed at construction.
  - Refactored `isEnabled()` to dynamically inspect the current environment.
  - Updated API request URL builders (`searchUrl` and `commentsUrl`) to pass `encodeURIComponent(activeApiKey)`.
  - Typed `private apiKey: string | undefined` and `private enabled: boolean | undefined` to satisfy TypeScript's strict `exactOptionalPropertyTypes: true`.
- **Reason:** Prevents the adapter from locking into an unconfigured state and ensures all outbound calls encode the verified API key safely.

### 3. `backend/src/app.ts`
- **Changes:**
  - Added safe `sources.youtube` diagnostic object to `/api/health` output:
    ```typescript
    sources: {
      youtube: {
        enabled: config.youtubeEnabled,
        configured: Boolean(config.youtubeApiKey && config.youtubeApiKey.length > 0),
      },
    }
    ```
- **Reason:** Provides immediate, credential-free visibility into backend runtime configuration without exposing keys or tokens.

---

## 6. Build and Test Commands Executed

### Verification Suite (Deterministic Mock Unit & Integration Tests)
- **Command:** `npm.cmd run test:youtube` (in `backend/`)
- **Assertions:** 41 passed, 0 failed
- **Coverage:**
  - Adapter disable/enable toggles (Test 1a, 1b, 2)
  - Normalized video mapping and comment thread resolution (Tests 3a-3h, 4a-4f)
  - Disabled comments graceful handling (Test 5)
  - Source-neutral ContentMapper transformations (Tests 6a-6f)
  - Kafka message payload serialization & credential exclusion (Tests 7a-7f)
  - Non-retryable quota errors (403) and auth errors (400/401) (Tests 8a-8b, 9a-9b)
  - Transient HTTP 503 recovery with exponential backoff (Tests 10a-10b)
  - Page limit clamping (Test 11)
  - Backwards-compatibility of HackerNews mapper (Tests 12a-12d)

### Backend Build Compilation
- **Command:** `npm.cmd run build` (in `backend/`)
- **Result:** Exited with code `0`. Clean compilation with 0 TypeScript errors.
- **Root Build Command:** `npm.cmd run build:backend`
- **Result:** Exited with code `0`.

---

## 7. Safe Before-and-After Configuration Status

| Diagnostic Metric | Before Repair | After Repair |
|---|---|---|
| **YOUTUBE_ENABLED in file** | Present (`true`) | Present (`true`) |
| **YOUTUBE_API_KEY in file** | Present (Length 39) | Present (Length 39) |
| **In-Memory `process.env`** | Not recognized (stale process) | Fully recognized |
| **Parsed `youtubeEnabled`** | `false` | `true` |
| **Parsed `youtubeApiKey` Status** | Unconfigured / Empty | Configured / Non-empty |
| **Listening PID on Port 5000** | PID `7028` (Started 11:45:12 AM) | PID `29056` (Started 12:34:40 PM) |
| **`/api/health` Source Status** | Not reported | `{"enabled": true, "configured": true}` |
| **Ingestion Endpoint Status** | `400 CONFIGURATION_ERROR` | `200 OK` (`success: true`) |

*Note: In accordance with security constraints, no raw API keys, tokens, or hashed credentials were logged or included in this report.*

---

## 8. Live Ingestion Verification Result

A single live ingestion request was dispatched:
- **Command:** `curl.exe -s -X POST "http://127.0.0.1:5000/api/ingestion/run?source=youtube&limit=2"`
- **Response:**
  ```json
  {
    "success": true,
    "source": "youtube",
    "data": {
      "fetched": 2,
      "inserted": 2,
      "duplicates": 0,
      "failed": 0,
      "kafkaPublished": 2,
      "kafkaFailed": 0
    }
  }
  ```

### Downstream Pipeline Verification

1. **Kafka Publication (`raw-posts`):**
   - Both records were formatted according to `PostEvent` schema and published to Apache Kafka topic `raw-posts`.
2. **Spark Structured Streaming Processing:**
   - Spark worker logs confirmed instant consumption of the records in streaming micro-batch:
     ```
     [spark-streaming] Batch 40: Processing 2 records from Kafka...
     [spark-streaming] Batch 40: ML inference completed (2/2 classified)
     [spark-streaming] Batch 40 COMPLETE: 2 operations executed (upserted: 0, modified/enriched: 2, matched: 2, malformed skipped: 0, ML classified: 2)
     ```
3. **Python ML Sentiment Analysis:**
   - Real-time VADER classification enriched the records:
     - Video Record: Sentiment = `neutral`, Score = `0.0`, Keywords = `["oneplus", "android", "samsung", "smartphone", "tech"]`.
     - Comment Record: Sentiment = `positive`, Score = `0.7125`, Keywords = `["best", "phone"]`.
4. **MongoDB Persistence & Express API Retrieval:**
   - Querying `GET http://127.0.0.1:5000/api/posts?source=youtube&limit=5` confirmed the live records are properly indexed, enriched, and stored in the database.

---

## 9. Verification Classification: Live Data vs. Mocked Data

- **VERIFIED AGAINST REAL YOUTUBE DATA API V3 DATA.**
  - Video retrieved: External ID `yt_video_HYZBC1HfaYw`, Channel `ryan`, Title `"ONEPLUS 16 UNBOXING #samsung #tech #android #oneplus #smartphone  #technology"`, URL `https://www.youtube.com/watch?v=HYZBC1HfaYw`.
  - Comment retrieved: External ID `yt_comment_UgyDsf06T3qy4our1_R4AaABAg`, Author `@ryetechh`, Parent Video `HYZBC1HfaYw`, Text `"IS THIS THE BEST PHONE OF 2026🤔🤔🤫⁉️⁉️⁉️"`, URL `https://www.youtube.com/watch?v=HYZBC1HfaYw&lc=UgyDsf06T3qy4our1_R4AaABAg`.
- Synthetic/Mocked data was utilized only in the deterministic unit test harness (`npm run test:youtube`) to test edge cases (quota exhaustion, invalid auth, network dropouts) without expending Google Cloud API quota.

---

## 10. Security Audit Summary

- `.gitignore` was confirmed to ignore `.env`, `.env.local`, and related secrets.
- `.env.example` contains only empty string placeholders (`YOUTUBE_API_KEY=`).
- All YouTube request URLs logged by the adapter automatically redact the query string (`key=[REDACTED]`).
- No API keys were printed to standard out, terminal sessions, Git commits, or generated documentation.

---

## 11. Next Action Required From User

**No further code or configuration action is required.**  
- The backend is running cleanly on port 5000 with YouTube ingestion enabled and verified.
- The React frontend dashboard automatically queries `/api/posts` and visualizes the newly ingested YouTube posts and sentiment breakdown.
- Recommended best practice: Monitor daily quota usage in the Google Cloud Console dashboard to avoid rate limiting.

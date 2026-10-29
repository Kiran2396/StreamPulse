# ML Service — Sentiment & Topic Inference (Phase 7)

## 1. Overview
The **ML Service** is a lightweight, CPU-efficient Python inference microservice built with **FastAPI** and **VADER** (`vaderSentiment`). It provides real-time sentiment scoring, bounded confidence assessment, and taxonomy-based topic categorization for streaming post text.

```
Kafka (`raw-posts`) 
       │
       ▼
Spark Structured Streaming
       │ (HTTP POST /predict_batch)
       ▼
ML Service (`ml-service:8000`)
  ├─► VADER Sentiment Classifier: `positive`, `neutral`, `negative`
  ├─► Bounded Confidence: `[0.0, 1.0]` heuristic intensity score
  ├─► Topic Categorization: `technology`, `programming`, `business`, `science`, `general`
  └─► Meaningful Keyword Extraction
       │ (JSON Response)
       ▼
MongoDB Persistence (`capstone.posts`)
```

---

## 2. API Specifications

### `GET /health`
Returns service availability, model version, and uptime.
```json
{
  "status": "ok",
  "service": "ml-service",
  "model_name": "vader-sentiment-classifier",
  "model_version": "1.0.0",
  "uptime_seconds": 45.2
}
```

### `POST /predict`
Single record inference.
- **Request Body**:
  ```json
  {
    "id": "item-123",
    "text": "Apache Spark is fantastic and very fast!"
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "id": "item-123",
    "data": {
      "sentiment": "positive",
      "confidence": 0.659,
      "sentiment_score": 0.6597,
      "topic": "technology",
      "keywords": ["apache", "fantastic", "fast", "spark"],
      "cleaned_text": "Apache Spark is fantastic and very fast!",
      "model_name": "vader-sentiment-classifier",
      "model_version": "1.0.0",
      "processed_at": "2026-10-25T15:30:00.000Z"
    }
  }
  ```

### `POST /predict_batch`
Bounded batch inference for Spark `foreachBatch` processing.
- **Request Body**:
  ```json
  {
    "items": [
      { "id": "1", "text": "Great software release!" },
      { "id": "2", "text": "Terrible system crash and data loss." }
    ]
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "count": 2,
    "predictions": [ ... ]
  }
  ```

---

## 3. Model Architecture & Scoring Formulations

### Sentiment Model: VADER
- **Library**: `vaderSentiment 3.3.2`
- **Scoring**:
  - `compound >= 0.05` => `positive`
  - `compound <= -0.05` => `negative`
  - `-0.05 < compound < 0.05` => `neutral`
- **Confidence Formulation**:
  - For positive/negative: `confidence = round(abs(compound), 4)`.
  - For neutral: `confidence = round(neu_score, 4)`.
  - **Important Notice**: Confidence is explicitly a bounded heuristic metric `[0.0, 1.0]` representing sentiment intensity in VADER; it is **not** a calibrated Bayesian posterior probability.

### Topic Classification Taxonomy
Documented keyword matching with fallback to `"general"`:
- **`technology`**: `ai`, `software`, `hardware`, `cloud`, `api`, `linux`, `database`, `server`, `system`, `data`, `streaming`, `kafka`, `spark`
- **`programming`**: `python`, `javascript`, `typescript`, `rust`, `golang`, `compiler`, `bug`, `function`, `git`, `code`, `framework`, `react`
- **`business`**: `startup`, `market`, `funding`, `vc`, `revenue`, `company`, `hiring`, `investor`, `economy`, `money`, `stock`
- **`science`**: `physics`, `biology`, `chemistry`, `nasa`, `space`, `artemis`, `quantum`, `research`, `paper`, `medical`
- **`general`**: Fallback category.

---

## 4. Operation Commands

### Build & Start with Docker Compose
```powershell
docker compose up -d --build ml-service
```

### Inspect Logs
```powershell
docker compose logs -f ml-service
```

### Run Model Unit Tests
```powershell
python ml-service/test_model.py
```

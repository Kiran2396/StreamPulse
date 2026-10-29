import time
from typing import Optional, List
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from model import engine, MODEL_NAME, MODEL_VERSION

app = FastAPI(
    title="Capstone NLP Inference Service",
    description="Lightweight sentiment and topic classification service for streaming posts pipeline",
    version=MODEL_VERSION,
)

START_TIME = time.time()

# Request Models
class PredictRequest(BaseModel):
    id: Optional[str] = Field(None, description="Optional record identifier")
    text: str = Field(..., max_length=10000, description="Post text to classify")

class BatchItem(BaseModel):
    id: str = Field(..., description="Unique record identifier")
    text: str = Field(..., max_length=10000, description="Post text to classify")

class BatchPredictRequest(BaseModel):
    items: List[BatchItem] = Field(..., max_items=1000, description="List of items for batch inference")

# Response Models
class PredictionData(BaseModel):
    sentiment: str
    confidence: float
    sentiment_score: float
    topic: str
    keywords: List[str]
    cleaned_text: str
    model_name: str
    model_version: str
    processed_at: str

class PredictResponse(BaseModel):
    success: bool
    id: Optional[str] = None
    data: PredictionData

class BatchItemResponse(BaseModel):
    id: str
    sentiment: str
    confidence: float
    sentiment_score: float
    topic: str
    keywords: List[str]
    model_name: str
    model_version: str
    processed_at: str

class BatchPredictResponse(BaseModel):
    success: bool
    count: int
    predictions: List[BatchItemResponse]

@app.get("/health")
def health():
    """Service health probe endpoint."""
    return {
        "status": "ok",
        "service": "ml-service",
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "uptime_seconds": round(time.time() - START_TIME, 2),
    }

@app.post("/predict", response_model=PredictResponse)
def predict(request: PredictRequest):
    """Classifies a single post text."""
    try:
        result = engine.predict(request.text)
        return {
            "success": True,
            "id": request.id,
            "data": result,
        }
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Inference error: {str(err)}")

@app.post("/predict_batch", response_model=BatchPredictResponse)
def predict_batch(request: BatchPredictRequest):
    """
    Performs bounded batch inference for multiple records.
    Designed for controlled, efficient Spark foreachBatch calls.
    """
    try:
        predictions = []
        for item in request.items:
            res = engine.predict(item.text)
            predictions.append({
                "id": item.id,
                "sentiment": res["sentiment"],
                "confidence": res["confidence"],
                "sentiment_score": res["sentiment_score"],
                "topic": res["topic"],
                "keywords": res["keywords"],
                "model_name": res["model_name"],
                "model_version": res["model_version"],
                "processed_at": res["processed_at"],
            })
        return {
            "success": True,
            "count": len(predictions),
            "predictions": predictions,
        }
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Batch inference error: {str(err)}")

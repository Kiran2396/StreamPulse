FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy edge collector code
COPY . .

# Set environment defaults
ENV PYTHONUNBUFFERED=1 \
    KAFKA_BOOTSTRAP_SERVERS="kafka:29092" \
    KAFKA_TOPIC="raw-posts" \
    EDGE_DB_PATH="/app/data/edge_queue.db" \
    EDGE_DEVICE_ID="edge-container-01" \
    EDGE_ACQUISITION_INTERVAL="5.0" \
    EDGE_FLUSH_INTERVAL="2.0"

# Data volume for SQLite durable buffer
VOLUME ["/app/data"]

ENTRYPOINT ["python", "-m", "collector"]

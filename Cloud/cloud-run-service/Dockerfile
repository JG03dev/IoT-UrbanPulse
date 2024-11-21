FROM python:3.9-slim

# Install build dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    gcc \
    python3-dev \
    libgl1-mesa-glx \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy and install requirements first (for better caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY app/ app/
ENV MODEL_PATH=/app/app/yolov5su.onnx

# Environment variables
ENV PORT=8080

# Make sure you're using 0.0.0.0 to listen on all interfaces
CMD ["python", "app/main.py"]
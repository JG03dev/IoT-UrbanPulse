# IoT-UrbanPulse


# project_structure.txt
traffic_analysis/
├── Dockerfile
├── requirements.txt
├── main.py
├── config.py
├── app/
│   ├── __init__.py
│   ├── services/
│   │   ├── __init__.py
│   │   ├── storage.py
│   │   ├── traffic_analyzer.py
│   │   └── accident_detector.py
│   └── database/
│       ├── __init__.py
│       └── models.py

# requirements.txt
fastapi>=0.68.0
uvicorn>=0.15.0
google-cloud-storage>=2.0.0
torch>=2.0.0
torchvision>=0.15.0
ultralytics>=8.0.0
sqlalchemy>=1.4.0
psycopg2-binary>=2.9.0
python-multipart>=0.0.5
opencv-python>=4.5.0

# config.py
from pydantic import BaseSettings

class Settings(BaseSettings):
    PROJECT_ID: str
    BUCKET_NAME: str
    DB_CONNECTION: str
    
    class Config:
        env_file = ".env"

settings = Settings()

# main.py
from fastapi import FastAPI, HTTPException
from app.services.storage import StorageService
from app.services.traffic_analyzer import TrafficAnalyzer
from app.services.accident_detector import AccidentDetector
from app.database.models import TrafficStatus, TrafficStatistics
from sqlalchemy.orm import Session
from datetime import datetime

app = FastAPI()
storage_service = StorageService()
traffic_analyzer = TrafficAnalyzer()
accident_detector = AccidentDetector()

@app.post("/analyze/{device_name}")
async def analyze_traffic(device_name: str):
    try:
        # Get images from storage
        images = await storage_service.get_device_images(device_name)
        
        # Analyze traffic
        traffic_data = await traffic_analyzer.analyze(images)
        accident_data = await accident_detector.detect(images[-1])  # Latest image
        
        # Store results in database
        with Session() as session:
            traffic_status = TrafficStatus(
                device_name=device_name,
                status=traffic_data["status"],
                updated_at=datetime.now()
            )
            session.add(traffic_status)
            
            traffic_stats = TrafficStatistics(
                device_name=device_name,
                density=traffic_data["density"],
                timestamp=datetime.now()
            )
            session.add(traffic_stats)
            session.commit()
            
        return {
            "status": traffic_data["status"],
            "density": traffic_data["density"],
            "accident_detected": accident_data["accident_detected"]
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# app/services/storage.py
from google.cloud import storage
import cv2
import numpy as np

class StorageService:
    def __init__(self):
        self.client = storage.Client()
        self.bucket = self.client.bucket(settings.BUCKET_NAME)
    
    async def get_device_images(self, device_name: str):
        blobs = self.bucket.list_blobs(prefix=device_name)
        images = []
        
        for blob in blobs:
            # Download image
            content = blob.download_as_bytes()
            # Convert to OpenCV format
            nparr = np.frombuffer(content, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            images.append(img)
            
        return sorted(images, key=lambda x: blob.name)  # Sort by timestamp

# app/services/traffic_analyzer.py
from ultralytics import YOLO

class TrafficAnalyzer:
    def __init__(self):
        self.model = YOLO('yolov5s.pt')
        
    async def analyze(self, images):
        results = []
        for img in images:
            detections = self.model(img)
            vehicle_count = sum(1 for det in detections[0].boxes.data if int(det[5]) in [2, 5, 7])
            results.append(vehicle_count)
            
        avg_density = sum(results) / len(results)
        status = self._determine_status(avg_density)
        
        return {
            "status": status,
            "density": avg_density
        }
    
    def _determine_status(self, density):
        if density > 15:
            return "Dense"
        elif density > 8:
            return "Normal"
        return "Light"

# app/services/accident_detector.py
class AccidentDetector:
    def __init__(self):
        self.model = YOLO('yolov5s.pt')  # Could use specialized model
        
    async def detect(self, image):
        results = self.model(image)
        # Implement accident detection logic
        return {
            "accident_detected": False  # Placeholder
        }

# Dockerfile
FROM nvidia/cuda:11.8.0-base-ubuntu22.04

WORKDIR /app

RUN apt-get update && apt-get install -y \
    python3.9 \
    python3-pip \
    libgl1-mesa-glx \
    libglib2.0-0

COPY requirements.txt .
RUN pip3 install --no-cache-dir -r requirements.txt

COPY . .

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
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
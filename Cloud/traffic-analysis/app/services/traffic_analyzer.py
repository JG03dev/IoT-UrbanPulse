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
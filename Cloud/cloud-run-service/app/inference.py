import cv2
import numpy as np
import onnxruntime as ort
import os

class VehicleDetector:
    def __init__(self, model_path=None):
        if model_path is None:
            model_path = os.getenv('MODEL_PATH', 'app/yolov5su.onnx')
            
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found at {model_path}")
            
        self.ort_session = ort.InferenceSession(model_path, providers=['CPUExecutionProvider'])
        self.vehicle_classes = [2, 5, 7]

        
    def preprocess_image(self, img, input_size=(640, 640)):
        """Preprocess image for model input"""
        if isinstance(img, str):
            img = cv2.imread(img)
        
        original_height, original_width = img.shape[:2]
        
        # Resize
        img = cv2.resize(img, input_size)
        # Convert BGR to RGB
        img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        # Transpose to CHW format
        img = img.transpose(2, 0, 1)
        # Add batch dimension
        img = np.expand_dims(img, 0)
        # Normalize
        img = img.astype(np.float32) / 255.0
        
        return img, (original_height, original_width)

    def postprocess_output(self, output, original_size):
        """Process model output to get vehicle detections"""
        predictions = output[0]
        
        # Filter for vehicle classes and confidence
        vehicle_detections = []
        for pred in predictions[0]:
            class_id = int(pred[5])
            confidence = pred[4]
            
            if class_id in self.vehicle_classes and confidence > 0.25:
                # Convert normalized coordinates to pixel coordinates
                x1, y1, x2, y2 = pred[:4]
                vehicle_detections.append({
                    'bbox': [x1, y1, x2, y2],
                    'confidence': confidence,
                    'class_id': class_id
                })
                
        return vehicle_detections

    def calculate_density(self, detections, image_size):
        """Calculate traffic density based on vehicle detections"""
        if not detections:
            return 0, 'Baja'
            
        # Count vehicles
        vehicle_count = len(detections)
        
        # Calculate density metrics
        image_area = image_size[0] * image_size[1]
        vehicle_coverage = sum([(d['bbox'][2] - d['bbox'][0]) * (d['bbox'][3] - d['bbox'][1]) 
                              for d in detections])
        density_ratio = vehicle_coverage / image_area
        
        # Classify density
        if vehicle_count > 10 or density_ratio > 0.15:
            congestion = 'Alta'
        else:
            congestion = 'Baja'
            
        return vehicle_count, congestion

    def detect_vehicles(self, image):
        """Main function to detect vehicles and estimate density"""
        # Preprocess image
        input_tensor, original_size = self.preprocess_image(image)
        
        # Run inference
        outputs = self.ort_session.run(None, {'images': input_tensor})
        
        # Process detections
        detections = self.postprocess_output(outputs, original_size)
        
        # Calculate density
        count, congestion = self.calculate_density(detections, original_size)
        
        return {
            'vehicle_count': count,
            'congestion_level': congestion,
            'detections': detections
        }

# Helper function for direct use
def detect_vehicles(image):
    """Convenience function to detect vehicles in an image"""
    detector = VehicleDetector()
    results = detector.detect_vehicles(image)
    
    # Convert numpy types to native Python types for JSON serialization
    return {
        'vehicle_count': int(results['vehicle_count']),
        'congestion_level': results['congestion_level'],
        'detections': [
            {
                'bbox': [float(x) for x in d['bbox']],
                'confidence': float(d['confidence']),
                'class_id': int(d['class_id'])
            } for d in results['detections']
        ]
    }

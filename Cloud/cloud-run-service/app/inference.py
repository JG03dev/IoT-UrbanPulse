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
    
    def detect_stopped_traffic(self, detections):
        if len(detections) < 3:
            return False
            
        # Check for linear alignment of vehicles
        positions = np.array([[(d['bbox'][0] + d['bbox'][2])/2, 
                             (d['bbox'][1] + d['bbox'][3])/2] for d in detections])
        
        if len(positions) >= 3:
            # Calculate distances between consecutive vehicles
            distances = np.linalg.norm(positions[1:] - positions[:-1], axis=1)
            
            # Check for regular spacing (indicating stopped traffic)
            distance_std = np.std(distances)
            mean_distance = np.mean(distances)
            
            # If vehicles are regularly spaced and close together
            if distance_std < 0.1 and mean_distance < 0.2:
                return True
                
        return False
    
    def detect_accidents(self, detections, image_size):
        if len(detections) < 2:
            return False, []

        potential_accidents = []
        
        # Convert normalized coordinates to pixel coordinates
        for i, det1 in enumerate(detections):
            box1 = np.array(det1['bbox'])
            for j, det2 in enumerate(detections[i+1:], i+1):
                box2 = np.array(det2['bbox'])
                
                # Calculate IoU between vehicles
                iou = self._calculate_iou(box1, box2)
                
                # Check for unusual proximity/overlap
                if iou > 0.2:  # Vehicles are unusually close
                    # Calculate additional accident indicators
                    relative_angle = self._calculate_relative_angle(box1, box2)
                    speed_indicator = self._estimate_motion_blur(box1, box2)
                    
                    # Combine multiple factors for accident probability
                    accident_probability = (iou * 0.4 + 
                                         relative_angle * 0.3 + 
                                         speed_indicator * 0.3)
                    
                    if accident_probability > 0.6:
                        potential_accidents.append({
                            'vehicles': [i, j],
                            'probability': float(accident_probability),
                            'location': {
                                'x': float((box1[0] + box2[0]) / 2),
                                'y': float((box1[1] + box2[1]) / 2)
                            }
                        })
        
        return len(potential_accidents) > 0, potential_accidents

    def _calculate_iou(self, box1, box2):
        # Calculate intersection over union
        x1 = max(box1[0], box2[0])
        y1 = max(box1[1], box2[1])
        x2 = min(box1[2], box2[2])
        y2 = min(box1[3], box2[3])
        
        intersection = max(0, x2 - x1) * max(0, y2 - y1)
        area1 = (box1[2] - box1[0]) * (box1[3] - box1[1])
        area2 = (box2[2] - box2[0]) * (box2[3] - box2[1])
        
        return intersection / (area1 + area2 - intersection + 1e-6)

    def _calculate_relative_angle(self, box1, box2):
        # Estimate vehicle orientations based on bounding box aspects
        aspect1 = (box1[2] - box1[0]) / (box1[3] - box1[1])
        aspect2 = (box2[2] - box2[0]) / (box2[3] - box2[1])
        
        # Normalize to [0,1] where 1 indicates high angle difference
        angle_diff = abs(np.arctan(aspect1) - np.arctan(aspect2)) / np.pi
        return angle_diff

    def _estimate_motion_blur(self, box1, box2):
        # Estimate potential motion blur from box characteristics
        # Higher values indicate more potential for rapid motion
        box1_size = (box1[2] - box1[0]) * (box1[3] - box1[1])
        box2_size = (box2[2] - box2[0]) * (box2[3] - box2[1])
        
        # Normalize to [0,1]
        size_diff = abs(box1_size - box2_size) / max(box1_size, box2_size)
        return size_diff

    def postprocess_output(self, output, original_size):
        """Process model output to get vehicle detections"""
        predictions = output[0]  # Shape: (1, 84, 8400)
        
        # Transpose predictions to expected format
        predictions = predictions.transpose((0, 2, 1))  # Now shape: (1, 8400, 84)
        
        num_classes = predictions.shape[2] - 5  # Subtract box coords + confidence
        predictions_reshaped = predictions[0]  # Remove batch dimension
        
        # Get confidence scores
        confidence = predictions_reshaped[:, 4]
        
        # Use a much lower confidence threshold since the model seems to output very low confidence values
        CONFIDENCE_THRESHOLD = 5e-4  # 0.00005
        
        # Filter by confidence threshold
        confident_mask = confidence > CONFIDENCE_THRESHOLD
        if not np.any(confident_mask):
            return []
            
        predictions_reshaped = predictions_reshaped[confident_mask]
        
        # Get class scores and ids
        class_scores = predictions_reshaped[:, 5:]
        class_ids = np.argmax(class_scores, axis=1)
        
        # Filter for vehicle classes
        vehicle_mask = np.isin(class_ids, self.vehicle_classes)
        if not np.any(vehicle_mask):
            return []
            
        filtered_predictions = predictions_reshaped[vehicle_mask]
        filtered_class_ids = class_ids[vehicle_mask]
        
        # Create detection objects
        vehicle_detections = []
        for pred, class_id in zip(filtered_predictions, filtered_class_ids):
            x1, y1, x2, y2 = pred[:4]
            conf = pred[4]
            
            vehicle_detections.append({
                'bbox': [float(x1), float(y1), float(x2), float(y2)],
                'confidence': float(conf),
                'class_id': int(class_id)
            })
        
        print(f"Found {len(vehicle_detections)} vehicles after filtering")
        return vehicle_detections


    def calculate_density(self, detections, image_size):
        """Calculate traffic density based on vehicle detections"""
        if not detections:
            return 0
            
        # Count vehicles
        vehicle_count = len(detections)
        print("Raw detections:", detections)
        print("Number of detections:", len(detections))
        
        # Calculate density metrics
        image_area = image_size[0] * image_size[1]
        vehicle_coverage = sum([(d['bbox'][2] - d['bbox'][0]) * (d['bbox'][3] - d['bbox'][1]) 
                              for d in detections])
        density_ratio = vehicle_coverage / image_area
        
        # Classify density
        is_stopped = self.detect_stopped_traffic(detections)
            
        return vehicle_count

    def detect_vehicles(self, image):
        """Main function to detect vehicles and estimate density"""
        # Preprocess image
        input_tensor, original_size = self.preprocess_image(image)
        
        # Run inference
        outputs = self.ort_session.run(None, {'images': input_tensor})
        
        # Process detections
        detections = self.postprocess_output(outputs, original_size)
        
        # Calculate density
        count = self.calculate_density(detections, original_size)

        accident_detected, accident_details = self.detect_accidents(detections, original_size)
        
        return {
            'vehicle_count': count,
            'accident_detected': accident_detected,
            'accident_details': accident_details,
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
        'accident_detected': int(results['accident_detected']),
        'accident_details': results['accident_details'],
        'detections': [
            {
                'bbox': [float(x) for x in d['bbox']],
                'confidence': float(d['confidence']),
                'class_id': int(d['class_id'])
            } for d in results['detections']
        ]
    }

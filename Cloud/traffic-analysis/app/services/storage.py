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
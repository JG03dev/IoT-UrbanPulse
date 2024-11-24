# test_upload.py
import requests
from pathlib import Path

def test_upload():
    # URL for local testing
    url = 'http://localhost:8080/upload'
    
    # Test the health check endpoint first
    health_response = requests.get('http://localhost:8080')
    print(f"Health check response: {health_response.json()}")
    
    # Create a small test image if you don't have one
    test_image_path = Path('test_image.jpg')
    if not test_image_path.exists():
        from PIL import Image
        import numpy as np
        
        # Create a simple test image
        img_array = np.random.randint(0, 255, (100, 100, 3), dtype=np.uint8)
        img = Image.fromarray(img_array)
        img.save(test_image_path)
    
    # Upload the image
    with open(test_image_path, 'rb') as f:
        files = {'image': ('accident_image.jpg', f, 'image/jpeg')}
        response = requests.post(url, data={'device_id': 1}, files=files)
    
    print(f"Status Code: {response.status_code}")
    print(f"Response: {response.json()}")

if __name__ == "__main__":
    test_upload()
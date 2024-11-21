import os
from datetime import datetime
from flask import Flask, request, jsonify
from flask_cors import CORS
from google.cloud import storage
import uuid
from connector import connect_with_connector
from sqlalchemy.sql import text
from inference import detect_vehicles
import cv2
import numpy as np

app = Flask(__name__)
CORS(app)  

# Configure Google Cloud Storage
BUCKET_NAME = os.getenv('BUCKET_NAME')
storage_client = storage.Client()
bucket = storage_client.bucket(BUCKET_NAME)


def execute_query(query, response=True, param_values={}):
    pool = connect_with_connector()
    try:
        with pool.connect() as conn:
            if isinstance(query, str):
                result = conn.execute(text(query), param_values)
            else:
                result = conn.execute(query, param_values)

            conn.commit()
            if response: # If we expect a response
                return result.mappings().all()

    finally:
        pool.dispose()

def allowed_file(filename):
    """Check if the file extension is allowed"""
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

@app.route('/', methods=['GET'])
def health_check():
    """Health check endpoint"""
    query = "SELECT * FROM users WHERE id = :uid"
    rows = execute_query(query, response=True, param_values={'uid': 1})
    ids = [dict(row.items()) for row in rows]
    if ids:
        return {'status': 'healthy'}, 200
    else:
        return {'status': 'unhealthy'}, 200

@app.route('/upload', methods=['POST', 'OPTIONS'])
def upload_image():
    # Handle preflight requests
    if request.method == 'OPTIONS':
        return '', 204
        
    # Check if image file is present in request
    if 'image' not in request.files:
        app.logger.error("No image file in request")
        return jsonify({'error': 'No image file in request'}), 400
    
    file = request.files['image']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': 'File type not allowed'}), 400
    
    try:
        # Read image for vehicle detection
        file_bytes = file.read()
        nparr = np.frombuffer(file_bytes, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if image is None:
            return jsonify({'error': 'Failed to decode image'}), 400

        file_data = file_bytes
        
        # Detect vehicles
        results = detect_vehicles(image)
        
        # Reset file pointer for upload
        file.seek(0)
        
        timestamp = request.form.get('timestamp', datetime.now().strftime("%Y%m%d_%H%M%S"))
        device_id = request.form.get('device_id', 'unknown_device')
        
        original_extension = file.filename.rsplit('.', 1)[1].lower()
        new_filename = f"{device_id}_{timestamp}.{original_extension}"
        
        blob = bucket.blob(new_filename)
        blob.upload_from_file(file)
        
        blob.metadata = {
            'timestamp': timestamp,
            'device_id': device_id,
            'original_filename': file.filename,
            'size': str(len(file_data)),
            'vehicle_count': results['vehicle_count'],
            'congestion_level': results['congestion_level']
        }
        blob.patch()
        
        public_url = f"https://storage.googleapis.com/{BUCKET_NAME}/{new_filename}"
        
        return jsonify({
            'message': 'File uploaded successfully',
            'filename': new_filename,
            'url': public_url,
            'metadata': blob.metadata,
            'vehicle_detection': results
        }), 200
        
    except Exception as e:
        app.logger.error(f"Upload error: {str(e)}")
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 8080)))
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

# New map structure: street_id: [vehicle_threshold_for_dense, vehicle_threshold_for_stopped]
def get_street_thresholds(street_id):
    """Get thresholds for a specific street from database"""
    query = """
    SELECT threshold_values
    FROM street_thresholds
    WHERE street_id = :street_id
    """
    result = execute_query(query, param_values={'street_id': street_id})
    if result and result[0]['threshold_values']:
        return result[0]['threshold_values']
    return [5, 10]  # Default thresholds if none found

def calculate_density_status(vehicle_count, street_id):
    """Calculate density status based on thresholds from database"""
    thresholds = get_street_thresholds(street_id)  # Get thresholds from database
    
    if vehicle_count >= thresholds[1]:
        return 2  # Stopped
    elif vehicle_count >= thresholds[0]:
        return 1  # Dense
    else:
        return 0  # Fluid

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

def get_street_info(street_id):
    """Get street information including current density status and city"""
    query = """
    SELECT s.id, s.name, s.density, s.city_id, ts.city
    FROM streets s
    JOIN traffic_status ts ON s.city_id = ts.id
    WHERE s.id = :street_id
    """
    result = execute_query(query, param_values={'street_id': street_id})
    return result[0] if result else None
    
def update_street_density(street_id, new_status, vehicle_count, timestamp):
    """Update street density and create traffic news if status changed"""
    # Get current street status
    street_info = get_street_info(street_id)
    if not street_info:
        return
    
    current_status = street_info['density']
    
    # Update street density
    update_street = """
    UPDATE streets 
    SET density = :vehicle_count
    WHERE id = :street_id
    """
    execute_query(update_street, response=False, 
                 param_values={'vehicle_count': vehicle_count, 'street_id': street_id})
    
    # If status changed, create traffic news
    if current_status != new_status:
        print("Status changed, uploading news")
        # Clean old news first
        clean_old_news = """
        DELETE FROM traffic_news 
        WHERE time < NOW() - INTERVAL '24 hours'
        """
        execute_query(clean_old_news, response=False)
        
        # Try to update existing news for this street
        update_news = """
        UPDATE traffic_news 
        SET status = :status,
            time = :timestamp
        WHERE street_id = :street_id
        RETURNING id
        """
        result = execute_query(
            update_news,
            param_values={
                'street_id': street_id,
                'status': new_status,
                'timestamp': datetime.strptime(timestamp, "%Y%m%d_%H%M%S")
            }
        )

        # If no existing news was updated (result is empty), insert new one
        if not result:
            insert_news = """
            INSERT INTO traffic_news (street_id, status, time)
            VALUES (:street_id, :status, :timestamp)
            """
            execute_query(
                insert_news,
                response=False,
                param_values={
                    'street_id': street_id,
                    'status': new_status,
                    'timestamp': datetime.strptime(timestamp, "%Y%m%d_%H%M%S")
                }
            )

def update_city_status(city_id):
    """Update city status based on majority of street statuses"""
    query = """
    WITH street_counts AS (
        SELECT 
            density,
            COUNT(*) as count
        FROM streets
        WHERE city_id = :city_id
        GROUP BY density
        ORDER BY count DESC
        LIMIT 1
    )
    SELECT density, count
    FROM street_counts
    """
    result = execute_query(query, param_values={'city_id': city_id})
    
    if result:
        majority_status = result[0]['density']
        
        update_query = """
        UPDATE traffic_status
        SET status = :status,
            updated_at = NOW()
        WHERE id = :city_id
        """
        execute_query(update_query, response=False,
                     param_values={'status': majority_status, 'city_id': city_id})
        
def update_traffic_data(street_id, timestamp, detection_results):
    """Update traffic status and statistics with new street-based approach"""
    street_info = get_street_info(street_id)
    if not street_info:
        return
    
    vehicle_count = detection_results['vehicle_count']
    new_status = calculate_density_status(vehicle_count, street_id)
    
    # Update street and create news if needed
    update_street_density(street_id, new_status, vehicle_count, timestamp)
    
    # Update city status
    update_city_status(street_info['city_id'])
    
    # Add traffic statistics - Updated to use street_id
    stats_insert = """
    INSERT INTO traffic_statistics (day, hour, density, street_id)
    VALUES (:day, :hour, :density, :street_id)
    """
    dt = datetime.strptime(timestamp, "%Y%m%d_%H%M%S")
    execute_query(
        stats_insert,
        response=False,
        param_values={
            'day': dt.date(),
            'hour': dt.hour,
            'density': vehicle_count,
            'street_id': street_id  # Changed from traffic_status_id to street_id
        }
    )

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

        timestamp = request.form.get('timestamp', datetime.now().strftime("%Y%m%d_%H%M%S"))
        street_id = int(request.form.get('device_id'))  # Now expecting street_id instead of device_id

        # Detect vehicles
        results = detect_vehicles(image)
        
        # Reset file pointer for upload
        file.seek(0)
        

        update_traffic_data(street_id, timestamp, results)
        
        original_extension = file.filename.rsplit('.', 1)[1].lower()
        new_filename = f"{street_id}_{timestamp}.{original_extension}"
        
        blob = bucket.blob(new_filename)
        blob.upload_from_file(file)
        
        blob.metadata = {
            'timestamp': timestamp,
            'device_id': street_id,
            'original_filename': file.filename,
            'size': str(len(file_data)),
            'vehicle_count': results['vehicle_count']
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
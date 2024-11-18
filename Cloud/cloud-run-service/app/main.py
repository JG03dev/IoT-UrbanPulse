# app/main.py
import os
from flask import Flask, request
from google.cloud import storage
from werkzeug.utils import secure_filename
import uuid
import datetime

app = Flask(__name__)

# Configure Google Cloud Storage
BUCKET_NAME = os.getenv('BUCKET_NAME')
storage_client = storage.Client()
bucket = storage_client.bucket(BUCKET_NAME)

def allowed_file(filename):
    """Check if the file extension is allowed"""
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

@app.route('/', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return {'status': 'healthy'}, 200

@app.route('/upload', methods=['POST'])
def upload_image():
    if 'image' not in request.files:
        return {'error': 'No image file in request'}, 400
    
    file = request.files['image']
    if file.filename == '':
        return {'error': 'No selected file'}, 400
    
    if not allowed_file(file.filename):
        return {'error': 'File type not allowed'}, 400
    
    try:
        # Create a unique filename
        original_extension = file.filename.rsplit('.', 1)[1].lower()
        new_filename = f"{uuid.uuid4()}.{original_extension}"
        
        # Upload to Google Cloud Storage
        blob = bucket.blob(new_filename)
        blob.upload_from_file(file)
        
        # Generate a signed URL instead of making the blob public
        url = blob.generate_signed_url(
            version="v4",
            expiration=datetime.timedelta(minutes=15),
            method="GET",
        )
        
        return {
            'message': 'File uploaded successfully',
            'filename': new_filename,
            'url': url,  # This is a temporary signed URL
            'public_url': f"https://storage.googleapis.com/{BUCKET_NAME}/{new_filename}"  # This will work if bucket is public
        }, 200
        
    except Exception as e:
        return {'error': str(e)}, 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 8080)))
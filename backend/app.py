from flask import Flask, request, jsonify
from flask_cors import CORS
import tensorflow as tf
import numpy as np
from PIL import Image
import io
import os
from threading import Lock

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 10 * 1024 * 1024  # 10 MB, the limit shown on the upload page
CORS(app)

# A small file can unpack into a huge picture and use up the server's memory: Pillow refuses twice this many pixels.
Image.MAX_IMAGE_PIXELS = 25_000_000

# Load the TFLite model
interpreter = tf.lite.Interpreter(model_path='model.tflite')
interpreter.allocate_tensors()
# One interpreter serves every request and can't run twice at once, so requests take turns.
model_lock = Lock()

# Get input and output details
input_details = interpreter.get_input_details()
output_details = interpreter.get_output_details()

# Define the class labels
CLASS_LABELS = ['ARMD', 'Cataract', 'Diabetic Retinopathy', 'Glaucoma', 'Normal']

def preprocess_image(image_bytes):
    # Convert bytes to PIL Image
    img = Image.open(io.BytesIO(image_bytes)).convert('RGB')  # the model needs 3 channels: PNGs can have 1 or 4
    
    # Resize image to match model input size (224x224)
    img = img.resize((224, 224))
    
    # Convert to numpy array and normalize
    img_array = np.array(img, dtype=np.float32) / 255.0
    
    # Add batch dimension
    img_array = np.expand_dims(img_array, axis=0)
    
    return img_array

@app.errorhandler(413)
def file_too_large(error):
    return jsonify({'error': 'The image is larger than 10 MB'}), 413

@app.route('/predict', methods=['POST'])
def predict():
    # Check if image file is present in request
    if 'image' not in request.files:
        return jsonify({'error': 'No image file provided'}), 400

    # Get the image file
    image_file = request.files['image']

    # Preprocess the image
    try:
        processed_image = preprocess_image(image_file.read())
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        return jsonify({'error': 'The file is not an image that can be read'}), 400

    try:
        with model_lock:
            # Set the input tensor
            interpreter.set_tensor(input_details[0]['index'], processed_image)
            
            # Run inference
            interpreter.invoke()
            
            # Get the output tensor
            predictions = interpreter.get_tensor(output_details[0]['index'])[0]
        
        # Get the predicted class and confidence scores
        predicted_class = CLASS_LABELS[np.argmax(predictions)]
        confidence_scores = {
            label: float(score) for label, score in zip(CLASS_LABELS, predictions)
        }
        
        # Prepare response
        response = {
            'prediction': predicted_class,
            'confidence': confidence_scores,
            'filename': image_file.filename
        }
        
        return jsonify(response)
    
    except Exception:
        app.logger.exception('Prediction failed')
        return jsonify({'error': 'The image could not be analysed'}), 500

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5005))
    app.run(host="0.0.0.0", port=port) 
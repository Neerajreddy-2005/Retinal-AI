import base64
import io
import json
import os
from pathlib import Path
from threading import Lock

import numpy as np
import onnxruntime
from flask import Flask, jsonify, request
from flask_cors import CORS
from PIL import Image, ImageChops, ImageDraw

HERE = Path(__file__).parent

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 10 * 1024 * 1024  # 10 MB, the limit shown on the upload page
CORS(app)

# A small file can unpack into a huge picture and use up the server's memory. Pillow refuses twice this many pixels
# before opening it, and open_photo refuses more than this many after shrinking.
Image.MAX_IMAGE_PIXELS = 25_000_000

# Taken from the training report: a new model.onnx needs its own classes, picture size and limits here.
settings = json.loads((HERE / 'model.json').read_text(encoding='utf-8'))
CLASS_LABELS = settings['classes']
PICTURE_SIZE = settings['picture_size']
LIMITS = settings['limits']  # the score an answer needs: 'Normal' has its own, 'condition' is for every other eye answer
# Pillow can open many more, some through outside programs: an upload has no use for them.
FORMATS = ('JPEG', 'PNG', 'WEBP', 'BMP', 'TIFF', 'GIF')
NOT_AN_EYE = 'Not an eye photo'
UNSURE = 'Unsure'

# The free server has a small part of one processor: more threads would only spend it waiting for each other.
options = onnxruntime.SessionOptions()
options.intra_op_num_threads = 1
session = onnxruntime.InferenceSession(str(HERE / 'model.onnx'), options, providers=['CPUExecutionProvider'])
# Opening a photo and scoring it both take turns, so that several uploads at once don't use up the server's memory.
work_lock = Lock()

MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def longest_block(counts):
    """The longest unbroken run of rows (or columns) with at least 15% of the bright pixels of the fullest one."""
    kept = np.flatnonzero(counts > 0.15 * counts.max())
    return max(np.split(kept, np.flatnonzero(np.diff(kept) > 1) + 1), key=len)


def open_photo(data):
    """Opens a photo, and shrinks a large one straight away so that preparing it needs far less memory.

    It stays at least four times as large as the picture the model sees.
    """
    enough = 4 * PICTURE_SIZE
    image = Image.open(io.BytesIO(data), formats=FORMATS)
    image.draft(None, (enough, enough))  # a JPEG can be read at a half, a quarter or an eighth of its size
    if image.width * image.height > Image.MAX_IMAGE_PIXELS:
        raise Image.DecompressionBombError
    factor = min(image.size) // enough
    if factor > 1:
        image = (image if image.mode == 'RGB' else image.convert('RGB')).reduce(factor)
    return image


def eye_circle(size):
    """A mask of the round part of the picture, where the eye is."""
    circle = Image.new('L', size, 0)
    ImageDraw.Draw(circle).ellipse((0, 0, size[0] - 1, size[1] - 1), fill=255)
    return circle


def prepare(image):
    """Cuts off the black border, resizes and blackens the corners. training/train.py must do exactly the same.

    Text printed by the camera doesn't count as part of the eye: it is too short, or a dark gap separates it from the eye.
    """
    if image.mode != 'RGB':  # PNGs can have 1 or 4 channels
        image = image.convert('RGB')
    bright = np.asarray(image.convert('L')) > 10
    rows, columns = (longest_block(n) for n in (bright.sum(axis=1), bright.sum(axis=0)))
    if len(rows) >= 2 and len(columns) >= 2:
        image = image.crop((columns[0], rows[0], columns[-1] + 1, rows[-1] + 1))
    image = image.resize((PICTURE_SIZE, PICTURE_SIZE), Image.Resampling.BILINEAR)
    return Image.composite(image, Image.new('RGB', image.size), eye_circle(image.size))


def run_model(picture):
    """The score of every class (adding up to 1) and, for every class, the map of where its score came from."""
    pixels = (np.asarray(picture, dtype=np.float32) / 255 - MEAN) / STD
    with work_lock:
        scores, maps = session.run(None, {'photo': pixels.transpose(2, 0, 1)[None]})
    exponent = np.exp(scores[0] - scores[0].max())
    return exponent / exponent.sum(), maps[0]


def draw_heatmap(picture, class_map):
    """The photo with the parts that raised the score in red, as a data URL.

    The blackened corners raise the score of every photo and say nothing about it, so they are left out.
    """
    inside = np.asarray(eye_circle(class_map.shape[::-1])) > 0
    strength = np.maximum(class_map, 0) * inside
    strength = strength / max(float(strength.max()), 1e-6)
    mask = Image.fromarray((strength * 160).astype(np.uint8)).resize(picture.size, Image.Resampling.BICUBIC)
    mask = ImageChops.multiply(mask, eye_circle(picture.size))
    data = io.BytesIO()
    Image.composite(Image.new('RGB', picture.size, (255, 0, 0)), picture, mask).save(data, 'JPEG', quality=85)
    return 'data:image/jpeg;base64,' + base64.b64encode(data.getvalue()).decode()


@app.errorhandler(413)
def file_too_large(error):
    return jsonify({'error': 'The image is larger than 10 MB'}), 413


@app.route('/predict', methods=['POST'])
def predict():
    if 'image' not in request.files:
        return jsonify({'error': 'No image file provided'}), 400

    try:
        with work_lock:
            picture = prepare(open_photo(request.files['image'].read()))
    except Image.DecompressionBombError:
        return jsonify({'error': 'The image has too many pixels'}), 413
    except (OSError, SyntaxError, ValueError):
        return jsonify({'error': 'The file is not an image that can be read'}), 400

    try:
        scores, maps = run_model(picture)
        best = int(np.argmax(scores))
        prediction = CLASS_LABELS[best]
        if prediction != NOT_AN_EYE and scores[best] < LIMITS.get(prediction, LIMITS['condition']):
            prediction = UNSURE
        return jsonify({
            'prediction': prediction,
            'confidence': {label: float(score) for label, score in zip(CLASS_LABELS, scores)},
            'heatmap': None if prediction in (NOT_AN_EYE, UNSURE) else draw_heatmap(picture, maps[best]),
        })
    except Exception:
        app.logger.exception('Prediction failed')
        return jsonify({'error': 'The image could not be analysed'}), 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5005))
    app.run(host="0.0.0.0", port=port)

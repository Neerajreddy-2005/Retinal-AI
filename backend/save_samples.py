"""Saves the model's answers for the website's sample photos, so that they show without waiting for the server.

The website shows WebP copies, which are less than half as large. The model reads the JPEG originals.
Run it after changing model.onnx or a sample photo: python save_samples.py
"""
import base64
import io
import json
from pathlib import Path

from PIL import Image

from app import app

SAMPLES = Path(__file__).parent.parent / 'frontend' / 'public' / 'samples'
ANSWERS = Path(__file__).parent.parent / 'frontend' / 'src' / 'data' / 'sampleAnswers.json'
NAMES = ['armd', 'diabetic-retinopathy', 'cataract', 'glaucoma', 'normal', 'unsure']


def answer(name):
    with open(SAMPLES / f'{name}.jpg', 'rb') as photo:
        return app.test_client().post('/predict', data={'image': photo}).get_json()


def save_webp(picture, name):
    Image.open(picture).save(SAMPLES / f'{name}.webp', quality=82, method=6)


if __name__ == '__main__':
    answers = {}
    for name in NAMES:
        result = answer(name)
        save_webp(SAMPLES / f'{name}.jpg', name)
        if result['heatmap']:
            save_webp(io.BytesIO(base64.b64decode(result['heatmap'].split(',')[1])), f'{name}-heatmap')
            result['heatmap'] = f'/samples/{name}-heatmap.webp'
        answers[name] = result
    ANSWERS.parent.mkdir(exist_ok=True)
    ANSWERS.write_text(json.dumps(answers, indent=2) + '\n', encoding='utf-8')

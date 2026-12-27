"""Saves the model's answers for the website's sample photos, so that they show without waiting for the server.

Run it after changing model.onnx or a sample photo: python save_samples.py
"""
import base64
import json
from pathlib import Path

from app import app

SAMPLES = Path(__file__).parent.parent / 'frontend' / 'public' / 'samples'
ANSWERS = Path(__file__).parent.parent / 'frontend' / 'src' / 'data' / 'sampleAnswers.json'
NAMES = ['diabetic-retinopathy', 'normal', 'armd', 'retinitis', 'unsure', 'drusen']


def answer(name):
    with open(SAMPLES / f'{name}.jpg', 'rb') as photo:
        return app.test_client().post('/predict', data={'image': photo}).get_json()


if __name__ == '__main__':
    answers = {}
    for name in NAMES:
        result = answer(name)
        if result['heatmap']:
            (SAMPLES / f'{name}-heatmap.jpg').write_bytes(base64.b64decode(result['heatmap'].split(',')[1]))
            result['heatmap'] = f'/samples/{name}-heatmap.jpg'
        answers[name] = result
    ANSWERS.parent.mkdir(exist_ok=True)
    ANSWERS.write_text(json.dumps(answers, indent=2) + '\n', encoding='utf-8')

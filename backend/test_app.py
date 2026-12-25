"""Tests for the prediction API, with the real model. Run from backend/: python -m unittest test_app -v"""
import io
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

from PIL import Image

import app as api


def picture(mode="RGB", size=(300, 300), kind="PNG"):
    data = io.BytesIO()
    Image.new(mode, size).save(data, kind)
    return data.getvalue()


def send(data, name="eye.png"):
    return api.app.test_client().post("/predict", data={"image": (io.BytesIO(data), name)})


class Predict(unittest.TestCase):
    def test_every_picture_type_gets_five_scores(self):
        for mode, kind in (("RGB", "PNG"), ("RGBA", "PNG"), ("L", "PNG"), ("P", "PNG"), ("RGB", "JPEG")):
            with self.subTest(mode=mode, kind=kind):
                response = send(picture(mode, kind=kind))
                self.assertEqual(response.status_code, 200)
                scores = response.get_json()["confidence"]
                self.assertEqual(set(scores), set(api.CLASS_LABELS))
                self.assertAlmostEqual(sum(scores.values()), 1, places=3)

    def test_uploads_at_the_same_moment_all_succeed(self):
        with ThreadPoolExecutor(8) as pool:
            codes = list(pool.map(lambda _: send(picture()).status_code, range(24)))
        self.assertEqual(codes, [200] * 24)

    def test_missing_file_is_refused(self):
        self.assertEqual(api.app.test_client().post("/predict").status_code, 400)

    def test_files_that_are_not_readable_pictures_are_refused(self):
        for data in (b"", b"not a picture", picture()[:60]):
            with self.subTest(data=data[:10]):
                self.assertEqual(send(data).status_code, 400)

    def test_a_picture_with_too_many_pixels_is_refused(self):
        self.assertEqual(send(picture("1", (8000, 8000))).status_code, 400)

    def test_a_file_over_10_mb_is_refused(self):
        self.assertEqual(send(b"0" * (10 * 1024 * 1024 + 1)).status_code, 413)

    def test_internal_errors_are_not_shown(self):
        with mock.patch.object(api, "interpreter") as broken:
            broken.invoke.side_effect = RuntimeError("secret path")
            response = send(picture())
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("secret", response.get_data(as_text=True))


if __name__ == "__main__":
    unittest.main()

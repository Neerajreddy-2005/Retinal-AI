"""Tests for the prediction API, with the real model. Run from backend/: python -m unittest test_app -v"""
import base64
import io
import json
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

import numpy as np
from PIL import Image, ImageDraw

import app as api
import save_samples

api.UPLOADS_PER_MINUTE = 1000  # these tests are one visitor sending many photos


def picture(mode="RGB", size=(300, 300), kind="PNG"):
    data = io.BytesIO()
    Image.new(mode, size).save(data, kind)
    return data.getvalue()


def send(data, name="eye.png"):
    return api.app.test_client().post("/predict", data={"image": (io.BytesIO(data), name)})


class Samples(unittest.TestCase):
    def test_the_saved_answers_on_the_website_are_still_this_models_answers(self):
        saved = json.loads(save_samples.ANSWERS.read_text(encoding="utf-8"))
        self.assertEqual(list(saved), save_samples.NAMES)
        for name, old in saved.items():
            with self.subTest(sample=name):
                new = save_samples.answer(name)
                self.assertEqual(new["prediction"], old["prediction"])
                for label, score in new["confidence"].items():
                    self.assertAlmostEqual(score, old["confidence"][label], places=2)


class Predict(unittest.TestCase):
    def test_every_picture_type_gets_a_score_for_each_class(self):
        for mode, kind in (("RGB", "PNG"), ("RGBA", "PNG"), ("L", "PNG"), ("P", "PNG"), ("RGB", "JPEG"), ("RGB", "MPO"), ("RGB", "WEBP"), ("RGB", "TIFF")):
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
        for data in (b"", b"not a picture", picture()[:60], picture(kind="EPS")):
            with self.subTest(data=data[:10]):
                self.assertEqual(send(data).status_code, 400)

    def test_a_picture_with_too_many_pixels_is_refused(self):
        for size in ((8000, 8000), (5100, 5100)):
            with self.subTest(size):
                self.assertEqual(send(picture("1", size)).status_code, 413)

    def test_files_that_cost_more_memory_have_lower_limits(self):
        for size, mode, kind, options in (
            ((3000, 2700), "RGB", "WEBP", {}),
            ((3600, 3500), "RGB", "JPEG", {"progressive": True}),
            ((3600, 3500), "RGBA", "PNG", {}),
            ((3600, 3500), "L", "TIFF", {}),
        ):
            with self.subTest(kind=kind, mode=mode):
                data = io.BytesIO()
                Image.new(mode, size).save(data, kind, **options)
                self.assertEqual(send(data.getvalue()).status_code, 413)

    def test_a_long_narrow_photo_is_opened_smaller(self):
        for kind in ("JPEG", "PNG"):
            self.assertEqual(api.open_photo(picture("RGB", (3071, 8140), kind)).size, (1536, 4070))

    def test_one_visitor_cannot_keep_the_server_busy(self):
        api.recent_uploads.clear()
        post = lambda who: api.app.test_client().post("/predict", headers={"CF-Connecting-IP": who}).status_code
        with mock.patch.object(api, "UPLOADS_PER_MINUTE", 2), mock.patch.object(api.time, "monotonic", return_value=1000) as clock:
            self.assertEqual([post("a"), post("a"), post("a"), post("b")], [400, 400, 429, 400])
            clock.return_value = 1061
            self.assertEqual(post("a"), 400)
        api.recent_uploads.clear()

    def test_a_large_photo_is_opened_smaller_and_gets_the_same_answer(self):
        photo = Image.open(save_samples.SAMPLES / "armd.jpg")
        answers = []
        for size, kind in ((1600, "JPEG"), (6400, "JPEG"), (4800, "PNG")):
            data = io.BytesIO()
            photo.resize((size, size)).save(data, kind, compress_level=1)
            self.assertLessEqual(api.open_photo(data.getvalue()).width, 1600)
            with mock.patch.dict(api.app.config, MAX_CONTENT_LENGTH=None):
                answers.append(send(data.getvalue()).get_json())
        for large in answers[1:]:
            self.assertEqual(large["prediction"], "ARMD")
            self.assertAlmostEqual(large["confidence"]["ARMD"], answers[0]["confidence"]["ARMD"], delta=0.02)

    def test_a_file_over_10_mb_is_refused(self):
        self.assertEqual(send(b"0" * (10 * 1024 * 1024 + 1)).status_code, 413)

    def test_internal_errors_are_not_shown(self):
        with mock.patch.object(api, "session") as broken:
            broken.run.side_effect = RuntimeError("secret path")
            response = send(picture())
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("secret", response.get_data(as_text=True))

    def test_pictures_that_are_not_eyes_are_refused(self):
        page = Image.new("RGB", (400, 500), "white")
        for y in range(20, 480, 20):
            ImageDraw.Draw(page).text((20, y), "An ordinary page of text, not a retina", fill="black")
        noise = Image.fromarray(np.random.default_rng(1).integers(0, 256, (300, 300, 3), dtype=np.uint8))
        for name, image in (("page", page), ("noise", noise), ("plain", Image.new("RGB", (300, 300), "orange"))):
            with self.subTest(name):
                data = io.BytesIO()
                image.save(data, "PNG")
                answer = send(data.getvalue()).get_json()
                self.assertEqual(answer["prediction"], api.NOT_AN_EYE)
                self.assertIsNone(answer["heatmap"])


class Prepare(unittest.TestCase):
    """The eye fills the picture, whatever surrounds it."""

    def eye(self, size=(900, 600), text=False):
        image = Image.new("RGB", size)
        ImageDraw.Draw(image).ellipse((250, 100, 650, 500), fill=(200, 90, 40))
        if text:
            ImageDraw.Draw(image).text((5, 5), "Date: 2026-12-27 10:16:39", fill="white")
        return image

    def test_text_printed_by_the_camera_does_not_shrink_the_eye(self):
        np.testing.assert_array_equal(np.asarray(api.prepare(self.eye(text=True))), np.asarray(api.prepare(self.eye())))

    def test_corners_are_black_and_the_middle_is_kept(self):
        pixels = np.asarray(api.prepare(Image.new("RGB", (500, 300), "orange")))
        self.assertEqual(pixels[[0, 0, -1, -1], [0, -1, 0, -1]].max(), 0)
        self.assertEqual(tuple(pixels[160, 160]), (255, 165, 0))

    def test_black_and_very_small_or_narrow_pictures_work(self):
        for image in (Image.new("RGB", (300, 300)), Image.new("RGB", (1, 1), "white"), Image.new("RGB", (3000, 2), "white")):
            with self.subTest(image.size):
                self.assertEqual(api.prepare(image).size, (api.PICTURE_SIZE,) * 2)


class Answer(unittest.TestCase):
    """What is answered for given scores, with the model replaced."""

    def answer(self, label, score):
        others = (1 - score) / (len(api.CLASS_LABELS) - 1)
        scores = np.array([score if name == label else others for name in api.CLASS_LABELS])
        maps = np.zeros((len(api.CLASS_LABELS), 10, 10), dtype=np.float32)
        maps[:, 0, 0] = 5  # the black corner
        maps[:, 3, 2] = 1
        with mock.patch.object(api, "run_model", return_value=(scores, maps)):
            return send(picture()).get_json()

    def setUp(self):
        limits = mock.patch.object(api, "LIMITS", {"Normal": 0.7, "condition": 0.8})
        limits.start()
        self.addCleanup(limits.stop)

    def test_normal_and_the_conditions_have_their_own_limit(self):
        for label, limit in (("Normal", 0.7), ("Glaucoma", 0.8), ("Other condition", 0.8)):
            with self.subTest(label):
                self.assertEqual(self.answer(label, limit)["prediction"], label)
                unsure = self.answer(label, limit - 0.01)
                self.assertEqual(unsure["prediction"], api.UNSURE)
                self.assertIsNone(unsure["heatmap"])

    def test_not_an_eye_photo_needs_no_limit(self):
        self.assertEqual(self.answer(api.NOT_AN_EYE, 0.4)["prediction"], api.NOT_AN_EYE)

    def test_heatmap_is_red_where_the_score_came_from_but_not_in_the_black_corners(self):
        kind, data = self.answer("Glaucoma", 0.9)["heatmap"].split(",")
        self.assertEqual(kind, "data:image/jpeg;base64")
        pixels = np.asarray(Image.open(io.BytesIO(base64.b64decode(data))))
        self.assertGreater(pixels[134, 96, 0], 100)
        self.assertLess(pixels[5, 5, 0], 20)
        self.assertLess(pixels[-5, -5, 0], 20)


if __name__ == "__main__":
    unittest.main()

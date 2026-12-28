"""Tests for the parts of train.py that decide what is trained on, tested on and answered. Run from training/: python -m unittest test_train -v"""
import io
import unittest

import numpy as np
import pandas as pd

import train as t


def scores(guess: list[int], top: list[float]) -> np.ndarray:
	table = np.zeros((len(guess), len(t.CLASSES)))
	for row, k, p in zip(table, guess, top):
		row[:] = (1 - p) / (len(t.CLASSES) - 1)
		row[k] = p
	return table


class Answers(unittest.TestCase):
	limits = {"Normal": 0.9, "condition": 0.7}

	def test_each_answer_needs_its_own_limit(self):
		given = t.answer(scores([4, 4, 2, 2, t.OTHER, t.NOT_EYE], [0.89, 0.9, 0.69, 0.7, 0.8, 0.4]), self.limits)
		self.assertEqual(given.tolist(), [t.UNSURE, 4, t.UNSURE, 2, t.OTHER, t.NOT_EYE])

	def test_limits_keep_the_promised_shares(self):
		rng = np.random.default_rng(0)
		y = rng.choice([0, 1, 2, 3, 4, t.OTHER], 3000)
		top = rng.uniform(0.3, 0.99, 3000)
		guess = np.where(rng.random(3000) < top, y, 4)  # right more often when sure, otherwise "Normal"
		wrong = (guess == 4) & (y == 4) & (rng.random(3000) < 0.5)
		guess[wrong] = 2
		probability = scores(guess, top)
		given = t.answer(probability, t.find_limits(y, probability))
		self.assertLessEqual((given[y != 4] == 4).mean(), 0.1)
		named = (given != 4) & (given != t.UNSURE)
		self.assertGreaterEqual((given == y)[named].mean(), 0.8)
		self.assertGreater(named.sum(), 0)

	def test_the_limit_for_normal_is_never_under_the_one_set_by_hand(self):
		y = np.array([4] * 50 + [2] * 50)
		self.assertEqual(t.find_limits(y, scores(y.tolist(), [0.9] * 100))["Normal"], t.LOWEST_NORMAL_LIMIT)

	def test_hopeless_scores_get_the_strictest_limits(self):
		y = np.array([0] * 50)
		self.assertEqual(t.find_limits(y, scores([4] * 25 + [2] * 25, [0.999] * 50)), {"Normal": 0.99, "condition": 0.95})


class Splits(unittest.TestCase):
	def table(self) -> pd.DataFrame:
		rows = [("known", k % 5, "train", 100 + k) for k in range(300)]
		rows += [(h, k % 5, "outside", 1000 + 100 * i + k) for i, h in enumerate(sum(t.NEW_HOSPITALS, ())) for k in range(20)]
		rows += [("IDRiD", 4, "final", 5000 + k) for k in range(10)]
		rows += [("known", 1, "train", 1000), ("known", 4, "train", 5000), ("FIVES", 4, "outside", 5001), ("FIVES", 1, "outside", 1001)]
		return pd.DataFrame(rows, columns=["source", "y", "role", "group"])

	def test_copies_are_dropped_from_the_less_protected_side(self):
		self.assertEqual(t.split(self.table())[-4:].tolist(), ["dropped", "dropped", "dropped", "outside"])

	def test_photos_of_unknown_patients_are_not_one_patient(self):  # this once made 884 Chaksu photos one patient
		self.assertEqual([t.patient_key("A", p) for p in (None, float("nan"), "p1", 7)], [None, None, "A/p1", "A/7"])
		prints = np.random.default_rng(0).normal(size=(40, 2304)).astype(np.float32)
		table = pd.DataFrame({"source": "A", "patient": [t.patient_key("A", p) for p in [float("nan")] * 38 + ["p1", "p1"]]})
		self.assertEqual(sorted(pd.Series(t.group_photos(table, prints)).value_counts())[-2:], [1, 2])

	def test_doubtful_photos_are_never_trained_on(self):
		table = pd.concat([self.table(), pd.DataFrame([(t.DOUBTFUL, 3, "doubtful", 9000), (t.DOUBTFUL, 3, "doubtful", 100)], columns=self.table().columns)], ignore_index=True)
		table["part"] = t.split(table)
		self.assertEqual(table.part.iloc[-2:].tolist(), ["doubtful", "dropped"])  # the second is a copy of a photo that is trained on
		self.assertNotIn(t.DOUBTFUL, set(table[t.training_rows(table, ())].source))

	def test_a_left_out_hospital_and_its_copies_are_not_trained_on(self):
		table = self.table()
		table["part"] = t.split(table)
		pair = ("Cataract dataset", "PCO-nAMD")
		rows = table[t.training_rows(table, pair)]
		self.assertFalse(set(rows.group) & set(table.group[table.source.isin(pair)]))
		self.assertEqual(set(rows.source), {"known", "FIVES", "CSDI", "HYGD", "FD3611", "JSIEC", "Chaksu"})
		self.assertEqual(set(rows.part), {"train", "outside"})

	def test_the_final_model_never_sees_the_tests(self):
		table = self.table()
		table["part"] = t.split(table)
		rows = table[t.training_rows(table, ())]
		self.assertEqual(set(rows.source), {"known", *sum(t.NEW_HOSPITALS, ())})
		self.assertFalse(set(rows.group) & set(table.group[table.part.isin(["test", "validation", "final"])]))


class Training(unittest.TestCase):
	def test_camera_effects_keep_the_circle_and_differ_per_photo(self):
		x = t.camera_effects(t.torch.full((6, 3, 64, 64), 0.5), 48, t.torch.Generator().manual_seed(0))
		self.assertEqual(tuple(x.shape), (6, 3, 48, 48))
		self.assertTrue(0 <= x.min() and x.max() <= 1)
		self.assertGreater(x[:, :, 24, 24].mean(1).std(), 0.02)
		self.assertGreater(x[:, :, 24, 24].min(), 0.05)

	def test_less_sharp_photos_lose_detail_and_full_size_ones_stay(self):
		x = t.torch.rand(3, 3, 64, 64)
		out = t.less_sharp(x, [64, 48, 32])
		self.assertTrue(t.torch.equal(out[0], x[0]))
		self.assertGreater(out[1].std(), out[2].std())  # less fine detail the smaller it was
		self.assertLess(out[1].std(), x[1].std())
		self.assertLess(abs(out[2].mean() - x[2].mean()), 0.02)

	def test_small_copies_are_counted_per_hospital(self):
		table = pd.DataFrame({"source": ["A", "A", "B", "B"], "y": [4, 2, 3, 3], "part": ["test", "test", "test", "train"]}, index=[5, 6, 7, 8])
		sharp, small = (pd.DataFrame(scores(g, [0.9] * 3), columns=t.CLASSES, index=i) for g, i in (([4, 2, 3], [5, 6, 7]), ([3, 2, 4], [7, 6, 5])))
		self.assertEqual(t.sharp_and_small(table, sharp, small)["all"], {"photos": 3, "correct_full_size": 3, "correct_as_small_copy": 3})
		small.loc[5] = small.loc[7].to_numpy()
		self.assertEqual(t.sharp_and_small(table, sharp, small)["A"], {"photos": 2, "correct_full_size": 2, "correct_as_small_copy": 1})

	def test_photos_and_everyday_pictures_share_one_numbering(self):
		both = t.TwoStores(np.full((3, 2, 2, 3), 1, np.uint8), np.full((2, 2, 2, 3), 9, np.uint8))
		self.assertEqual(both[np.array([4, 0, 3, 2])][:, 0, 0, 0].tolist(), [9, 1, 9, 1])

	def test_models_together_give_the_average_of_their_shares(self):
		a, b = t.Classifier("efficientnet_b0").eval(), t.Classifier(t.DINO).eval()
		x = t.torch.rand(2, 3, t.SIZE, t.SIZE)
		with t.torch.inference_mode():
			scores, maps = t.Together([a, b]).eval()(x)
			wanted = (a(x).softmax(1) + b(x).softmax(1)) / 2
		np.testing.assert_allclose(scores.softmax(1).numpy(), wanted.numpy(), atol=1e-4)
		self.assertEqual(maps.shape[:2], (2, len(t.CLASSES)))


class Figures(unittest.TestCase):
	def test_a_hospital_with_one_class_has_no_table(self):  # this stopped the first version's report
		self.assertEqual(t.per_class(np.array([4, 4]), scores([4, 2], [0.9, 0.9]), np.array([1, 2]), [4]), {})

	def test_corners_are_black_and_the_middle_is_kept(self):
		picture = np.asarray(t.prepare(t.Image.new("RGB", (400, 300), (200, 90, 30)), 64))
		self.assertEqual(picture[[0, 0, -1, -1], [0, -1, 0, -1]].sum(), 0)
		self.assertEqual(picture[32, 32].tolist(), [200, 90, 30])

	def test_text_printed_by_the_camera_is_not_part_of_the_eye(self):
		photo = t.Image.new("RGB", (900, 1200))
		draw = t.ImageDraw.Draw(photo)
		draw.ellipse((100, 300, 799, 999), fill=(190, 90, 40))
		plain = t.crop_borders(photo)
		draw.text((5, 5), "ID: 123  Date: 2018-05-31\nOD", fill="white")
		self.assertEqual(t.crop_borders(photo).size, plain.size)
		draw.rectangle((5, 5, 5 + plain.width // 4, 9), fill="white")  # a long line of text, over the 15%, as in most Chaksu photos
		self.assertLess(abs(t.crop_borders(photo).height - plain.height), 3)
		self.assertGreater(plain.width, 680)

	def test_blurred_photos_are_not_taken_for_copies(self):
		rng = np.random.default_rng(3)
		glow, own = rng.normal(size=2304), rng.normal(size=(600, 2304))  # every photo has the same glow; the last 100 have little else
		own[-100:] *= 0.1
		prints = 2 * glow + own
		prints /= np.linalg.norm(prints, axis=1, keepdims=True)
		prints[1] = prints[0]
		blurred = np.triu_indices(100, 1)
		self.assertGreater((prints[-100:] @ prints[-100:].T)[blurred].min(), 0.9)
		cleaned = t.remove_shared(prints)
		self.assertLess((cleaned[-100:] @ cleaned[-100:].T)[blurred].max(), t.SAME_PHOTO)
		self.assertGreater(cleaned[0] @ cleaned[1], 0.99)

	def test_a_photo_saved_again_is_recognised_and_another_is_not(self):
		def drawn(seed: int) -> t.Image.Image:
			rng = np.random.default_rng(seed)
			image = t.Image.new("RGB", (600, 600))
			draw = t.ImageDraw.Draw(image)
			draw.ellipse((0, 0, 599, 599), fill=(190, 90, 40))
			for _ in range(25):  # vessels
				draw.line([tuple(p) for p in rng.integers(100, 500, (3, 2)).tolist()], fill=(110, 30, 20), width=9)
			return image

		data = io.BytesIO()
		drawn(1).resize((200, 200)).save(data, "JPEG", quality=60)
		first, again, other = (t.fingerprint(t.shrink(image, 320)) for image in (drawn(1), t.Image.open(data), drawn(2)))
		self.assertGreaterEqual(first @ again, t.SAME_PHOTO)
		self.assertLess(first @ other, t.SAME_PHOTO)


if __name__ == "__main__":
	unittest.main()

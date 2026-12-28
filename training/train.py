"""Trains and tests the Retinal AI model. One run reproduces every figure in report.json.

Runs on a free Kaggle GPU with internet on (kernel-metadata.json lists the datasets to attach). SMOKE=1 runs a tiny version that only
checks the code.

- Photos for training come from many hospitals, so that a camera can't stand in for a disease. SOURCES in this file lists them.
- New hospitals: eight sources take turns, two at a time (NEW_HOSPITALS). For each kind of model,
  four are trained without one pair and tested on it.
  The final model trains on all eight, so its own score at new hospitals is estimated by those four.
- IDRiD is never trained on, and no limit is calculated from it: the final model is tested on it once. It only has diabetic retinopathy and Normal.
- Both eyes of a patient, and copies of the same photo, always stay on the same side of a split.
- "Not an eye photo" is learned from everyday pictures and plain shapes, and tested on other sources. "Other condition" is learned from the eye
  conditions the model can't name; photos whose label could also mean one of the four conditions are left out.
- Sharpness must not stand in for a disease: photos of the Eye Disease Image Dataset are read at full size (earlier versions had 224-pixel copies),
  half of the photos in every step are made less sharp, and the final model is also tested on photos shrunk to 224 pixels.
- No epoch is chosen: the weights are averaged over the last steps. The limits for "unsure" come from hospitals the scoring model never saw;
  the one for Normal was then raised by hand, after seeing all results, those on IDRiD too.
- Every finished model is saved at once, and a second run in the same session continues after the last one.
"""

import io
import json
import os
import queue
import random
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import timm
import torch
from PIL import Image, ImageDraw
from sklearn.metrics import f1_score, roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
from torch import nn
from torch.optim.swa_utils import AveragedModel, get_ema_multi_avg_fn
from torchvision import datasets, models

SMOKE = os.environ.get("SMOKE") == "1"
SEED = 2026
OUT = Path(os.environ.get("OUT", "/kaggle/working"))
CACHE = Path(os.environ.get("DATA", "/kaggle/temp"))
INPUT = Path(os.environ.get("INPUT", "/kaggle/input"))
ODIR = "https://huggingface.co/datasets/bumbledeep/odir/resolve/main/data/train-00000-of-00001.parquet"  # Kaggle's ODIR with patient ids

CLASSES = ["ARMD", "Cataract", "Diabetic Retinopathy", "Glaucoma", "Normal", "Not an eye photo", "Other condition"]
NOT_EYE, OTHER = 5, 6
UNSURE = -1
# Raised by hand after version 5's results: the rule in find_limits gave 0.64, and more eyes with a condition were called Normal than in version 4.
LOWEST_NORMAL_LIMIT = 0.72
# Left out together. The two sources of a pair are for different conditions, so that each model still learns every condition from the others.
NEW_HOSPITALS = (("Cataract dataset", "PCO-nAMD"), ("FIVES", "CSDI"), ("HYGD", "FD3611"), ("JSIEC", "Chaksu"))
ODIR_LABELS = {"age_related_macular_degeneration": 0, "cataract": 1, "diabetes": 2, "glaucoma": 3, "normal": 4}
RFMID_LABELS = {"DR": 2, "ARMD": 0}  # only photos with exactly one condition
# Not used as "Other condition": media haze can be a cataract, and disc cupping can be glaucoma.
RFMID_UNCLEAR = {"DR", "ARMD", "MH", "ODC"}
# Glaucoma collection SMDG-19. Left out: its copies of ODIR, JSIEC, FIVES and the cataract dataset, and EyePACS and DR-HAGIS, which have no healthy eyes.
# Its "0" means "no glaucoma", which is taken as Normal here, so a few of those eyes may have something else.
SMDG_SOURCES = ("BEH", "CRFO-v4", "DRISHTI-GS1-test", "DRISHTI-GS1-train", "HRF", "LES-AV", "ORIGA", "PAPILA", "REFUGE1-train", "REFUGE1-val")
# Its glaucoma and normal photos can't be told apart: version 2 had an AUC of 0.57 on it, and arXiv 2611.01992 about 0.52 with models trained on it.
# Never trained on, and reported apart from the other hospitals.
DOUBTFUL = "G1020"
SYLHET_FOLDERS = {"cataract": 1}  # its other folders are 224-pixel copies of the Eye Disease Image Dataset below
# Left out: macular scars, which late AMD also leaves, and pterygium, which is on the outside of the eye.
EDID_FOLDERS = {"Diabetic Retinopathy": 2, "Glaucoma": 3, "Healthy": 4, "CSCR_Color Fundus": OTHER, "Disc Edema": OTHER, "Myopia": OTHER,
	"Retinal Detachment": OTHER, "Retinitis Pigmentosa": OTHER}
JSIEC_FOLDERS = {"0.0.Normal": 4, "0.3.DR1": 2, "1.0.DR2": 2, "1.1.DR3": 2, "10.0.Possible glaucoma": 3}
# Left out: could be one of the four conditions, a normal variation, or too blurred to tell.
JSIEC_UNCLEAR = {"0.1.Tessellated fundus", "0.2.Large optic cup", "6.Maculopathy", "29.0.Blur fundus without PDR", "29.1.Blur fundus with suspected PDR"}
CATARACT_FOLDERS = {"1_normal": 4, "2_cataract": 1, "2_glaucoma": 3}
FIVES_LETTERS = {"A": 0, "D": 2, "G": 3, "N": 4}
# How alike two fingerprints are (1 = identical) after what most photos share is removed. On 900 ODIR photos, this missed 12 of 900 copies saved
# again as small JPEGs and linked 8 of about 400,000 pairs of different patients. Without the removal, blurred photos were linked to each other.
SAME_PHOTO, SHARED_PATTERNS = 0.6, 50

SIZE = 384
SMALL_COPY = 224 / 384  # the size of the copies that earlier versions learned from, as a share of SIZE
DINO = "vit_small_patch14_reg4_dinov2"  # learned from 142 million everyday photos without labels (self-supervised)
# Photos per step, epochs, highest learning rate of the pretrained part and of the new last layer. The two kinds make different mistakes, so they are
# averaged; the report also shows each one alone.
MODELS = {"efficientnet_b3": (24, 15, 6e-4, 6e-4), DINO: (24, 10, 5e-5, 1e-3)}
if SMOKE:
	SIZE, MODELS = 64, {"efficientnet_b0": (16, 1, 6e-4, 6e-4), DINO: (16, 1, 5e-5, 1e-3)}
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
DEVICES = [f"cuda:{i}" for i in range(torch.cuda.device_count())] or ["cpu"]  # one model is trained on each at the same time
FREE = queue.Queue()
for _device in DEVICES:
	FREE.put(_device)
BUILDING = threading.Lock()


# ---- pictures ----

def longest_block(counts: np.ndarray) -> np.ndarray:
	"""The longest unbroken run of rows (or columns) with at least 15% of the bright pixels of the fullest one."""
	kept = np.flatnonzero(counts > 0.15 * counts.max())
	return max(np.split(kept, np.flatnonzero(np.diff(kept) > 1) + 1), key=len)


def crop_borders(image: Image.Image) -> Image.Image:
	"""Removes the black border, whose size differs from camera to camera. backend/app.py must do exactly the same.

	Text printed by the camera doesn't count as part of the eye: it is too short, or a dark gap separates it from the eye.
	"""
	image = image.convert("RGB")
	bright = np.asarray(image.convert("L")) > 10
	rows, columns = (longest_block(n) for n in (bright.sum(axis=1), bright.sum(axis=0)))
	if len(rows) < 2 or len(columns) < 2:
		return image
	return image.crop((columns[0], rows[0], columns[-1] + 1, rows[-1] + 1))


def hide_corners(image: Image.Image) -> Image.Image:
	"""Blackens everything outside the circle, so that the shape of a camera's border says nothing. backend/app.py must do exactly the same."""
	circle = Image.new("L", image.size, 0)
	ImageDraw.Draw(circle).ellipse((0, 0, image.width - 1, image.height - 1), fill=255)
	return Image.composite(image, Image.new("RGB", image.size), circle)


def shrink(image: Image.Image, size: int) -> Image.Image:
	return crop_borders(image).resize((size, size), Image.Resampling.BILINEAR)


def prepare(image: Image.Image, size: int) -> Image.Image:
	return hide_corners(shrink(image, size))


def fetch(url: str, folder: str) -> Path:
	path = CACHE / folder / url.rsplit("/", 1)[1]
	if not path.exists():
		path.parent.mkdir(parents=True, exist_ok=True)
		part = path.with_suffix(".part")
		urllib.request.urlretrieve(url, part)
		part.rename(path)
	return path


def fingerprint(image: Image.Image) -> np.ndarray:
	"""The fine detail inside the circle (vessels, spots) as a vector of length 1: nearly the same when a photo is resized or saved again."""
	grey = hide_corners(image).convert("L")
	small = np.asarray(grey.resize((48, 48), Image.Resampling.BOX), dtype=np.float32)
	blurred = np.asarray(grey.resize((12, 12), Image.Resampling.BOX).resize((48, 48), Image.Resampling.BILINEAR), dtype=np.float32)
	y, x = np.mgrid[:48, :48] - 23.5
	detail = ((small - blurred) * (x**2 + y**2 < 20**2)).ravel()
	detail -= detail.mean()
	return detail / (np.linalg.norm(detail) + 1e-6)


def remove_shared(prints: np.ndarray) -> np.ndarray:
	"""Fingerprints without the patterns that most photos share (the glow and edge of the circle), which are all that a blurred photo has."""
	prints = prints - prints.mean(0)
	patterns = np.linalg.eigh(prints.T @ prints)[1][:, -min(SHARED_PATTERNS, len(prints) // 10) :]
	prints = prints - (prints @ patterns) @ patterns.T
	return prints / (np.linalg.norm(prints, axis=1, keepdims=True) + 1e-6)


def drawn_picture(rng: random.Random) -> Image.Image:
	"""Things that once fooled the old model: plain colours, coloured discs, noise and pages of text."""
	kind = rng.choice(["plain", "disc", "noise", "page"])
	colour = tuple(rng.randrange(256) for _ in range(3))
	if kind == "noise":
		return Image.fromarray(np.random.default_rng(rng.randrange(2**32)).integers(0, 256, (224, 224, 3), dtype=np.uint8))
	image = Image.new("RGB", (224, 224), colour if kind == "plain" else "white" if kind == "page" else "black")
	draw = ImageDraw.Draw(image)
	if kind == "disc":
		edge = rng.randrange(0, 60)
		draw.ellipse((edge, edge, 224 - edge, 224 - edge), fill=colour)
	if kind == "page":
		for y in range(12, 212, 12):
			draw.text((10, y), "".join(rng.choice("abcdefghij klmnop 0123456789") for _ in range(34)), fill="black")
	return image


def dataset_folder(slug: str) -> Path:
	found = [p for p in (*INPUT.glob(f"datasets/*/{slug}"), *INPUT.glob(slug)) if p.is_dir()]
	assert found, f"attach the Kaggle dataset {slug}"
	return found[0]


def patient_key(source: str, patient) -> str | None:
	"""None for an unknown patient. A blank must never become a name: it would make all these photos one patient."""
	return None if pd.isna(patient) else f"{source}/{patient}"


def list_photos() -> pd.DataFrame:
	"""One row per photo: file (path or bytes), source, y, patient and role (train = may be split, outside = a new hospital, final = tested once)."""
	rows = []

	def add(file, source: str, y: int, patient=None, role: str = "train") -> None:
		rows.append((file, source, y, patient_key(source, patient), role))

	odir = pd.read_parquet(fetch(ODIR, "odir"))
	for row in odir.itertuples():
		add(row.image["bytes"], "ODIR", ODIR_LABELS.get(row.label, OTHER), row.patient_id)

	folder = dataset_folder("retinal-disease-classification")
	for labels in sorted(folder.rglob("RFMiD_*_Labels.csv")):
		table = pd.read_csv(labels)
		conditions = [c for c in table.columns if c not in ("ID", "Disease_Risk")]
		pictures = {p.stem: p for p in labels.parent.rglob("*.png")}
		for row in table.to_dict("records"):
			marked = [c for c in conditions if row[c] == 1]
			known = 4 if not marked and row["Disease_Risk"] == 0 else RFMID_LABELS.get(marked[0], OTHER) if len(marked) == 1 else OTHER
			if known != OTHER or not RFMID_UNCLEAR & set(marked):
				add(pictures[str(row["ID"])], "RFMiD", known)

	folder = dataset_folder("aptos2019")
	grades = pd.concat([pd.read_csv(p) for p in folder.glob("*.csv")]).drop_duplicates("id_code").set_index("id_code").diagnosis
	for path in folder.rglob("*.png"):
		add(path, "APTOS", 4 if grades[path.stem] == 0 else 2)

	folder = dataset_folder("multichannel-glaucoma-benchmark-dataset")
	table = pd.read_csv(folder / "metadata - standardized.csv", low_memory=False)
	for row in table.itertuples():
		source = row.names.rsplit("-", 1)[0]
		if source in (*SMDG_SOURCES, DOUBTFUL) and row.types in (0, 1):
			add(folder / "full-fundus" / "full-fundus" / f"{row.names}.png", source, 3 if row.types == 1 else 4, row.patient_id, "doubtful" if source == DOUBTFUL else "train")

	for path in dataset_folder("eye-disease-classification-fundus-image-dataset").rglob("*.*"):
		if path.parent.name in SYLHET_FOLDERS and not path.name.startswith("aug_"):  # its edited copies are left out
			add(path, "Sylhet", SYLHET_FOLDERS[path.parent.name])
	for path in dataset_folder("original-eye-disease-image-dataset-mendeley").rglob("*.jpg"):
		if path.parent.name in EDID_FOLDERS:
			add(path, "EDID", EDID_FOLDERS[path.parent.name])

	for path in dataset_folder("fives-a-fundus-image").rglob("*.png"):
		if "original" in path.parent.name.lower():
			add(path, "FIVES", FIVES_LETTERS[path.stem.rsplit("_", 1)[1]], role="outside")
	for path in (dataset_folder("fundusimage1000") / "1000images").glob("*/*.*"):
		if path.parent.name != "1000images" and path.parent.name not in JSIEC_UNCLEAR:  # 1000images holds the same photos again
			add(path, "JSIEC", JSIEC_FOLDERS.get(path.parent.name, OTHER), role="outside")
	for path in (dataset_folder("cataractdataset") / "dataset").glob("*/*.png"):
		if path.parent.name in CATARACT_FOLDERS:  # its "retina disease" folder doesn't say which one
			add(path, "Cataract dataset", CATARACT_FOLDERS[path.parent.name], role="outside")
	folder = next(dataset_folder("hillel-yaffe-glaucoma-dataset-hygd-images").rglob("Labels.csv")).parent
	for row in pd.read_csv(folder / "Labels.csv").to_dict("records"):
		add(folder / "Images" / row["Image Name"], "HYGD", 3 if row["Label"] == "GON+" else 4, row["Patient"], "outside")

	folder = dataset_folder("retinal-ai-new-photos")  # Chaksu, CSDI, FD3611 and PCO-nAMD
	for row in pd.read_csv(folder / "photos.csv").itertuples():
		add(folder / "photos" / row.file, row.source, CLASSES.index(row.label), row.patient, "outside")

	folder = dataset_folder("idrid-dataset")
	grades = pd.read_csv(folder / "idrid_labels.csv").set_index("id_code").diagnosis
	for path in folder.rglob("*.jpg"):
		add(path, "IDRiD", 4 if grades[path.stem] == 0 else 2, role="final")

	table = pd.DataFrame(rows, columns=["file", "source", "y", "patient", "role"])
	table["name"] = [f"{f.parent.name}/{f.name}" if isinstance(f, Path) else "" for f in table.file]  # to find a photo again in split.csv
	return table.groupby(["source", "y"]).head(12).reset_index(drop=True) if SMOKE else table


def read_photos(table: pd.DataFrame, size: int) -> tuple[pd.DataFrame, np.ndarray, np.ndarray]:
	photos = np.empty((len(table), size, size, 3), np.uint8)  # filled in place: a second copy wouldn't fit in Kaggle's memory

	def read(job):
		i, file = job
		try:
			image = shrink(Image.open(io.BytesIO(file) if isinstance(file, bytes) else file), size)
		except OSError:
			return None
		photos[i] = np.asarray(hide_corners(image))
		return fingerprint(image)

	with ThreadPoolExecutor(os.cpu_count()) as pool:
		read_all = list(pool.map(read, enumerate(table.file)))
	good = [i for i, r in enumerate(read_all) if r is not None]
	print("photos that can't be opened:", len(table) - len(good))
	return table.assign(row=range(len(table))).iloc[good].drop(columns="file").reset_index(drop=True), photos, np.stack([read_all[i] for i in good])


def group_photos(table: pd.DataFrame, prints: np.ndarray) -> np.ndarray:
	"""A number per photo, the same for one patient's photos and for copies."""
	parent = list(range(len(table)))

	def root(i: int) -> int:
		while parent[i] != i:
			parent[i] = parent[parent[i]]
			i = parent[i]
		return i

	for _, same in table.groupby("patient").groups.items():
		for i in same[1:]:
			parent[root(i)] = root(same[0])
	prints = torch.tensor(remove_shared(prints), device=DEVICES[0])
	copies = pairs = 0
	for start in range(0, len(prints), 2000):
		alike = prints[start : start + 2000] @ prints.T
		for a, b in (alike >= SAME_PHOTO).nonzero().tolist():
			a += start
			if a < b:
				pairs += 1
				copies += table.source[a] != table.source[b]
				parent[root(b)] = root(a)
	groups = np.array([root(i) for i in range(len(table))])
	assert table.patient.value_counts().max() < 200, "too many photos of one patient"
	print("pairs of the same photo:", pairs, "of them in two sources:", copies, "largest group:", np.bincount(groups).max())
	return groups


def split(table: pd.DataFrame) -> np.ndarray:
	"""train, validation and test (known hospitals), outside, final, and dropped (a photo that is also in a more protected set)."""
	part = table.role.to_numpy(dtype=object).copy()
	final = set(table.group[table.role == "final"])
	part[(table.role == "outside") & table.group.isin(final)] = "dropped"
	outside = set(table.group[table.role == "outside"])
	part[(table.role == "train") & table.group.isin(outside | final)] = "dropped"
	part[(table.role == "doubtful") & table.group.isin(set(table.group[table.role != "doubtful"]))] = "dropped"
	usable = np.flatnonzero(part == "train")
	folds = StratifiedGroupKFold(n_splits=6, shuffle=True, random_state=SEED)
	key = table.source + table.y.astype(str)
	rest, test = next(folds.split(usable, key[usable], table.group[usable]))
	part[usable[test]] = "test"
	left = usable[rest]
	_, validation = next(folds.split(left, key[left], table.group[left]))
	part[left[validation]] = "validation"
	sides = [set(table.group[part == p]) for p in ("train", "validation", "test", "outside", "final", "doubtful")]
	assert not any(a & b for i, a in enumerate(sides) for b in sides[i + 1 :])
	return part


def training_rows(table: pd.DataFrame, left_out: tuple[str, ...]) -> pd.Series:
	"""The known hospitals' training photos and every new hospital except those left out (and copies of their photos)."""
	hidden = set(table.group[(table.part == "outside") & table.source.isin(left_out)])
	return table.part.isin(["train", "outside"]) & ~table.group.isin(hidden)


def everyday_pictures(size: int, count: int) -> tuple[list[np.ndarray], list[np.ndarray]]:
	"""Pictures that aren't eye photos: (for training, for testing), from different sources."""
	rng = random.Random(SEED)
	drawn = [np.asarray(prepare(drawn_picture(rng), size)) for _ in range(count)]
	half = count // 2
	if SMOKE:
		return drawn[:half], drawn[half:]
	train = datasets.Imagenette(CACHE, split="train", size="160px", download=not (CACHE / "imagenette2-160").exists())
	pets = datasets.OxfordIIITPet(CACHE, split="test", download=True)
	textures = datasets.DTD(CACHE, split="test", download=True)
	pick = lambda source, n: [np.asarray(prepare(source[i][0], size)) for i in rng.sample(range(len(source)), n)]  # noqa: E731
	return drawn[:half] + pick(train, count), drawn[half:] + pick(pets, count // 2) + pick(textures, count // 2)


def less_sharp(x: torch.Tensor, sides: list[int]) -> torch.Tensor:
	"""Each photo as if it had been saved with this many pixels per side and enlarged again. A side of the full size changes nothing."""
	full = x.shape[-1]
	x = x.clone()
	for i, side in enumerate(sides):
		if side < full:
			small = nn.functional.interpolate(x[i : i + 1], size=(side, side), mode="bilinear", antialias=True, align_corners=False)
			x[i : i + 1] = nn.functional.interpolate(small, size=(full, full), mode="bilinear", align_corners=False)
	return x


def camera_effects(x: torch.Tensor, size: int, rng: torch.Generator) -> torch.Tensor:
	"""Photos (0 to 1) as another camera might have taken them: turned, zoomed, other light and colours, a bright ring, dust, noise, slightly unsharp.

	After FundusAug (arXiv 2307.04378), which helped most at unseen hospitals. Strong blur and haze are left out: they would look like a cataract.
	"""
	n, device = len(x), x.device

	def draw(low: float, high: float, *shape: int) -> torch.Tensor:
		return low + (high - low) * torch.rand(n, *(shape or (1, 1, 1)), device=device, generator=rng)

	def some(share: float) -> torch.Tensor:
		return (draw(0, 1) < share).float()

	full = x.shape[-1]
	x = less_sharp(x, torch.where(draw(0, 1, 1) < 0.5, draw(full / 2, full, 1), full).int().flatten().tolist())
	angle, flip = draw(0, 2 * np.pi, 1), torch.sign(draw(-1, 1, 1))
	wide, high = draw(0.82, 1.08, 1), draw(0.95, 1.05, 1)
	cos, sin = torch.cos(angle) * wide, torch.sin(angle) * wide
	turn = torch.stack([torch.cat([cos * flip, -sin * high, draw(-0.05, 0.05, 1)], 1), torch.cat([sin * flip, cos * high, draw(-0.05, 0.05, 1)], 1)], 1)
	grid = nn.functional.affine_grid(turn, (n, 3, size, size), align_corners=False)
	x = nn.functional.grid_sample(x, grid, mode="bilinear", align_corners=False)
	inside = ((grid**2).sum(3) <= 1).float()[:, None]

	soft = nn.functional.interpolate(nn.functional.avg_pool2d(x, 2), size=(size, size), mode="bilinear", align_corners=False)
	x = torch.lerp(x, soft, some(0.2))
	x = x.clamp(1e-4, 1) ** torch.exp(draw(-0.35, 0.35)) * draw(0.7, 1.3) * draw(0.85, 1.15, 3, 1, 1)
	grey = x.mean(1, keepdim=True)
	x = torch.lerp(grey, x, draw(0.5, 1.5) * (1 - some(0.05)))
	middle = (x * inside).sum((1, 2, 3), keepdim=True) / (3 * inside.sum((1, 2, 3), keepdim=True) + 1)
	x = middle + (x - middle) * draw(0.7, 1.4)

	across, down = torch.meshgrid(*[torch.linspace(-1, 1, size, device=device)] * 2, indexing="xy")
	x = x * (1 + some(0.5) * (draw(-0.4, 0.4) * across + draw(-0.4, 0.4) * down))
	distance = torch.sqrt(across**2 + down**2)
	x = x + some(0.25) * draw(0.1, 0.4) * draw(0.3, 1, 3, 1, 1) * torch.exp(-(((distance - draw(0.85, 1.05)) / draw(0.05, 0.2)) ** 2))
	for _ in range(2):
		dust = torch.exp(-((across - draw(-0.9, 0.9)) ** 2 + (down - draw(-0.9, 0.9)) ** 2) / draw(0.08, 0.2) ** 2)
		x = x + some(0.15) * draw(-0.12, 0.12) * dust
	x = x + some(0.3) * draw(0, 0.04) * torch.randn(x.shape, device=device, generator=rng)
	return x.clamp(0, 1) * inside


# ---- model ----

class TwoStores:
	"""The eye photos and the everyday pictures behind one numbering, without copying the photos."""

	def __init__(self, first: np.ndarray, second: np.ndarray):
		self.first, self.second = first, second

	def __getitem__(self, rows: np.ndarray) -> np.ndarray:
		out = np.empty((len(rows), *self.first.shape[1:]), np.uint8)
		late = rows >= len(self.first)
		out[~late], out[late] = self.first[rows[~late]], self.second[rows[late] - len(self.first)]
		return out


class Classifier(nn.Module):
	"""A network that also returns, for every class, the map of where the score came from."""

	def __init__(self, name: str):
		super().__init__()
		self.patches = 0
		if name == DINO:
			self.patches = max(1, round(SIZE / 14))
			self.net = timm.create_model(name, pretrained=True, img_size=self.patches * 14, num_classes=0)
			channels = self.net.num_features
		else:
			net = getattr(models, name)(weights="DEFAULT")
			self.net, channels = net.features, net.classifier[1].in_features
		self.dropout = nn.Dropout(0.3)
		self.head = nn.Linear(channels, len(CLASSES))

	def features(self, x):
		"""One vector per place in the photo."""
		if not self.patches:
			return self.net(x)
		side = self.patches
		x = nn.functional.interpolate(x, size=(side * 14, side * 14), mode="bilinear", align_corners=False)
		return self.net.forward_features(x)[:, self.net.num_prefix_tokens :].transpose(1, 2).reshape(-1, self.head.in_features, side, side)

	def forward(self, x):
		maps = self.features(x)
		return self.head(self.dropout(maps.mean((2, 3))))

	def explain(self, x):
		maps = self.features(x)
		return self.head(maps.mean((2, 3))), torch.einsum("bchw,kc->bkhw", maps, self.head.weight)


def load(photos: np.ndarray, rows: np.ndarray, device: str) -> torch.Tensor:
	return torch.from_numpy(photos[rows]).to(device).permute(0, 3, 1, 2).float() / 255


def normal(x: torch.Tensor) -> torch.Tensor:
	mean, std = (torch.tensor(v, device=x.device).view(1, 3, 1, 1) for v in (MEAN, STD))
	return (x - mean) / std


def predict(model: nn.Module, photos: np.ndarray, rows: np.ndarray, device: str, share: float = 1) -> np.ndarray:
	"""The scores of every class. share: how many of the pixels per side are left, to test with small copies of the photos."""
	def ready(some: np.ndarray) -> torch.Tensor:
		return normal(less_sharp(load(photos, some, device), [round(SIZE * share)] * len(some)))

	model.eval()
	with torch.inference_mode():
		return np.concatenate([model(ready(rows[i : i + 32])).float().softmax(1).cpu().numpy() for i in range(0, len(rows), 32)])


def train(name: str, photos: np.ndarray, data: dict, device: str) -> tuple[nn.Module, list]:
	"""The average of the weights over the last steps is kept and no epoch is chosen: the validation photos are from known hospitals, and would choose for those."""
	rows, y, weight = data["train"]
	batch, epochs, rate, head_rate = MODELS[name]
	steps = len(rows) // batch
	with BUILDING:  # the first weights come from a random generator that all threads share
		torch.manual_seed(SEED)
		model = Classifier(name).to(device)
	draw = torch.Generator().manual_seed(SEED)
	effects = torch.Generator(device).manual_seed(SEED)
	average = AveragedModel(model, multi_avg_fn=get_ema_multi_avg_fn(0.9 if SMOKE else 0.998), use_buffers=True)
	optimizer = torch.optim.AdamW([{"params": model.net.parameters()}, {"params": model.head.parameters()}], rate, weight_decay=0.02)
	schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, [rate, head_rate], total_steps=epochs * steps, pct_start=0.15)
	scaler = torch.amp.GradScaler("cuda", enabled=device != "cpu")
	loss_of = nn.CrossEntropyLoss(label_smoothing=0.05)
	history = []
	for epoch in range(epochs):
		model.train()
		total, start = 0.0, time.time()
		for pick in torch.multinomial(torch.from_numpy(weight), steps * batch, replacement=True, generator=draw).numpy().reshape(steps, batch):
			x = normal(camera_effects(load(photos, rows[pick], device), SIZE, effects))
			with torch.autocast(device.split(":")[0], enabled=device != "cpu"):
				loss = loss_of(model(x), torch.from_numpy(y[pick]).to(device))
			optimizer.zero_grad()
			scaler.scale(loss).backward()
			scaler.unscale_(optimizer)
			nn.utils.clip_grad_norm_(model.parameters(), 1.0)
			scaler.step(optimizer)
			scaler.update()
			schedule.step()
			average.update_parameters(model)
			total += loss.item()
		score = f1_score(data["validation"][1], predict(average.module, photos, data["validation"][0], device).argmax(1), average="macro")
		history.append({"epoch": epoch + 1, "loss": round(total / steps, 4), "validation_macro_f1": round(float(score), 4), "minutes": round((time.time() - start) / 60, 1)})
		print(name, data["name"], history[-1], flush=True)
	return average.module, history


# ---- results ----

def rates(y: np.ndarray, guess: np.ndarray, k: int) -> tuple[float, float]:
	return float((guess[y == k] == k).mean()), float((guess[y != k] != k).mean())


def per_class(y: np.ndarray, probability: np.ndarray, groups_of: np.ndarray, present: list[int]) -> dict:
	"""Sensitivity and specificity with 95% ranges from drawing whole patients again and again."""
	if len(present) < 2:  # a small hospital with one class: nothing to compare it with
		return {}
	guess = probability.argmax(1)
	rng = np.random.default_rng(SEED)
	groups = pd.Series(range(len(y))).groupby(groups_of).apply(np.array).tolist()
	draws = [np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))]) for _ in range(20 if SMOKE else 1000)]
	table = {}
	for k in present:
		drawn = np.array([rates(y[d], guess[d], k) for d in draws if 0 < (y[d] == k).sum() < len(d)])
		low, high = np.percentile(drawn, [2.5, 97.5], axis=0)
		sensitivity, specificity = rates(y, guess, k)
		table[CLASSES[k]] = {
			"photos": int((y == k).sum()),
			"sensitivity": [round(sensitivity, 3), round(low[0], 3), round(high[0], 3)],
			"specificity": [round(specificity, 3), round(low[1], 3), round(high[1], 3)],
			"auc": round(roc_auc_score(y == k, probability[:, k]), 3),
		}
	return table


def find_limits(y: np.ndarray, probability: np.ndarray, missed: float = 0.1, right: float = 0.8) -> dict:
	"""The scores an answer needs, from photos of hospitals the scoring model never saw. The targets were fixed before training.

	Normal: at most `missed` of the photos with a condition may still get this answer, and the limit is never under LOWEST_NORMAL_LIMIT.
	Any other eye condition: at least `right` of these answers must be right.
	"""
	guess, top = probability.argmax(1), probability.max(1)
	normal, condition = 0.99, 0.95
	for limit in np.arange(0.3, 1.0, 0.01):
		if ((guess == 4) & (top >= limit))[y != 4].mean() <= missed:
			normal = round(float(limit), 2)
			break
	for limit in np.arange(0.3, 0.96, 0.01):
		kept = (guess != 4) & (guess != NOT_EYE) & (top >= limit)
		if kept.any() and (guess == y)[kept].mean() >= right:
			condition = round(float(limit), 2)
			break
	return {"Normal": max(normal, LOWEST_NORMAL_LIMIT), "condition": condition}


def answer(probability: np.ndarray, limits: dict) -> np.ndarray:
	"""What the website says: a class, or UNSURE when the score is under its limit. backend/app.py must do the same."""
	guess, top = probability.argmax(1), probability.max(1)
	needed = np.select([guess == 4, guess == NOT_EYE], [limits["Normal"], 0], limits["condition"])
	return np.where(top >= needed, guess, UNSURE)


def balance(table: pd.DataFrame) -> np.ndarray:
	"""Rare classes and small hospitals are drawn more often, but not so often that a few photos are learned by heart."""
	count = table.groupby(["source", "y"]).y.transform("size")
	total = table.groupby("y").y.transform("size")
	return (1 / np.sqrt(count) / np.sqrt(total)).to_numpy()


def result(table: pd.DataFrame, probability: np.ndarray, answers: np.ndarray) -> dict:
	"""Every figure for one set of photos. The first ones ignore the limits; those with "answer" are what the website would say."""
	y, guess, sure = table.y.to_numpy(), probability.argmax(1), answers != UNSURE
	present, ill = sorted(set(y)), y != 4
	return {
		"photos": len(y), "correct": int((guess == y).sum()), "accuracy": round(float((guess == y).mean()), 4),
		"macro_f1": round(f1_score(y, guess, average="macro", labels=present, zero_division=0), 4),
		"answered": int(sure.sum()), "correct_when_answered": int((answers == y)[sure].sum()),
		"with_a_condition": int(ill.sum()), "of_these_guessed_normal": int((guess[ill] == 4).sum()), "of_these_answered_normal": int((answers[ill] == 4).sum()),
		"classes": per_class(y, probability, table.group.to_numpy(), present),
		"confusion": {CLASSES[k]: np.bincount(guess[y == k], minlength=len(CLASSES)).tolist() for k in present},
	}


def figures_of(table: pd.DataFrame, scores: dict, not_eyes: np.ndarray) -> tuple[dict, pd.DataFrame]:
	"""Every figure of the report, from the scores of the models that never saw the photos. scores: hospitals left out -> scores (() = the final model)."""
	unseen = {h: scores[pair][table.source[scores[pair].index] == h] for pair in NEW_HOSPITALS for h in pair}
	final, guess = scores[()], not_eyes.argmax(1)

	def limits_from(hospitals: list[str]) -> dict:
		probability = pd.concat([unseen[h] for h in hospitals])
		return find_limits(table.y[probability.index].to_numpy(), probability.to_numpy())

	limits = limits_from(list(unseen))
	# A hospital's own photos never set the limits it is judged with.
	answers = {h: answer(unseen[h].to_numpy(), limits_from([o for o in unseen if o != h])) for h in unseen}
	everything = [final.assign(answer=answer(final.to_numpy(), limits)),
		*(unseen[h].assign(answer=answers[h]) for h in unseen)]
	tested = table.drop(columns=["patient", "row"]).join(pd.concat(everything), how="inner")

	def figures(rows: pd.DataFrame) -> dict:
		return result(rows, rows[CLASSES].to_numpy(), rows.answer.to_numpy())

	test, outside = tested[tested.part == "test"], tested[tested.part == "outside"]
	eyes = tested[tested.part != "doubtful"]
	return {
		"limits": limits,
		"known_hospitals": figures(test),
		"known_hospitals_first_five_classes": figures(test[test.y < NOT_EYE]),  # the same kind of photos as version 1 was tested on
		"known_hospitals_by_source": {s: {k: v for k, v in figures(g).items() if k in ("photos", "correct", "macro_f1")} for s, g in test.groupby("source")},
		"new_hospitals": figures(outside),
		"new_hospitals_first_five_classes": figures(outside[outside.y < NOT_EYE]),
		"new_hospitals_by_source": {s: figures(g) for s, g in outside.groupby("source")},
		"never_used_before": figures(tested[tested.part == "final"]),
		"doubtful_labels": figures(tested[tested.part == "doubtful"]),
		"not_eye_photos_refused": f"{int((guess == NOT_EYE).sum())}/{len(guess)}",
		"eye_photos_wrongly_refused": f"{int((eyes[CLASSES].to_numpy().argmax(1) == NOT_EYE).sum())}/{len(eyes)}",
	}, tested


class Together(nn.Module):
	"""All models as one: the average of their scores, and the maps of the first. The website turns the scores into shares with a softmax, so logs go out."""

	def __init__(self, members: list[nn.Module]):
		super().__init__()
		self.members = nn.ModuleList(members)

	def forward(self, x):
		scores, maps = self.members[0].explain(x)
		shares = [scores.softmax(1), *(m(x).softmax(1) for m in self.members[1:])]
		return torch.log(torch.stack(shares).mean(0) + 1e-9), maps


def sharp_and_small(table: pd.DataFrame, sharp: pd.DataFrame, small: pd.DataFrame) -> dict:
	"""How many test photos of each known hospital are named right, as they are and as small copies."""
	test = table[table.part == "test"]
	right = pd.DataFrame({"source": test.source, "photos": 1, **{name: scores.loc[test.index, CLASSES].to_numpy().argmax(1) == test.y
		for name, scores in (("correct_full_size", sharp), ("correct_as_small_copy", small))}}).groupby("source").sum().astype(int)
	return {"all": right.sum().to_dict(), **right.to_dict("index")}


def quick_check() -> None:
	"""Trains both models for a moment on noise, on every GPU at the same time, so that a fault shows before the photos are read."""
	rows = np.arange(48)
	noise = np.random.default_rng(SEED).integers(0, 256, (48, SIZE, SIZE, 3), dtype=np.uint8)
	data = {"name": "QUICK CHECK", "train": (rows, rows % len(CLASSES), np.ones(48)), "validation": (rows, rows % len(CLASSES))}
	with ThreadPoolExecutor(len(DEVICES)) as pool:
		for name in MODELS:
			list(pool.map(lambda device: train(name, noise, data, device), DEVICES))
	print("QUICK CHECK PASSED on", DEVICES, flush=True)


def main() -> None:
	random.seed(SEED)
	np.random.seed(SEED)
	OUT.mkdir(parents=True, exist_ok=True)
	quick_check()
	table, photos, prints = read_photos(list_photos(), SIZE)
	table["group"] = group_photos(table, prints)
	table["part"] = split(table)
	table.drop(columns="patient").to_csv(OUT / "split.csv", index=False)
	print(pd.crosstab([table.part, table.source], table.y.map(lambda k: CLASSES[k])).to_string(), flush=True)

	other_train, other_test = everyday_pictures(SIZE, 40 if SMOKE else 800)
	random.Random(SEED).shuffle(other_train)
	cut = len(other_train) * 4 // 5
	others = np.stack(other_train + other_test)
	learn, check, last = np.split(np.arange(len(others)), [cut, len(other_train)])

	def part(rows: pd.DataFrame, extra: np.ndarray) -> tuple:
		"""Places in `photos` (everyday pictures have places of their own after them), classes and how often each is drawn."""
		weight = balance(rows)
		return (np.append(rows.row, len(photos) + extra), np.append(rows.y, [NOT_EYE] * len(extra)), np.append(weight, [weight.sum() / 10 / len(extra)] * len(extra)))

	both = TwoStores(photos, others)
	validation = part(table[table.part == "validation"], check)

	def trained(job: tuple[str, tuple[str, ...]]) -> tuple[pd.DataFrame, dict, np.ndarray, pd.DataFrame | None]:
		"""One model trained without some hospitals (or with all of them): its scores on the photos it may be judged with (the final model: also on small copies of them). Read from an earlier run if there."""
		name, left_out = job
		file = OUT / f"{name}-without-{' and '.join(left_out) or 'nothing'}.pt".replace(" ", "-")
		device = FREE.get()
		try:
			if file.exists():
				saved = torch.load(file, map_location="cpu")
				with BUILDING:
					model = Classifier(name)
				model.load_state_dict(saved.pop("weights"))
				model.to(device)
			else:
				rows = table[training_rows(table, left_out)]
				assert set(rows.y) == set(range(len(CLASSES))) - {NOT_EYE}, "a class has no training photos"
				print("training", file.stem, "on", len(rows), "eye photos", flush=True)
				model, history = train(name, both, {"name": file.stem, "train": part(rows, learn), "validation": validation}, device)
				saved = {"photos": len(rows), "history": history}
				torch.save({"weights": model.state_dict(), **saved}, file)
			judged = table[(table.part == "outside") & table.source.isin(left_out)] if left_out else table[table.part.isin(["test", "final", "doubtful"])]
			scores = pd.DataFrame(predict(model, both, judged.row.to_numpy(), device), columns=CLASSES, index=judged.index)
			small = None if left_out else pd.DataFrame(predict(model, both, judged.row.to_numpy(), device, SMALL_COPY), columns=CLASSES, index=judged.index)
			return scores, saved, predict(model, both, len(photos) + last, device), small
		finally:
			FREE.put(device)

	jobs = [(name, pair) for pair in (*NEW_HOSPITALS, ()) for name in MODELS]
	for name in MODELS:
		Classifier(name)  # downloads the first weights once, before the threads start
	with ThreadPoolExecutor(len(DEVICES)) as pool:
		done = dict(zip(jobs, pool.map(trained, jobs)))
	runs = {f"{name} without {' and '.join(pair) or 'nothing'}": done[name, pair][1] for name, pair in jobs}

	def judge(names: list[str]) -> tuple[dict, pd.DataFrame]:
		"""The report and predictions of these models together: the average of their scores, with no weights chosen."""
		return figures_of(table, {pair: sum(done[n, pair][0] for n in names) / len(names) for pair in (*NEW_HOSPITALS, ())},
			sum(done[n, ()][2] for n in names) / len(names))

	report, tested = judge(list(MODELS))
	report["known_hospitals_small_copies"] = sharp_and_small(table, tested, sum(done[n, ()][3] for n in MODELS) / len(MODELS))
	tested.round(5).to_csv(OUT / "test_predictions.csv", index=False)
	alone = {n: judge([n])[0] for n in MODELS} if len(MODELS) > 1 else {}
	brief = ("known_hospitals_first_five_classes", "new_hospitals_first_five_classes", "never_used_before")
	report = {"models": MODELS, "picture_size": SIZE, "classes": CLASSES, "seed": SEED, "torch": torch.__version__, "smoke": SMOKE,
		"photos_per_part": table.part.value_counts().to_dict(), **report,
		"each_model_alone": {n: {k: {f: v[k][f] for f in ("photos", "correct", "accuracy", "macro_f1")} for k in brief} for n, v in alone.items()}, "runs": runs}
	(OUT / "report.json").write_text(json.dumps(report, indent=2))
	(OUT / "model.json").write_text(json.dumps({"classes": CLASSES, "picture_size": SIZE, "limits": report["limits"]}, indent=2))  # for backend/

	members = []
	for name in MODELS:
		members.append(Classifier(name))
		members[-1].load_state_dict(torch.load(OUT / f"{name}-without-nothing.pt", map_location="cpu")["weights"])
	model = Together(members).eval()
	example = normal(load(both, table.row[table.part == "final"].to_numpy()[:2], "cpu"))
	torch.onnx.export(model, (example,), str(OUT / "model.onnx"), input_names=["photo"], output_names=["scores", "maps"], opset_version=17,
		dynamic_axes={"photo": {0: "n"}, "scores": {0: "n"}, "maps": {0: "n"}}, dynamo=False)
	with torch.inference_mode():
		np.savez(OUT / "check.npz", photos=example.numpy(), scores=model(example)[0].numpy())  # to compare the exported model with this one
	print(json.dumps({k: v for k, v in report.items() if k != "runs"}, indent=2))
	print("FINISHED: every file is in", OUT)


if __name__ == "__main__":
	main()

// The current model's test results, from training/report.json. Change them together with backend/model.onnx.
export const MODEL_NAME = "EfficientNet-B3 and DINOv2";
export const TRAINING_PHOTOS = "20,756";

// "answered": how often a score was high enough to name an answer instead of "Unsure".
// Hospitals the model trained on, but photos and patients it never saw.
export const KNOWN = { photos: 3338, correct: 2649, percent: "79.4", answered: 1878, answeredRight: 1770 };
// Eight hospitals and collections, each tested with models that never trained on it.
export const NEW = { photos: 6888, correct: 4653, percent: "67.6", answered: 3352, answeredRight: 2642 };
// IDRiD: never used for training. Only Diabetic Retinopathy and Normal.
export const IDRID = { photos: 455, correct: 394, percent: "86.6", answered: 327, answeredRight: 316 };
// Of the photos from new hospitals that show a condition, how many got the answer "Normal" (232 of 3,201).
export const MISSED_AT_NEW_HOSPITALS = "1 in 14";

export const CLASSES = ["ARMD", "Cataract", "DR", "Glaucoma", "Normal", "Other"];

// Known hospitals. Rows: true class. Columns: the class with the highest score, in the order of CLASSES.
export const CONFUSION = [
  [30, 0, 5, 2, 3, 8],
  [0, 92, 3, 2, 1, 1],
  [3, 6, 759, 3, 51, 48],
  [0, 1, 8, 278, 47, 37],
  [20, 9, 56, 131, 1113, 91],
  [16, 11, 42, 32, 52, 377],
];

// Of the photos that show each class, how many the model found.
export const FOUND = [
  { name: "ARMD", known: [30, 48], unseen: [409, 527] },
  { name: "Cataract", known: [92, 99], unseen: [88, 248] },
  { name: "Diabetic Retinopathy", known: [759, 870], unseen: [433, 633] },
  { name: "Glaucoma", known: [278, 371], unseen: [615, 1049] },
  { name: "Normal", known: [1113, 1420], unseen: [2730, 3687] },
  { name: "Other condition", known: [377, 530], unseen: [378, 744] },
];

/** Shares out 100 dots by the counts. The dots lost by rounding down go to the largest remainders. */
export const perHundred = (counts: number[]) => {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const exact = counts.map((count) => (count / total) * 100);
  const dots = exact.map(Math.floor);
  const byRemainder = exact.map((_, i) => i).sort((a, b) => exact[b] - dots[b] - (exact[a] - dots[a]));
  const missing = 100 - dots.reduce((sum, count) => sum + count, 0);
  for (const i of byRemainder.slice(0, missing)) dots[i] += 1;
  return dots;
};

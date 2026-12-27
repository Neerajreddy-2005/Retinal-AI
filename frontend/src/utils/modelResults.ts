// The current model's test results, from training/report.json. Change them together with backend/model.onnx.
export const MODEL_NAME = "EfficientNet-B3 and DINOv2";
export const TRAINING_PHOTOS = "20,088";

// "answered": how often a score was high enough to name an answer instead of "Unsure".
// Hospitals the model trained on, but photos and patients it never saw.
export const KNOWN = { photos: 3156, correct: 2575, percent: "81.6", answered: 1862, answeredRight: 1781 };
// Eight hospitals and collections, each tested with models that never trained on it.
export const NEW = { photos: 6898, correct: 4349, percent: "63.0", answered: 3135, answeredRight: 2390 };
// IDRiD: never used for training or for any choice. Only Diabetic Retinopathy and Normal.
export const IDRID = { photos: 455, correct: 393, percent: "86.4", answered: 316, answeredRight: 310 };
// Of the photos from new hospitals that show a condition, how many got the answer "Normal" (324 of 3,204).
export const MISSED_AT_NEW_HOSPITALS = "1 in 10";

export const CLASSES = ["ARMD", "Cataract", "DR", "Glaucoma", "Normal", "Other"];

// Known hospitals. Rows: true class. Columns: the class with the highest score, in the order of CLASSES.
export const CONFUSION = [
  [29, 0, 0, 0, 2, 13],
  [0, 102, 1, 1, 2, 1],
  [1, 2, 779, 6, 49, 34],
  [2, 0, 9, 307, 45, 4],
  [22, 12, 55, 142, 1102, 77],
  [14, 5, 33, 9, 40, 256],
];

// Of the photos that show each class, how many the model found.
export const FOUND = [
  { name: "ARMD", known: [29, 44], unseen: [415, 527] },
  { name: "Cataract", known: [102, 107], unseen: [82, 248] },
  { name: "Diabetic Retinopathy", known: [779, 871], unseen: [461, 635] },
  { name: "Glaucoma", known: [307, 367], unseen: [604, 1050] },
  { name: "Normal", known: [1102, 1410], unseen: [2520, 3694] },
  { name: "Other condition", known: [256, 357], unseen: [267, 744] },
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

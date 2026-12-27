import answers from "../data/sampleAnswers.json";
import type { Prediction } from "./screening";

export interface Sample {
  id: string;
  label: string; // what RFMiD's doctors wrote down for this photo
  outcome: string;
  comparison: string;
  photo: string;
  thumbnail: string;
  result: Prediction;
}

const TEXTS: Record<keyof typeof answers, Pick<Sample, "label" | "outcome" | "comparison">> = {
  "diabetic-retinopathy": { label: "Diabetic retinopathy", outcome: "Right", comparison: "The model is right: doctors labelled this photo diabetic retinopathy." },
  normal: { label: "Normal", outcome: "Right", comparison: "The model is right: doctors labelled this photo normal." },
  armd: { label: "ARMD", outcome: "Right", comparison: "The model is right: doctors labelled this photo ARMD." },
  retinitis: { label: "Retinitis", outcome: "Right", comparison: "The model is right: doctors labelled this photo retinitis, which isn't one of its four conditions." },
  unsure: { label: "Diabetic retinopathy", outcome: "Unsure", comparison: "Doctors labelled this dark photo diabetic retinopathy. The model leans that way, but not strongly enough." },
  drusen: { label: "Drusen", outcome: "Missed", comparison: "The model is wrong: doctors labelled this photo drusen, small deposits under the retina." },
};

// RFMiD test photos: the model never trained on them. The answers come from backend/save_samples.py.
export const SAMPLES: Sample[] = Object.entries(TEXTS).map(([id, texts]) => ({
  id,
  ...texts,
  photo: `/samples/${id}.jpg`,
  thumbnail: `/samples/${id}-small.jpg`,
  result: answers[id as keyof typeof answers],
}));

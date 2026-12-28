import answers from "../data/sampleAnswers.json";
import type { Prediction } from "./screening";

export interface Sample {
  id: string;
  label: string; // what the experts wrote down for this photo
  outcome: string; // follows the label: "Normal eye: the AI got it right"
  comparison: string;
  photo: string;
  spot: [number, number]; // the bright optic disc, from -1 to 1 across the photo and up it
  result: Prediction;
}

const TEXTS: Record<keyof typeof answers, Pick<Sample, "label" | "outcome" | "comparison" | "spot">> = {
  armd: { label: "ARMD", outcome: "the AI got it right", comparison: "The model is right: doctors labelled this photo ARMD. The centre of the retina, which should be even, is damaged.", spot: [-0.57, 0.15] },
  "diabetic-retinopathy": { label: "Diabetic retinopathy", outcome: "the AI got it right", comparison: "The model is right: an expert labelled this photo diabetic retinopathy. The yellow spots are fat that leaked from damaged vessels, and the small dark red ones are bleeds.", spot: [-0.7, 0.28] },
  cataract: { label: "Cataract", outcome: "the AI got it right", comparison: "The model is right: experts graded this eye as a mild cataract. The clouded lens makes the whole photo look hazy.", spot: [-0.42, 0.02] },
  glaucoma: { label: "Glaucoma", outcome: "the AI got it right", comparison: "The model is right: an expert labelled this photo glaucoma. The pale centre of the bright optic disc has grown large.", spot: [-0.41, 0.29] },
  normal: { label: "Normal eye", outcome: "the AI got it right", comparison: "The model is right: doctors labelled this photo normal.", spot: [-0.73, 0.05] },
  unsure: { label: "Glaucoma", outcome: "the AI was unsure", comparison: "An expert labelled this photo glaucoma. The model can't decide between glaucoma and normal. That happens often with glaucoma.", spot: [-0.1, 0.08] },
};

// Browsers keep these pictures for a week: a new number shows changed ones at once.
const VERSION = "?v=5";
const withVersion = (result: Prediction): Prediction => ({ ...result, heatmap: result.heatmap && result.heatmap + VERSION });

// The model never trained on these photos; the README says where they come from. The answers come from backend/save_samples.py.
export const SAMPLES: Sample[] = Object.entries(TEXTS).map(([id, texts]) => ({
  id,
  ...texts,
  photo: `/samples/${id}.webp${VERSION}`,
  result: withVersion(answers[id as keyof typeof answers]),
}));

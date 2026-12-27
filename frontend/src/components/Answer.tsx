import { MISSED_AT_NEW_HOSPITALS } from "@/utils/modelResults";
import { limitFor, NOT_AN_EYE, OTHER, percent, topScore, UNSURE, type Prediction } from "@/utils/screening";

const MEANING: Record<string, string> = {
  ARMD: "Age-related macular degeneration affects the centre of the retina, and so central vision.",
  Cataract: "A cataract is a clouding of the lens of the eye.",
  "Diabetic Retinopathy": "Diabetic retinopathy is damage to the retina's blood vessels linked to diabetes.",
  Glaucoma: "Glaucoma damages the optic nerve and often has no early symptoms.",
  Normal: `None of its four conditions seen. This is not an all-clear: at new hospitals, about ${MISSED_AT_NEW_HOSPITALS} photos that show a condition got this answer.`,
  [OTHER]: "The photo looks unlike a healthy eye, but the model can't say which condition it might be.",
  [NOT_AN_EYE]: "This doesn't look like a photo of the back of the eye. Choose one taken with a fundus camera.",
};

// General advice only: this is not a medical product.
const nextStep = (prediction: string) => {
  if (prediction === NOT_AN_EYE) return null;
  if (prediction === "Normal") return "Keep having regular eye examinations, and see a specialist about any symptoms.";
  if (prediction === UNSURE) return "Try a sharper, well-lit photo. Only an eye specialist can say what it shows.";
  return "Ask an eye specialist for a proper examination. Only they can confirm it or rule it out.";
};

const HEADINGS: Record<string, string> = {
  [NOT_AN_EYE]: "Not a retinal photo",
  [OTHER]: "Another condition",
};

const Answer = ({ result, comparison }: { result: Prediction; comparison?: string }) => {
  const [label, score] = topScore(result);
  const advice = nextStep(result.prediction);

  return (
    <>
      <h2 className="text-title font-semibold">{HEADINGS[result.prediction] ?? result.prediction}</h2>
      {comparison && <p className="mt-2 font-medium">{comparison}</p>}
      <p className="mt-2">
        {result.prediction === UNSURE
          ? `The highest score is ${percent(score)}, for ${label}. It needs ${limitFor(label) * 100}% to give that answer.`
          : MEANING[result.prediction]}
      </p>
      {advice && <p className="mt-2">{advice}</p>}
    </>
  );
};

export default Answer;

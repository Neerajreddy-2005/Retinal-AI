import Bar from "@/components/Bar";
import { limitFor, NOT_AN_EYE, percent, type Prediction } from "@/utils/screening";

/** Every score, highest first, each with a mark at the score that answer needs. */
const Scores = ({ result }: { result: Prediction }) => (
  <div>
    <h3 className="font-semibold">All scores</h3>
    <ul className="mt-3 space-y-2 text-[0.9375rem]">
      {Object.entries(result.confidence)
        .sort((a, b) => b[1] - a[1])
        .map(([label, score], index) => (
          <li key={label} className={`grid grid-cols-[9.5rem_1fr_3.25rem] items-center gap-3 ${index === 0 ? "font-semibold" : ""}`}>
            <span>{label}</span>
            <Bar value={score * 100} limit={label === NOT_AN_EYE ? undefined : limitFor(label) * 100} className={index === 0 ? "fill-mint" : "fill-mist"} />
            <span className="text-right tabular-nums">{percent(score)}</span>
          </li>
        ))}
    </ul>
    <p className="mt-4 text-[0.9375rem] text-mist">
      The upright mark is the score an answer needs. A high score can still be wrong.
    </p>
  </div>
);

export default Scores;

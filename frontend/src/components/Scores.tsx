import { limitFor, NOT_AN_EYE, percent, type Prediction } from "@/utils/screening";

/** Every score, highest first, each with a mark at the score that answer needs. */
const Scores = ({ result }: { result: Prediction }) => (
  <div>
    <h3 className="font-medium">All scores</h3>
    <ul className="mt-3 space-y-1.5 text-sm">
      {Object.entries(result.confidence)
        .sort((a, b) => b[1] - a[1])
        .map(([label, score], index) => (
          <li key={label} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-2">
            <span>{label}</span>
            <div className="relative h-2 bg-raised">
              <div className={`h-full ${index === 0 ? "bg-data" : "bg-control"}`} style={{ width: `${score * 100}%` }} />
              {label !== NOT_AN_EYE && (
                <div className="absolute -bottom-0.5 -top-0.5 w-0.5 bg-ink" style={{ left: `${limitFor(label) * 100}%` }} />
              )}
            </div>
            <span className="text-right tabular-nums">{percent(score)}</span>
          </li>
        ))}
    </ul>
    <p className="mt-3 text-sm text-muted">
      The dark mark is the score an answer needs. A high score can still be wrong.
    </p>
  </div>
);

export default Scores;

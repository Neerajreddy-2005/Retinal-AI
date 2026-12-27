import { IDRID, KNOWN, NEW } from "@/utils/modelResults";

const TESTS = [
  { ...NEW, name: "Hospitals it had never seen", note: "Eight hospitals and collections, each tested with a model that never trained on it" },
  { ...KNOWN, name: "Hospitals it trained on", note: "New photos, and new patients where the patient is known" },
  { ...IDRID, name: "IDRiD, never used for any choice", note: "Only diabetic retinopathy and normal photos" },
];

const PARTS = [
  { name: "right", colour: "bg-data" },
  { name: "wrong", colour: "bg-wrong" },
  { name: "unsure", colour: "bg-unsure" },
];

/** What happens to 100 photos in each test: a right answer, a wrong answer or "Unsure". */
const TestResults = () => (
  <div className="panel divide-y divide-line">
    {TESTS.map(({ name, note, photos, answered, answeredRight, percent }) => {
      const counts = [answeredRight, answered - answeredRight, photos - answered];
      return (
        <div key={name} className="grid gap-x-8 gap-y-3 p-5 sm:p-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h3 className="font-medium">{name}</h3>
            <p className="mt-1 text-sm text-muted">{note}. {photos.toLocaleString("en")} photos.</p>
          </div>
          <div>
            <div className="flex h-6 gap-0.5" aria-hidden="true">
              {PARTS.map((part, i) => (
                <div key={part.name} className={part.colour} style={{ width: `${(counts[i] / photos) * 100}%` }} />
              ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {PARTS.map((part, i) => (
                <li key={part.name} className="flex items-center gap-2 tabular-nums">
                  <span className={`h-2.5 w-2.5 ${part.colour}`} aria-hidden="true" />
                  {((counts[i] / photos) * 100).toFixed(1)}% {part.name}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-muted">
              When it answers, it is right {Math.round((answeredRight / answered) * 100)}% of the time. Made to answer every photo, {percent}%.
            </p>
          </div>
        </div>
      );
    })}
  </div>
);

export default TestResults;

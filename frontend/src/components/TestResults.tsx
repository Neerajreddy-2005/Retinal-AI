import { useEffect, useRef, useState } from "react";
import { IDRID, KNOWN, NEW, perHundred } from "@/utils/modelResults";

const TESTS = [
  { ...NEW, name: "Hospitals it had never seen", note: "from eight hospitals and collections, each tested with a model that never trained on it" },
  { ...KNOWN, name: "Hospitals it trained on", note: "that it had never seen, and new patients where the patient is known" },
  { ...IDRID, name: "IDRiD, never used for any choice", note: "of diabetic retinopathy and normal eyes only" },
];

const PARTS = [
  { name: "right", colour: "bg-correct" },
  { name: "wrong", colour: "bg-wrong" },
  { name: "unsure", colour: "bg-unsure" },
];

/** What happens to 100 photos in each test: a right answer, a wrong answer or "Unsure". */
const TestResults = () => {
  const [chosen, setChosen] = useState(0);
  const [isWaiting, setIsWaiting] = useState(false);
  const chart = useRef<HTMLDivElement>(null);
  const { photos, answered, answeredRight, percent, note } = TESTS[chosen];
  const counts = [answeredRight, answered - answeredRight, photos - answered];
  const dots = perHundred(counts).flatMap((count, part) => Array<number>(count).fill(part));

  // The dots grow when they come into sight. Without JavaScript they are simply there.
  useEffect(() => {
    if (chart.current!.getBoundingClientRect().top < window.innerHeight) return;
    setIsWaiting(true);
    const sight = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsWaiting(false);
      sight.disconnect();
    }, { threshold: 0.2 });
    sight.observe(chart.current!);
    return () => sight.disconnect();
  }, []);

  return (
    <div className="grid gap-10 lg:grid-cols-[4fr_7fr] lg:gap-24">
      <div>
        <div role="group" aria-label="Test" className="border-b border-line">
          {TESTS.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={i === chosen}
              onClick={() => setChosen(i)}
              className={`flex min-h-[4rem] w-full items-center gap-3 border-t border-line py-3 text-left text-xl tracking-[-0.015em] transition-colors duration-300 ${
                i === chosen ? "font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full bg-correct transition-transform duration-500 ease-out ${i === chosen ? "" : "scale-0"}`} />
              {name}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="mt-6 text-muted">
          {photos.toLocaleString("en")} photos {note}. When it answers, it is right {Math.round((answeredRight / answered) * 100)}% of the time. Made to answer every photo, {percent}%.
        </p>
      </div>
      <div ref={chart}>
        <div className="dots grid grid-cols-10 gap-[clamp(0.35rem,0.8vw,0.7rem)] sm:grid-cols-[repeat(20,1fr)]" data-waiting={isWaiting} aria-hidden="true">
          {dots.map((part, i) => <i key={i} className={`aspect-square rounded-full ${PARTS[part].colour}`} />)}
        </div>
        <ul className="mt-8 grid grid-cols-3 gap-4 tabular-nums">
          {PARTS.map((part, i) => (
            <li key={part.name}>
              <span className="block text-[clamp(1.9rem,4.4vw,4rem)] font-light leading-tight tracking-[-0.045em]">{((counts[i] / photos) * 100).toFixed(1)}%</span>
              <span className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${part.colour}`} aria-hidden="true" />
                {part.name}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[0.9375rem] text-muted">Each dot is one photo in 100.</p>
      </div>
    </div>
  );
};

export default TestResults;

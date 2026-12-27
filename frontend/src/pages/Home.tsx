import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import Answer from "@/components/Answer";
import Scores from "@/components/Scores";
import TestResults from "@/components/TestResults";
import { SAMPLES, type Sample } from "@/utils/samples";
import { fileProblem, NOT_AN_EYE, requestPrediction, UNSURE, type Prediction } from "@/utils/screening";

const SLOW_AFTER = 30_000; // longer than an answer takes when the server is awake

interface Shown {
  photo: string;
  sample?: Sample;
  file?: File;
  result?: Prediction;
  problem?: string;
}

const showSample = (sample: Sample): Shown => ({ photo: sample.photo, sample, result: sample.result });

const Home = () => {
  const [shown, setShown] = useState<Shown>(() => showSample(SAMPLES[0]));
  const [refused, setRefused] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [hasPreview, setHasPreview] = useState(true);
  const request = useRef<AbortController | null>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const isWaiting = !shown.result && !shown.problem;

  const show = (next: Shown) => {
    request.current?.abort(); // an older photo's late answer must not replace this one
    setRefused(null);
    setHasPreview(true);
    setShown(next);
  };

  const check = useCallback(async (file: File, photo: string) => {
    show({ photo, file });
    const mine = new AbortController();
    request.current = mine;
    let answer: Pick<Shown, "result" | "problem">;
    try {
      answer = { result: await requestPrediction(file, mine.signal) };
    } catch (error) {
      answer = { problem: (error as Error).message };
    }
    if (!mine.signal.aborted) setShown({ photo, file, ...answer });
  }, []);

  const choose = useCallback((file: File | undefined) => {
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) {
      setRefused(problem);
      return;
    }
    check(file, URL.createObjectURL(file));
    viewer.current?.scrollIntoView({ block: "nearest" });
  }, [check]);

  // A photo can be dropped anywhere on the page: a near miss would otherwise open the file and leave the site.
  useEffect(() => {
    const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files");
    const over = (event: DragEvent) => {
      if (!holdsFiles(event)) return;
      event.preventDefault();
      setIsDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) setIsDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!holdsFiles(event)) return;
      event.preventDefault();
      setIsDragging(false);
      choose(event.dataTransfer?.files[0]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [choose]);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!shown.photo.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(shown.photo);
  }, [shown.photo]);

  useEffect(() => {
    setIsSlow(false);
    if (!isWaiting) return;
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER);
    return () => clearTimeout(timer);
  }, [isWaiting, shown.photo]);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    choose(event.target.files?.[0]);
    event.target.value = ""; // so that the same file can be chosen again
  };

  const { result, sample, problem, file } = shown;

  return (
    <div className="page">
      <div className="flex flex-col gap-4 py-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[42rem]">
          <h1 className="text-title font-semibold">Check a retinal photo</h1>
          <p className="mt-2">
            It looks for cataract, ARMD, diabetic retinopathy and glaucoma, and says "Unsure" when no score is high
            enough. A student prototype, not for clinical use.
          </p>
        </div>
        <div className="md:text-right">
          <label className="button w-full focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-data md:w-auto">
            Choose your photo
            <input type="file" accept="image/*" onChange={handleFile} className="sr-only" aria-describedby="file-rules" />
          </label>
          <p id="file-rules" className="mt-2 text-sm text-muted">Or drop it anywhere here. JPG or PNG, up to 10 MB. It isn't kept.</p>
        </div>
      </div>

      <p role="alert" className={refused ? "mb-4 font-medium text-wrong" : "sr-only"}>{refused}</p>

      <section aria-labelledby="samples">
        <h2 id="samples" className="text-sm text-muted">Or try a sample: a photo the model never trained on, with its doctors' label</h2>
        <ul className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-3 pt-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
          {SAMPLES.map((item) => (
            <li key={item.id} className="w-[44%] shrink-0 sm:w-auto">
              <button
                type="button"
                aria-pressed={item.id === sample?.id}
                onClick={() => show(showSample(item))}
                className={`flex h-full w-full items-center gap-3 rounded-md border p-2 text-left text-sm transition-colors ${
                  item.id === sample?.id ? "border-ink bg-raised" : "border-line bg-surface hover:border-control"
                }`}
              >
                <img src={item.thumbnail} alt="" width="48" height="48" className="h-12 w-12 shrink-0 rounded-sm bg-viewer object-contain" />
                <span>
                  <span className="block font-medium leading-tight">{item.label}</span>
                  <span className={item.outcome === "Missed" ? "text-wrong" : "text-muted"}>{item.outcome}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div ref={viewer} className="mt-3 grid gap-4 lg:grid-cols-[1.8fr_1fr]">
        <div className="relative grid grid-cols-2 content-center gap-3 rounded-lg bg-viewer p-3 text-white sm:gap-4 sm:p-5">
          <figure>
            <div className="flex aspect-square items-center justify-center">
              {hasPreview ? (
                <img
                  src={shown.photo}
                  alt={sample ? `Retinal photo labelled ${sample.label}` : "Your photo"}
                  onError={() => setHasPreview(false)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <p className="max-w-[80%] text-center text-sm">Your browser can't show this type of picture.</p>
              )}
            </div>
            <figcaption className="mt-3 text-sm">{sample ? "Sample photo" : "Your photo"}</figcaption>
          </figure>
          <figure>
            <div className="flex aspect-square items-center justify-center">
              {result?.heatmap ? (
                <img src={result.heatmap} alt={`The photo, with the parts that raised the score for ${result.prediction} in red`} className="h-full w-full object-contain" />
              ) : (
                <p className="max-w-[80%] text-center text-sm sm:text-base">
                  {isWaiting && "Checking the photo…"}
                  {result?.prediction === UNSURE && "No heatmap: it is drawn only when the model gives an answer."}
                  {result?.prediction === NOT_AN_EYE && "No heatmap: the photo was not accepted."}
                </p>
              )}
            </div>
            <figcaption className="mt-3 text-sm">
              {result?.heatmap ? "Red raised the score. It isn't a map of disease." : "Heatmap"}
            </figcaption>
          </figure>
          {isDragging && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg border-2 border-dashed border-white bg-viewer text-lg font-medium">
              Drop the photo to check it
            </div>
          )}
        </div>

        <section aria-label="Answer" className="panel p-5">
          <div aria-live="polite">
            {isWaiting && (
              <>
                <h2 className="text-title font-semibold">Checking…</h2>
                <p className="mt-2">
                  {isSlow
                    ? "The server sleeps when nobody uses it. Waking it takes about a minute, and the next photo will be quicker."
                    : "This takes up to half a minute: the model runs on a small free server."}
                </p>
              </>
            )}
            {problem && (
              <>
                <h2 className="text-title font-semibold">No answer</h2>
                <p className="mt-2">{problem}</p>
              </>
            )}
            {result && <Answer result={result} comparison={sample?.comparison} />}
          </div>
          {problem && file && (
            <button type="button" className="button mt-4" onClick={() => check(file, URL.createObjectURL(file))}>
              Try again
            </button>
          )}
          {result && result.prediction !== NOT_AN_EYE && (
            <div className="mt-5 border-t border-line pt-4">
              <Scores result={result} />
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="how-often" className="mt-16">
        <h2 id="how-often" className="text-title font-semibold">How often it is right</h2>
        <p className="mb-5 mt-2 max-w-[42rem]">
          Six samples prove little. These are the results on 10,509 test photos.{" "}
          <Link to="/about" className="link">See where it goes wrong</Link>
        </p>
        <TestResults />
      </section>
    </div>
  );
};

export default Home;

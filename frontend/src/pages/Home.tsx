import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import Answer from "@/components/Answer";
import Scores from "@/components/Scores";
import TestResults from "@/components/TestResults";
import type { EyePhoto, Globe } from "@/eye/globe";
import { SAMPLES, type Sample } from "@/utils/samples";
import { fileProblem, NOT_AN_EYE, percent, requestPrediction, topScore, UNSURE, type Prediction } from "@/utils/screening";

const SLOW_AFTER = 30_000; // longer than an answer takes when the server is awake
const NEXT_SAMPLE_AFTER = 7_000;
const NEXT_AFTER_A_CLICK = 5_000;

interface Shown {
  photo: string;
  sample?: Sample;
  isPicked?: boolean; // the visitor chose this sample
  file?: File;
  result?: Prediction;
  problem?: string;
}

const showSample = (sample: Sample): Shown => ({ photo: sample.photo, sample, result: sample.result });
const eyeOf = ({ photo, result, spot }: Sample): EyePhoto => ({ photo, heatmap: result.heatmap, spot });
const after = (sample: Sample) => SAMPLES[(SAMPLES.indexOf(sample) + 1) % SAMPLES.length];

const ChoosePhoto = ({ children, onChange }: { children: string; onChange: (event: ChangeEvent<HTMLInputElement>) => void }) => (
  <label className="button">
    {children}
    <input type="file" accept="image/*" onChange={onChange} className="sr-only" aria-describedby="file-rules" />
  </label>
);

const Home = () => {
  const [shown, setShown] = useState<Shown>(() => showSample(SAMPLES[0]));
  const [refused, setRefused] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [unreadable, setUnreadable] = useState<string | null>(null); // the photo this browser can't show
  const [showsHeatmap, setShowsHeatmap] = useState(true);
  const [globe, setGlobe] = useState<Globe | null>(null);
  const request = useRef<AbortController | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const heroEye = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const heatStep = useRef<HTMLElement>(null);
  const answer = useRef<HTMLElement>(null);
  const answerEye = useRef<HTMLDivElement>(null);
  const { result, sample, problem, file } = shown;
  const isWaiting = !result && !problem;
  const isPlaying = Boolean(globe && sample);

  const show = (next: Shown) => {
    request.current?.abort(); // an older photo's late answer must not replace this one
    setRefused(null);
    setShowsHeatmap(true);
    setShown(next);
  };

  const pickSample = (next: Sample) => show({ ...showSample(next), isPicked: true });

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
    window.scrollTo(0, 0); // the answer takes the place of the first screen
  }, [check]);

  // The globe is loaded after the page can be read. Without it, or with reduced motion, the photos stay plain pictures.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let isGone = false;
    let made: Globe | null = null;
    import("@/eye/globe").then(async ({ createGlobe }) => {
      if (isGone) return;
      const places = {
        film: film.current!,
        hero: heroEye.current!,
        title: title.current!,
        heatStep: heatStep.current!,
        answer: answer.current!,
        answerEye: answerEye.current!,
      };
      made = createGlobe(canvas.current!, places, () => setGlobe(null));
      if (!made) return;
      await made.show(eyeOf(SAMPLES[0]), SAMPLES[1] && eyeOf(SAMPLES[1]));
      if (isGone) return;
      setGlobe(made);
    }).catch(() => made?.destroy());
    return () => {
      isGone = true;
      made?.destroy();
    };
  }, []);

  useEffect(() => {
    if (sample) globe?.show(eyeOf(sample), eyeOf(after(sample))).catch(() => setGlobe(null));
  }, [globe, sample]);

  useEffect(() => globe?.showHeatmap(showsHeatmap), [globe, showsHeatmap]);

  useEffect(() => globe?.setPlaying(isPlaying), [globe, isPlaying]);

  useEffect(() => {
    if (!isPlaying || !sample) return;
    const timer = setInterval(() => {
      // Further down the page, a visitor is reading about the photo that is shown now.
      if (!document.hidden && window.scrollY < window.innerHeight * 0.15) setShown(showSample(after(sample)));
    }, shown.isPicked ? NEXT_AFTER_A_CLICK : NEXT_SAMPLE_AFTER);
    return () => clearInterval(timer);
  }, [isPlaying, sample, shown]); // each click starts the time again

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

  const alt = sample ? `Retinal photo labelled ${sample.label}` : "Your photo";
  const underGlobe = globe && sample ? "opacity-0" : "";

  return (
    <>
      <div ref={film} className="relative bg-night text-foam">
        <div className="absolute inset-0">
          <canvas ref={canvas} aria-hidden="true" className={`film-canvas ${underGlobe ? "" : "opacity-0"}`} />
        </div>

        {/* Hidden rather than removed for a visitor's own photo, because the globe measures these sections. */}
        <div hidden={!sample}>
          <section className="relative flex min-h-[100svh] flex-col overflow-hidden pt-[4.5rem] lg:justify-center">
            <div ref={heroEye} className={`hero-eye transition-opacity duration-700 ${underGlobe}`}>
              {sample && <img src={shown.photo} alt={alt} width="800" height="800" className="h-full w-full rounded-full object-cover" />}
            </div>
            <div className="page relative z-10 flex flex-1 flex-col justify-end lg:justify-center">
              <div className="lg:max-w-[calc(37vw-clamp(1.25rem,3.5vw,3.5rem)-1.5rem)]">
                <h1 ref={title} aria-label="See what the AI sees in an eye" className="text-hero font-light lg:-mr-24">
                  {["See what", "the AI sees", "in an eye"].map((line) => (
                    <span key={line} aria-hidden="true" className="hero-line block"><span>{line}</span></span>
                  ))}
                </h1>
                <p className="mt-4 max-w-[30rem] leading-normal lg:mt-5 lg:text-lg">
                  It looks for cataract, ARMD, diabetic retinopathy and glaucoma, and says "Unsure" when no score is high enough.
                </p>
                <div className="mt-5 lg:mt-7"><ChoosePhoto onChange={handleFile}>Choose your photo</ChoosePhoto></div>
                <p id="file-rules" className="mt-3 text-[0.9375rem] leading-snug text-mist">
                  Or drop it anywhere. JPG or PNG, up to 10 MB. It isn't kept. A student prototype, not for clinical use.
                </p>
              </div>
            </div>
            <div className="page relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 pb-4 pt-4 lg:absolute lg:inset-x-0 lg:bottom-0 lg:pb-8">
              {sample && result && (
                <p key={sample.id} className="fade-in flex-1 leading-snug">
                  <span className="font-semibold">{sample.label}: {sample.outcome}</span>
                  <br />
                  <a href="#answer" className="link text-mist">See the answer, {percent(topScore(result)[1])}</a>
                </p>
              )}
              <ul aria-label="Sample photos" className="flex w-full justify-between rounded-full lg:w-auto lg:bg-night/70 lg:px-2">
                {SAMPLES.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={item.id === sample?.id}
                      aria-label={`${item.label}, ${item.outcome}`}
                      title={item.label}
                      onClick={() => pickSample(item)}
                      className="group grid h-11 w-11 place-items-center"
                    >
                      <span className={`h-3 w-3 rounded-full ring-[1.5px] ring-foam transition duration-300 ease-out ${item.id === sample?.id ? "scale-125 bg-foam" : "group-hover:bg-foam/50"}`} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="step"><div>
            <h2 className="max-w-[12ch] text-display font-light">It starts with one photo</h2>
            <p className="mt-6 max-w-[28rem] text-lg">
              A fundus camera photographs the back of the eye: its vessels, the bright optic disc and the dark macula.
            </p>
          </div></section>

          <section ref={heatStep} className="step"><div>
            <h2 className="max-w-[12ch] text-display font-light">Then, where the model looked</h2>
            <p className="mt-6 max-w-[28rem] text-lg">
              {result?.heatmap
                ? "Red raised the score. It isn't a map of disease, and it can point at the wrong place."
                : "This photo has no heatmap: it is drawn only when the model gives an answer."}
            </p>
          </div></section>
        </div>

        <section
          id="answer"
          ref={answer}
          aria-label="Answer"
          className="page relative z-10 grid items-start gap-x-20 gap-y-8 pb-20 pt-24 lg:min-h-[100svh] lg:grid-cols-[1fr_1.05fr] lg:items-center lg:pb-24 lg:pt-28"
        >
          {!sample && <h1 className="sr-only">The answer for your photo</h1>}
          <div className="mx-auto w-full max-w-[min(34rem,68svh)] lg:max-w-[34rem]">
            <div
              ref={answerEye}
              className={`relative aspect-square overflow-hidden transition-opacity duration-700 ${sample ? "rounded-full" : "rounded-2xl bg-black"} ${underGlobe}`}
            >
              {/* The key gives each photo its own element: a late error of an older one must not hide this one. */}
              {unreadable !== shown.photo ? (
                <img key={shown.photo} src={shown.photo} alt={alt} loading={sample ? "lazy" : "eager"} onError={() => setUnreadable(shown.photo)} className="absolute inset-0 h-full w-full object-contain" />
              ) : (
                <p className="absolute inset-0 grid place-items-center p-8 text-center">Your browser can't show this type of picture.</p>
              )}
              {result?.heatmap && (
                <img
                  src={result.heatmap}
                  alt={`The photo, with the parts that raised the score for ${result.prediction} in red`}
                  loading={sample ? "lazy" : "eager"}
                  data-on={showsHeatmap}
                  className="heat absolute inset-0 h-full w-full bg-black object-contain"
                />
              )}
              {isWaiting && <div className="scan absolute inset-0 border-l-2 border-mint bg-gradient-to-r from-mint/30 to-transparent to-20%" />}
            </div>
            <div className="mt-5 min-h-[2.75rem] text-center text-[0.9375rem] text-mist">
              {result?.heatmap ? (
                <>
                  <div role="group" aria-label="View" className="inline-flex rounded-full bg-foam/10 p-1 text-foam">
                    {[false, true].map((isHeatmap) => (
                      <button
                        key={String(isHeatmap)}
                        type="button"
                        aria-pressed={showsHeatmap === isHeatmap}
                        onClick={() => setShowsHeatmap(isHeatmap)}
                        className={`button-quiet ${showsHeatmap === isHeatmap ? "bg-foam text-night" : "hover:bg-foam/10"}`}
                      >
                        {isHeatmap ? "Heatmap" : "Photo"}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3">Red raised the score. It isn't a map of disease.</p>
                </>
              ) : (
                <>
                  {result?.prediction === UNSURE && "No heatmap: it is drawn only when the model gives an answer."}
                  {result?.prediction === NOT_AN_EYE && "No heatmap: the photo was not accepted."}
                </>
              )}
            </div>
          </div>

          <div>
            <div aria-live={isPlaying && !shown.isPicked ? "off" : "polite"}>
              {isWaiting && (
                <>
                  <h2 className="text-title font-light">Checking…</h2>
                  <p className="mt-3 max-w-[34rem]">
                    {isSlow
                      ? "The server sleeps when nobody uses it. Waking it takes about a minute, and the next photo will be quicker."
                      : "This takes up to half a minute: the model runs on a small free server."}
                  </p>
                </>
              )}
              {problem && (
                <>
                  <h2 className="text-title font-light">No answer</h2>
                  <p className="mt-3">{problem}</p>
                </>
              )}
              {result && <Answer result={result} comparison={sample?.comparison} />}
            </div>
            {result && result.prediction !== NOT_AN_EYE && <div className="mt-8"><Scores result={result} /></div>}
            {!sample && (
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {problem && file ? (
                  <button type="button" className="button" onClick={() => check(file, URL.createObjectURL(file))}>Try again</button>
                ) : (
                  <ChoosePhoto onChange={handleFile}>Choose another photo</ChoosePhoto>
                )}
                <button type="button" className="button-quiet hover:bg-foam/10" onClick={() => pickSample(SAMPLES[0])}>Back to the samples</button>
              </div>
            )}
          </div>
        </section>
      </div>

      <p role="alert" className={refused ? "fixed inset-x-4 bottom-4 z-40 mx-auto max-w-[34rem] rounded-2xl bg-alarm p-4 text-center font-semibold text-night" : "sr-only"}>{refused}</p>
      {isDragging && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-night/90 text-title font-light text-foam">Drop the photo to check it</div>
      )}

      <section aria-labelledby="how-often" className="page py-[clamp(5rem,11vw,10rem)]">
        <h2 id="how-often" className="max-w-[13ch] text-display font-light">At a new hospital, it is often unsure</h2>
        <p className="mb-[clamp(2.5rem,6vw,5rem)] mt-6 max-w-[38rem] text-lg">
          Six samples prove little. These are the results on 10,681 test photos.{" "}
          <Link to="/about" className="link font-semibold">See where it goes wrong</Link>
        </p>
        <TestResults />
      </section>
    </>
  );
};

export default Home;

export const NOT_AN_EYE = "Not an eye photo";
export const UNSURE = "Unsure";
export const OTHER = "Other condition";

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // the server refuses more
const LONGEST_WAIT = 120_000; // a sleeping server needs about a minute to start

export interface Prediction {
  prediction: string;
  confidence: Record<string, number>;
  heatmap: string | null;
}

// The score an answer needs: the same numbers as "limits" in backend/model.json.
export const limitFor = (label: string) => (label === "Normal" ? 0.69 : 0.89);

// Rounded down, so that a score just under its limit never looks as if it had reached it.
export const percent = (score: number) => `${(Math.floor(score * 1000 + 1e-6) / 10).toFixed(1)}%`;

export const topScore = (result: Prediction) =>
  Object.entries(result.confidence).reduce((best, next) => (next[1] > best[1] ? next : best));

/** What is wrong with a chosen file, or null when it can be sent. */
export const fileProblem = (file: { type: string; size: number }) => {
  if (!file.type.startsWith("image/")) return "That file isn't a picture. Choose a JPG or PNG photo.";
  if (file.size > MAX_FILE_BYTES) return "That photo is larger than 10 MB. Choose a smaller one.";
  return null;
};

const PROBLEMS: Record<number, string> = {
  400: "The server couldn't read that file as a picture. Try a JPG or PNG photo.",
  413: "That photo is too large. Save it as a smaller JPG, up to 10 MB and 12 megapixels.",
  429: "That was a lot of photos in one minute. Wait a minute, then try again.",
};

/** Asks the server for an answer. Every error it throws has a message that can be shown to the visitor. */
export const requestPrediction = async (file: File, cancel: AbortSignal): Promise<Prediction> => {
  const form = new FormData();
  form.append("image", file);

  let response: Response;
  try {
    response = await fetch(`${import.meta.env?.VITE_BACKEND_URL}/predict`, {
      method: "POST",
      body: form,
      signal: AbortSignal.any([cancel, AbortSignal.timeout(LONGEST_WAIT)]),
    });
  } catch (error) {
    throw new Error(
      error instanceof DOMException && error.name === "TimeoutError"
        ? "The server took too long to answer. Try again in a minute."
        : "The server couldn't be reached. Check your connection, then try again.",
    );
  }
  if (!response.ok) throw new Error(PROBLEMS[response.status] ?? "The server couldn't check this photo. Try again in a minute.");
  return response.json();
};

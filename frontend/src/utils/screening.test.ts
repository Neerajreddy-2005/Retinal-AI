import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { mock } from "node:test";
import { perHundred } from "./modelResults.ts";
import { fileProblem, limitFor, percent, requestPrediction, topScore } from "./screening.ts";

const photo = new File(["x"], "eye.jpg", { type: "image/jpeg" });
const ask = () => requestPrediction(photo, new AbortController().signal);
const serverAnswers = (answer: () => Promise<Response>) => mock.method(globalThis, "fetch", answer);

test("the limits are the server's own", () => {
  const { limits, classes } = JSON.parse(readFileSync(new URL("../../../backend/model.json", import.meta.url), "utf8"));
  for (const label of classes) assert.equal(limitFor(label), limits[label] ?? limits.condition);
});

test("a score under its limit is never shown as the limit", () => {
  assert.equal(percent(0.88999), "88.9%");
  assert.equal(percent(0.89), "89.0%");
  assert.equal(percent(1), "100.0%");
});

test("the highest score is found", () => {
  assert.deepEqual(topScore({ prediction: "Unsure", confidence: { ARMD: 0.2, Normal: 0.6 }, heatmap: null }), ["Normal", 0.6]);
});

test("files that aren't pictures or are too large are refused before sending", () => {
  assert.equal(fileProblem({ type: "image/png", size: 10 * 1024 * 1024 }), null);
  assert.match(fileProblem({ type: "application/pdf", size: 1 })!, /isn't a picture/);
  assert.match(fileProblem({ type: "image/png", size: 10 * 1024 * 1024 + 1 })!, /10 MB/);
});

test("a good answer comes back unchanged", async () => {
  const answer = { prediction: "Normal", confidence: { Normal: 1 }, heatmap: null };
  serverAnswers(async () => Response.json(answer));
  assert.deepEqual(await ask(), answer);
});

test("each failure has its own message", async () => {
  for (const [status, message] of [[400, /couldn't read/], [413, /12 megapixels/], [429, /Wait a minute/], [500, /couldn't check/], [502, /couldn't check/]] as const) {
    serverAnswers(async () => new Response("secret", { status }));
    await assert.rejects(ask, message);
  }
  serverAnswers(async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(ask, /couldn't be reached/);
  serverAnswers(async () => { throw new DOMException("", "TimeoutError"); });
  await assert.rejects(ask, /too long/);
});

test("the dots of a test add up to 100", () => {
  assert.deepEqual(perHundred([2390, 745, 3763]), [35, 11, 54]);
  assert.deepEqual(perHundred([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(perHundred([5, 0, 0]), [100, 0, 0]);
});

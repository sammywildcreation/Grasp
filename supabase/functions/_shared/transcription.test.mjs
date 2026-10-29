import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  audioFilename, cleanTitle, decideRateLimit, groqPrompt, hasSpeech, parseRetryAfter, readTranscription,
  titleInput, worthTitling, wordCount, MAX_AUDIO_BYTES, SHORT_RETRY_MAX_S, MAX_SHORT_RETRIES, DEFAULT_PAUSE_S,
  PROMPT_MAX_CHARS, TITLE_INPUT_MAX_CHARS, TITLE_MIN_TRANSCRIPT_WORDS,
} from "./transcription.ts";
import { MAX_AUDIO_BYTES as CLIENT_MAX } from "../../../lib/upload.ts";

test("the file's extension is kept, because it is what Groq reads the format from", () => {
  assert.equal(audioFilename("u/s/original.m4a"), "audio.m4a");
  assert.equal(audioFilename("u/s/original.MP3"), "audio.mp3");
  assert.equal(audioFilename("u/s/original.wav"), "audio.wav");
  assert.equal(audioFilename("u/s/original.pdf"), null);
  assert.equal(audioFilename("u/s/original.mp4"), null, "video containers wait for their own slice");
  assert.equal(audioFilename("u/s/original"), null);
});

test("the browser's cap and the function's cap are one number", () => {
  assert.equal(MAX_AUDIO_BYTES, CLIENT_MAX);
  assert.equal(MAX_AUDIO_BYTES, 25 * 1024 * 1024);
});

test("the subject hint becomes a prompt: tidied, clipped, and absent when empty", () => {
  assert.equal(groqPrompt(null), null);
  assert.equal(groqPrompt("   \n "), null);
  assert.equal(groqPrompt("  Theory   of\nChange "), "Theory of Change");
  assert.equal(groqPrompt("a".repeat(PROMPT_MAX_CHARS + 50)).length, PROMPT_MAX_CHARS);
});

test("retry-after is seconds, and anything else is unreadable rather than guessed", () => {
  assert.equal(parseRetryAfter("0"), 0);
  assert.equal(parseRetryAfter("7"), 7);
  assert.equal(parseRetryAfter(" 12.5 "), 12.5);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter(""), null);
  assert.equal(parseRetryAfter("Wed, 21 Oct 2026 07:28:00 GMT"), null);
  assert.equal(parseRetryAfter("-3"), null);
  assert.equal(parseRetryAfter("soon"), null);
});

test("a short limit is waited out; a long one, a repeated one and one that would not fit the worker pause", () => {
  const base = { shortWaits: 0, elapsedMs: 0, budgetMs: 90_000 };
  assert.deepEqual(decideRateLimit({ ...base, retryAfterS: 5 }), { kind: "wait", ms: 5000 });
  assert.deepEqual(decideRateLimit({ ...base, retryAfterS: SHORT_RETRY_MAX_S }), { kind: "wait", ms: SHORT_RETRY_MAX_S * 1000 });
  assert.deepEqual(decideRateLimit({ ...base, retryAfterS: SHORT_RETRY_MAX_S + 1 }), { kind: "pause", seconds: SHORT_RETRY_MAX_S + 1 });
  assert.deepEqual(decideRateLimit({ ...base, retryAfterS: 7200 }), { kind: "pause", seconds: 7200 });
  assert.equal(decideRateLimit({ ...base, retryAfterS: 5, shortWaits: MAX_SHORT_RETRIES - 1 }).kind, "wait");
  assert.equal(decideRateLimit({ ...base, retryAfterS: 5, shortWaits: MAX_SHORT_RETRIES }).kind, "pause");
  assert.equal(decideRateLimit({ ...base, retryAfterS: 20, elapsedMs: 70_000 }).kind, "wait", "exactly fits");
  assert.equal(decideRateLimit({ ...base, retryAfterS: 20, elapsedMs: 70_001 }).kind, "pause", "one ms past the budget");
  assert.deepEqual(decideRateLimit({ ...base, retryAfterS: null }), { kind: "pause", seconds: DEFAULT_PAUSE_S }, "no header is never a short wait");
  assert.deepEqual(decideRateLimit({ ...base, retryAfterS: 0 }), { kind: "wait", ms: 0 });
});

const reply = (over = {}) => ({
  text: " Hello there. And more.",
  language: "en",
  duration: 12.34,
  segments: [
    { id: 7, start: 0, end: 2.5, text: " Hello there.", avg_logprob: -0.3, compression_ratio: 1.1, no_speech_prob: 0.02 },
    { id: 8, start: 2.5, end: 5, text: " And more.", avg_logprob: -0.9 },
  ],
  words: [
    { word: " Hello", start: 0.1, end: 0.4 }, { word: "there.", start: 0.5, end: 0.9 },
    { word: "And", start: 2.6, end: 2.8 }, { word: "more.", start: 2.9, end: 3.2 },
  ],
  ...over,
});

test("a verbose_json reply becomes segments in milliseconds with per-segment confidence and their words", () => {
  const t = readTranscription(reply());
  assert.equal(t.text, "Hello there. And more.");
  assert.equal(t.language, "en");
  assert.equal(t.durationMs, 12340);
  assert.deepEqual(t.segments.map((s) => [s.id, s.text, s.start_ms, s.end_ms]), [[0, "Hello there.", 0, 2500], [1, "And more.", 2500, 5000]]);
  assert.equal(t.segments[0].avg_logprob, -0.3);
  assert.equal(t.segments[0].no_speech_prob, 0.02);
  assert.equal(t.segments[1].no_speech_prob, null, "a field the provider did not send is null, not invented");
  assert.deepEqual(t.segments[0].words, [{ t: "Hello", start_ms: 100, end_ms: 400 }, { t: "there.", start_ms: 500, end_ms: 900 }]);
  assert.deepEqual(t.segments[1].words.map((w) => w.t), ["And", "more."]);
});

test("a word belongs to the last segment that had started, and one before the first belongs to the first", () => {
  const t = readTranscription(reply({ segments: [{ start: 1, end: 2, text: "a" }, { start: 2, end: 3, text: "b" }], words: [{ word: "x", start: 0.2, end: 0.4 }, { word: "y", start: 2, end: 2.2 }] }));
  assert.deepEqual(t.segments[0].words.map((w) => w.t), ["x"]);
  assert.deepEqual(t.segments[1].words.map((w) => w.t), ["y"], "a word starting exactly where a segment starts is in it");
});

test("duration falls back to the last segment's end, and words are optional", () => {
  const t = readTranscription(reply({ duration: undefined, words: undefined }));
  assert.equal(t.durationMs, 5000);
  assert.deepEqual(t.segments[0].words, []);
});

test("a malformed reply is refused, never repaired into a plausible transcript", () => {
  assert.equal(readTranscription(null), null);
  assert.equal(readTranscription("text"), null);
  assert.equal(readTranscription({ text: "hi" }), null, "no segments array");
  assert.equal(readTranscription(reply({ segments: [{ text: "x" }] })), null, "no times");
  assert.equal(readTranscription(reply({ segments: [{ start: 3, end: 1, text: "x" }] })), null, "ends before it starts");
  assert.equal(readTranscription(reply({ segments: [{ start: "0", end: 1, text: "x" }] })), null, "times are numbers");
  assert.equal(readTranscription(reply({ segments: [null] })), null);
  assert.equal(readTranscription(reply({ segments: [{ start: 0, end: 1, text: 5 }] })), null);
});

test("a segment of nothing is left out and silence is not a transcript", () => {
  const t = readTranscription(reply({ text: "", segments: [{ start: 0, end: 4, text: "   " }], words: [] }));
  assert.deepEqual(t.segments, []);
  assert.equal(hasSpeech(t), false);
  assert.equal(hasSpeech(readTranscription(reply())), true);
  assert.equal(hasSpeech({ text: "...", segments: [{ text: "..." }] }), false, "no letters is no speech");
  assert.equal(hasSpeech({ text: "Hello", segments: [] }), false);
});

test("the text falls back to the joined segments when the reply has none", () => {
  assert.equal(readTranscription(reply({ text: undefined })).text, "Hello there. And more.");
});

test("a title: cleaned, never trimmed to fit, never empty, never a placeholder, always with letters", () => {
  assert.equal(cleanTitle("Measuring social impact"), "Measuring social impact");
  assert.equal(cleanTitle('  "Measuring social impact."  '), "Measuring social impact");
  assert.equal(cleanTitle("Title: Measuring social impact"), "Measuring social impact");
  assert.equal(cleanTitle("**Measuring social impact**"), "Measuring social impact");
  assert.equal(cleanTitle("Measuring social impact\nbecause the talk is about it"), "Measuring social impact", "the first line only");
  assert.equal(cleanTitle("one two three four five six"), "one two three four five six", "six is allowed");
  assert.equal(cleanTitle("one two three four five six seven"), null, "seven is refused, not cut to six");
  for (const bad of [null, undefined, "", "   ", "NONE", "none.", "Untitled", "Untitled recording 3", "{}", "...", "123"]) {
    assert.equal(cleanTitle(bad), null, JSON.stringify(bad));
  }
  assert.equal(cleanTitle("x".repeat(81)), null);
  assert.equal(wordCount(" a  b\nc "), 3);
});

test("a title is only asked for when there is something to be about, from the opening of the transcript", () => {
  assert.equal(worthTitling("word ".repeat(TITLE_MIN_TRANSCRIPT_WORDS - 1)), false);
  assert.equal(worthTitling("word ".repeat(TITLE_MIN_TRANSCRIPT_WORDS)), true);
  const long = ("alpha beta gamma ".repeat(1000)).trim();
  const input = titleInput(long);
  assert.ok(input.length <= TITLE_INPUT_MAX_CHARS);
  assert.ok(long.startsWith(input));
  assert.ok(/(alpha|beta|gamma)$/.test(input), "cut at a word boundary");
  assert.equal(titleInput("  short   text "), "short text");
});

test("the model is whisper-large-v3-turbo and the endpoint is Groq's transcription endpoint", () => {
  const src = fs.readFileSync(new URL("./transcription.ts", import.meta.url), "utf8");
  assert.match(src, /GROQ_MODEL = "whisper-large-v3-turbo"/);
  assert.match(src, /https:\/\/api\.groq\.com\/openai\/v1\/audio\/transcriptions/);
});

import { readChapters, worthChaptering, chaptersInput } from "./transcription.ts";

const SEGS = [
  { start_ms: 0, end_ms: 6000, text: "a" },
  { start_ms: 6000, end_ms: 9000, text: "b" },
  { start_ms: 9000, end_ms: 12000, text: "c" },
];
const ch = (over = {}) => ({ title: "Why proof matters", start_ms: 0, end_ms: 9000, description: "What it covers.", ...over });

test("chapters: timestamps must be real segment boundaries, or the whole reply is refused", () => {
  assert.deepEqual(readChapters({ chapters: [ch()] }, SEGS), [ch()]);
  assert.equal(readChapters({ chapters: [ch({ start_ms: 1 })] }, SEGS), null);
  assert.equal(readChapters({ chapters: [ch({ end_ms: 8999 })] }, SEGS), null);
  assert.equal(readChapters({ chapters: [ch({ start_ms: 9000, end_ms: 6000 })] }, SEGS), null);
  // a start must be a segment START and an end a segment END: 6000 is both here, 9000 too, but not for a mid-pair swap
  assert.equal(readChapters({ chapters: [ch({ start_ms: 12000, end_ms: 12000 })] }, SEGS), null, "12000 starts no segment");
});

test("chapters: ordered and non-overlapping, and one bad chapter refuses all", () => {
  const a = ch({ start_ms: 0, end_ms: 6000 });
  const b = ch({ title: "Next", start_ms: 6000, end_ms: 12000 });
  assert.equal(readChapters({ chapters: [a, b] }, SEGS)?.length, 2);
  assert.equal(readChapters({ chapters: [b, a] }, SEGS), null, "out of order");
  assert.equal(readChapters({ chapters: [ch({ start_ms: 0, end_ms: 9000 }), ch({ start_ms: 6000, end_ms: 12000 })] }, SEGS), null, "overlap");
  assert.equal(readChapters({ chapters: [a, ch({ title: "" })] }, SEGS), null);
});

test("chapters: an empty list is an answer, anything not a list is not", () => {
  assert.deepEqual(readChapters({ chapters: [] }, SEGS), []);
  for (const bad of [null, undefined, "x", 3, {}, { chapters: "no" }, { chapters: [null] }]) assert.equal(readChapters(bad, SEGS), null);
});

test("chapters: titles and descriptions are tidied, never trimmed to fit", () => {
  assert.equal(readChapters({ chapters: [ch({ title: "  Real   change  " })] }, SEGS)?.[0].title, "Real change");
  assert.equal(readChapters({ chapters: [ch({ title: "a b c d e f g h i j k" })] }, SEGS), null);
  assert.equal(readChapters({ chapters: [ch({ description: "x".repeat(601) })] }, SEGS), null);
  assert.equal(readChapters({ chapters: [ch({ title: "123" })] }, SEGS), null, "a title needs a letter");
});

test("chapters: only a transcript with something to divide is worth the call; the model is given real times", () => {
  assert.equal(worthChaptering([{ text: "short" }]), false);
  assert.equal(worthChaptering([{ text: "word ".repeat(60) }]), true);
  assert.equal(chaptersInput(SEGS), "1. [0-6000] a\n2. [6000-9000] b\n3. [9000-12000] c");
});

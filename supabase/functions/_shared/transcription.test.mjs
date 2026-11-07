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

import {
  readChapters, worthChaptering, chaptersInput, inspectChapters, chapterTokenCeiling, chaptersSystemPrompt,
  CHAPTER_SNAP_MS, CHAPTER_TOKENS_CAP, MAX_CHAPTER_TOKENS,
} from "./transcription.ts";

const SEGS = [
  { start_ms: 0, end_ms: 6000, text: "a" },
  { start_ms: 6000, end_ms: 9000, text: "b" },
  { start_ms: 9000, end_ms: 12000, text: "c" },
];
const ch = (over = {}) => ({ title: "Why proof matters", start_ms: 0, end_ms: 9000, description: "What it covers.", ...over });

test("chapters: timestamps must be real segment boundaries, or the whole reply is refused", () => {
  assert.deepEqual(readChapters({ chapters: [ch()] }, SEGS), [ch()]);
  // CHANGED ON PURPOSE (7 Nov 2026): these two used to assert that a value 1 ms from a boundary was refused. That exactness
  // is the brittleness being fixed (one value 200 ms out cost a 37-minute recording all its chapters), so a near miss now
  // SNAPS to the real boundary (see "chapters: a timestamp within the tolerance snaps"). Farther than the tolerance still refuses.
  assert.deepEqual(readChapters({ chapters: [ch({ start_ms: 1 })] }, SEGS), [ch()], "snaps to the real start");
  assert.deepEqual(readChapters({ chapters: [ch({ end_ms: 8999 })] }, SEGS), [ch()], "snaps to the real end");
  assert.equal(readChapters({ chapters: [ch({ start_ms: 1500 })] }, SEGS), null, "1500 ms from any start is a real error");
  assert.equal(readChapters({ chapters: [ch({ end_ms: 7500 })] }, SEGS), null, "1500 ms from any end is a real error");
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

const SEG10 = Array.from({ length: 30 }, (_, i) => ({ start_ms: i * 10_000, end_ms: (i + 1) * 10_000, text: "x" }));
const c10 = (over = {}) => ({ title: "Why proof matters", start_ms: 0, end_ms: 30_000, description: "What it covers.", ...over });

test("chapters: a timestamp within the tolerance snaps to the real boundary, and what is stored is the transcript's own number", () => {
  assert.equal(CHAPTER_SNAP_MS, 1000);
  const r = inspectChapters({ chapters: [c10({ start_ms: 10_200, end_ms: 29_800 })] }, SEG10);
  assert.deepEqual([r.chapters[0].start_ms, r.chapters[0].end_ms], [10_000, 30_000]);
  assert.equal(r.snapped, 2);
  assert.equal(r.maxSnapMs, 200);
  const exact = inspectChapters({ chapters: [c10()] }, SEG10);
  assert.equal(exact.snapped, 0, "an exact copy is not counted as a snap");
  // Whatever the model wrote, every stored time is one of the transcript's own.
  const starts = new Set(SEG10.map((s) => s.start_ms)), ends = new Set(SEG10.map((s) => s.end_ms));
  for (const off of [-1000, -999, -200, -1, 1, 250, 999, 1000]) {
    const got = inspectChapters({ chapters: [c10({ start_ms: 50_000 + off, end_ms: 90_000 + off })] }, SEG10).chapters;
    assert.ok(starts.has(got[0].start_ms) && ends.has(got[0].end_ms), `off ${off}`);
  }
});

test("chapters: the tolerance is exactly 1000 ms: 1000 snaps, 1001 is a real error and refuses the whole reply", () => {
  assert.ok(inspectChapters({ chapters: [c10({ start_ms: 11_000 })] }, SEG10).chapters, "1000 off a start snaps");
  assert.equal(inspectChapters({ chapters: [c10({ start_ms: 11_001, end_ms: 30_000 })] }, [SEG10[0], SEG10[1], SEG10[2]]).reason, "start_not_near_a_segment_start");
  assert.equal(inspectChapters({ chapters: [c10({ end_ms: 31_001 })] }, SEG10.slice(0, 3)).reason, "end_not_near_a_segment_end");
  // One bad value rejects the whole reply, even beside a good chapter.
  const r = inspectChapters({ chapters: [c10({ start_ms: 0, end_ms: 20_000 }), c10({ start_ms: 25_000, end_ms: 30_000 })] }, SEG10);
  assert.equal(r.chapters, null);
});

test("chapters: a start snaps to a segment START and an end to a segment END, to the nearest, not to the other kind", () => {
  // 6000 is both an end and a start in SEGS; 5900 is nearest the end of segment one and the start of segment two.
  const r = inspectChapters({ chapters: [ch({ start_ms: 5900, end_ms: 9100 })] }, SEGS);
  assert.deepEqual([r.chapters[0].start_ms, r.chapters[0].end_ms], [6000, 9000]);
  // A start near a segment END that is no segment's start does not snap there.
  const gap = [{ start_ms: 0, end_ms: 5000, text: "a" }, { start_ms: 8000, end_ms: 12000, text: "b" }];
  assert.equal(inspectChapters({ chapters: [ch({ start_ms: 5400, end_ms: 12000 })] }, gap).reason, "start_not_near_a_segment_start", "5400 is near an END (5000), not a start");
});

test("chapters: order and overlap are checked AFTER snapping, on the real boundaries", () => {
  // Raw, the second starts 300 ms before the first ends; both are the same real moment, so after snapping they touch.
  const touching = inspectChapters({ chapters: [c10({ start_ms: 0, end_ms: 10_400 }), c10({ start_ms: 10_100, end_ms: 20_000 })] }, SEG10);
  assert.equal(touching.reason, null, "a near-miss overlap that is one real boundary is not an overlap");
  assert.deepEqual(touching.chapters.map((c) => [c.start_ms, c.end_ms]), [[0, 10_000], [10_000, 20_000]]);
  // A real overlap, and a real reversal, still refuse.
  assert.equal(inspectChapters({ chapters: [c10({ start_ms: 0, end_ms: 20_000 }), c10({ start_ms: 10_000, end_ms: 30_000 })] }, SEG10).reason, "overlapping");
  assert.equal(inspectChapters({ chapters: [c10({ start_ms: 10_000, end_ms: 20_000 }), c10({ start_ms: 0, end_ms: 10_000 })] }, SEG10).reason, "out_of_order");
  assert.equal(inspectChapters({ chapters: [c10({ start_ms: 20_000, end_ms: 10_000 })] }, SEG10).reason, "end_before_start");
});

test("chapters: every refusal names its rule, with numbers and never a word from the recording", () => {
  const cases = [
    [null, "not_an_object"], [{}, "no_chapters_list"], [{ chapters: [null] }, "bad_shape"],
    [{ chapters: [{ title: 1, description: "x", start_ms: 0, end_ms: 10_000 }] }, "bad_shape"],
    [{ chapters: [{ title: "T", description: "x", start_ms: "0", end_ms: 10_000 }] }, "bad_shape"],
    [{ chapters: [c10({ title: "" })] }, "title_invalid"],
    [{ chapters: [c10({ title: "a b c d e f g h i j k" })] }, "title_invalid"],
    [{ chapters: [c10({ description: "" })] }, "description_invalid"],
    [{ chapters: [c10({ description: "d".repeat(601) })] }, "description_invalid"],
    [{ chapters: [c10({ start_ms: 5000 })] }, "start_not_near_a_segment_start"],
    [{ chapters: [c10({ end_ms: 5000 })] }, "end_not_near_a_segment_end"],
    [{ chapters: [c10({ start_ms: 20_000, end_ms: 10_000 })] }, "end_before_start"],
    [{ chapters: [c10({ start_ms: 0, end_ms: 20_000 }), c10({ start_ms: 10_000, end_ms: 30_000 })] }, "overlapping"],
    [{ chapters: [c10({ start_ms: 10_000, end_ms: 20_000 }), c10({ start_ms: 0, end_ms: 10_000 })] }, "out_of_order"],
  ];
  for (const [raw, reason] of cases) {
    const r = inspectChapters(raw, SEG10);
    assert.equal(r.chapters, null, reason);
    assert.equal(r.reason, reason);
    if (r.detail) assert.ok(!/[A-Za-z]{4,}/.test(r.detail.replace(/chapter|value|nearest|off_ms|start|end|previous_start|previous_end|words|chars|text_fields|time_fields|none/g, "")), `detail is numbers only: ${r.detail}`);
  }
  const far = inspectChapters({ chapters: [c10({ start_ms: 15_000 })] }, SEG10);
  assert.match(far.detail, /chapter=1 value=15000 nearest=\d+ off_ms=5000/);
  assert.equal(inspectChapters({ chapters: [] }, SEG10).reason, null, "an empty list is an answer, not a refusal");
});

test("chapters: the reply ceiling follows the recording's length, from the old flat figure up to a cap", () => {
  assert.equal(MAX_CHAPTER_TOKENS, 4000);
  assert.equal(chapterTokenCeiling(1), 4000, "a short recording asks for what it always did");
  assert.equal(chapterTokenCeiling(4), 4000);
  assert.equal(chapterTokenCeiling(19), 7750, "37 minutes is 19 two-minute units");
  assert.equal(chapterTokenCeiling(60), CHAPTER_TOKENS_CAP, "capped: a worker is killed at 150s");
  assert.equal(chapterTokenCeiling(10_000), CHAPTER_TOKENS_CAP);
  for (const bad of [0, -3, NaN, Infinity * 0, undefined]) assert.equal(chapterTokenCeiling(bad), 4000);
  let last = 0;
  for (let u = 0; u < 80; u++) { const c = chapterTokenCeiling(u); assert.ok(c >= last && c >= 4000 && c <= CHAPTER_TOKENS_CAP); last = c; }
});

test("chapters: the model is asked for one short sentence per chapter, and still told to copy its times", () => {
  const p = chaptersSystemPrompt();
  assert.match(p, /ONE short sentence/);
  assert.match(p, /Copy start_ms and end_ms from the lines you were given/);
});

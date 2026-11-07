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
  // CHANGED ON PURPOSE (7 Nov 2026, from a real failure): this asserted that a start near a segment END (5000) that is no
  // segment's start must be refused. Across a pause that is the other honest description of the same boundary, so it is now
  // accepted and resolves FORWARD to the next segment's own start (8000). See "chapters: a boundary has two descriptions".
  const gap = [{ start_ms: 0, end_ms: 5000, text: "a" }, { start_ms: 8000, end_ms: 12000, text: "b" }];
  const across = inspectChapters({ chapters: [ch({ start_ms: 5400, end_ms: 12000 })] }, gap);
  assert.equal(across.chapters[0].start_ms, 8000, "resolved to the transcript's own start");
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
    // CHANGED ON PURPOSE (7 Nov 2026): this was start_ms "0", a string of digits. That is now read as the number it says (tolerant at
    // the edge), so the case that still refuses is a CLOCK string, which is ambiguous against a millisecond field.
    [{ chapters: [{ title: "T", description: "x", start_ms: "0:00", end_ms: 10_000 }] }, "bad_shape"],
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
    if (r.detail) assert.ok(!/[A-Za-z]{4,}/.test(r.detail.replace(/chapter|value|nearest|off_ms|start|end|previous_start|previous_end|words|chars|text_fields|time_fields|none|keys|other|item|title|description|string|number|boolean|object|array|null|undefined/g, "")), `detail is numbers only: ${r.detail}`);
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

/* ------------------------------------------------- a boundary has two legitimate descriptions (7 Nov 2026) */

// The REAL failure: chapter 17 of a 37-minute file ended at 1980965. Speech stopped at 1978365 and the next segment began at
// 1980965, so the model described the boundary from the far side of a 2600 ms pause.
const PAUSE = [
  { start_ms: 1_975_000, end_ms: 1_978_365, text: "before the pause" },
  { start_ms: 1_980_965, end_ms: 1_983_000, text: "after the pause" },
  { start_ms: 1_983_000, end_ms: 1_990_000, text: "and on" },
];
const real = (over = {}) => ({ title: "Chapter seventeen", start_ms: 1_975_000, end_ms: 1_978_365, description: "What it covers.", ...over });

test("chapters: a boundary has two descriptions: the real failure (end at the NEXT segment's start) is accepted and stored as the preceding end", () => {
  const r = inspectChapters({ chapters: [real({ end_ms: 1_980_965 })] }, PAUSE);
  assert.equal(r.reason, null, r.detail);
  assert.equal(r.chapters[0].end_ms, 1_978_365, "stored as the transcript's own end of the speech that precedes the pause");
  assert.equal(r.otherSide, 1);
  assert.equal(r.snapped, 0, "this is not a near miss, so it is not counted as one");
});

test("chapters: the direct description still works, and is not counted as the other side", () => {
  const r = inspectChapters({ chapters: [real()] }, PAUSE);
  assert.equal(r.chapters[0].end_ms, 1_978_365);
  assert.equal(r.otherSide, 0);
});

test("chapters: a start may be the END of the preceding segment, and resolves forward to the following segment's own start", () => {
  const r = inspectChapters({ chapters: [real({ start_ms: 1_978_365, end_ms: 1_983_000 })] }, PAUSE);
  assert.equal(r.reason, null, r.detail);
  assert.equal(r.chapters[0].start_ms, 1_980_965);
  assert.equal(r.chapters[0].end_ms, 1_983_000);
  assert.equal(r.otherSide, 1);
});

test("chapters: a value matching NEITHER side of the pause still refuses the whole reply", () => {
  // 1300 ms from the end before the pause and from the start after it: more than the tolerance from both.
  const r = inspectChapters({ chapters: [real({ end_ms: 1_979_665 })] }, PAUSE);
  assert.equal(r.chapters, null);
  assert.equal(r.reason, "end_not_near_a_segment_end");
  assert.match(r.detail, /chapter=1 value=1979665 nearest=\d+ off_ms=1300/);
  assert.equal(inspectChapters({ chapters: [real({ start_ms: 1_979_665, end_ms: 1_983_000 })] }, PAUSE).reason, "start_not_near_a_segment_start");
});

test("chapters: the tolerance applies around either side of a pause, and is not widened by it", () => {
  assert.equal(inspectChapters({ chapters: [real({ end_ms: 1_981_900 })] }, PAUSE).chapters[0].end_ms, 1_978_365, "935 ms past the next start still snaps");
  assert.equal(inspectChapters({ chapters: [real({ end_ms: 1_981_999 })] }, PAUSE).reason, "end_not_near_a_segment_end", "1034 ms past it, and 1001 from the next real end: outside both");
  // And the direct side, on the other end of the pause.
  assert.equal(inspectChapters({ chapters: [real({ end_ms: 1_979_300 })] }, PAUSE).chapters[0].end_ms, 1_978_365, "935 ms after the end snaps");
});

test("chapters: nothing is invented: every value accepted through either description is one of the transcript's own numbers", () => {
  const own = new Set(PAUSE.flatMap((s) => [s.start_ms, s.end_ms]));
  for (let v = 1_974_000; v <= 1_991_000; v += 137) {
    for (const [start_ms, end_ms] of [[1_975_000, v], [v, 1_990_000]]) {
      const r = inspectChapters({ chapters: [real({ start_ms, end_ms })] }, PAUSE);
      if (r.chapters) assert.ok(own.has(r.chapters[0].start_ms) && own.has(r.chapters[0].end_ms), `${start_ms}-${end_ms}`);
    }
  }
});

test("chapters: a pause-encoded end followed by a chapter starting on the same boundary keeps order after resolving", () => {
  const two = inspectChapters({ chapters: [real({ end_ms: 1_980_965 }), real({ title: "Eighteen", start_ms: 1_980_965, end_ms: 1_990_000 })] }, PAUSE);
  assert.equal(two.reason, null, two.detail);
  assert.deepEqual(two.chapters.map((c) => [c.start_ms, c.end_ms]), [[1_975_000, 1_978_365], [1_980_965, 1_990_000]]);
});

/* ------------------------------------------------------------------ how many chapters to ask for (7 Nov) */

import { chapterCountRange, CHAPTERS_CEILING, CHAPTERS_FEWEST_FLOOR, CHAPTERS_MOST_FLOOR } from "./transcription.ts";
const MIN = 60_000;

test("chapters: roughly one per three to five minutes, with a floor and a ceiling", () => {
  assert.deepEqual(chapterCountRange(37 * MIN), { fewest: 8, most: 12 }, "the real 37-minute file: 8 to 12, not 17+");
  assert.deepEqual(chapterCountRange(6 * MIN), { fewest: 2, most: 3 }, "a six-minute file still gets two or three");
  assert.deepEqual(chapterCountRange(120 * MIN), { fewest: CHAPTERS_CEILING, most: CHAPTERS_CEILING }, "two hours does not get fifty");
  assert.equal(CHAPTERS_CEILING, 20);
  assert.equal(CHAPTERS_FEWEST_FLOOR, 2);
  assert.equal(CHAPTERS_MOST_FLOOR, 3);
});

test("chapters: the count range is sane at every length, and never asks for one chapter or for a flood", () => {
  for (let m = 0; m <= 300; m += 0.5) {
    const { fewest, most } = chapterCountRange(m * MIN);
    assert.ok(fewest >= CHAPTERS_FEWEST_FLOOR && most >= CHAPTERS_MOST_FLOOR && most <= CHAPTERS_CEILING, `${m} min: ${fewest}-${most}`);
    assert.ok(fewest <= most, `${m} min`);
  }
  for (const bad of [0, -5, NaN, undefined, Infinity * 0]) assert.deepEqual(chapterCountRange(bad), { fewest: 2, most: 3 });
  let last = 0;
  for (let m = 0; m <= 200; m++) { const { most } = chapterCountRange(m * MIN); assert.ok(most >= last); last = most; }
});

test("chapters: the prompt asks for that count, as several minutes and a change of subject, and without a range says nothing about count", () => {
  const p = chaptersSystemPrompt("audio", { fewest: 8, most: 12 });
  assert.match(p, /Write about 8 to 12 chapters/);
  assert.match(p, /change of subject that runs for several minutes, not a paragraph/);
  assert.match(chaptersSystemPrompt("audio", { fewest: 20, most: 20 }), /Write about 20 chapters/);
  assert.ok(!/Write about/.test(chaptersSystemPrompt()), "the old call, with no range, is unchanged");
});

/* --------------------------------- tolerant at the edge, strict after it; a wrong shape says what arrived (7 Nov) */

import { asMilliseconds, describeShape, chaptersRetryInput } from "./transcription.ts";

test("chapters: a numeric STRING is read as the number it says, then validated like any other", () => {
  const r = inspectChapters({ chapters: [c10({ start_ms: "10000", end_ms: "30000" })] }, SEG10);
  assert.equal(r.reason, null, r.detail);
  assert.deepEqual([r.chapters[0].start_ms, r.chapters[0].end_ms], [10_000, 30_000], "stored as NUMBERS");
  assert.equal(typeof r.chapters[0].start_ms, "number");
  assert.deepEqual(inspectChapters({ chapters: [c10({ start_ms: " 10000.0 ", end_ms: "29800" })] }, SEG10).chapters.map((c) => [c.start_ms, c.end_ms]), [[10_000, 30_000]], "and snapped like a number");
  // Strict after the edge: a string that is a wrong number is a wrong number.
  assert.equal(inspectChapters({ chapters: [c10({ start_ms: "5000" })] }, SEG10).reason, "start_not_near_a_segment_start");
});

test("chapters: 'start' and 'end' are read as start_ms and end_ms, and start_ms wins when both are present", () => {
  const named = { title: "Why proof matters", description: "What it covers.", start: 10_000, end: 30_000 };
  const r = inspectChapters({ chapters: [named] }, SEG10);
  assert.equal(r.reason, null, r.detail);
  assert.deepEqual([r.chapters[0].start_ms, r.chapters[0].end_ms], [10_000, 30_000]);
  const both = inspectChapters({ chapters: [{ ...named, start_ms: 0, end_ms: 10_000 }] }, SEG10);
  assert.deepEqual([both.chapters[0].start_ms, both.chapters[0].end_ms], [0, 10_000]);
  const strings = inspectChapters({ chapters: [{ ...named, start: "10000", end: "30000" }] }, SEG10);
  assert.deepEqual([strings.chapters[0].start_ms, strings.chapters[0].end_ms], [10_000, 30_000], "the two tolerances compose");
  // The same validation runs after the alias: a wrong value under "start" still refuses.
  assert.equal(inspectChapters({ chapters: [{ ...named, start: 5_000 }] }, SEG10).reason, "start_not_near_a_segment_start");
});

test("chapters: a CLOCK string is refused, never guessed", () => {
  for (const bad of ["33:05", "0:33:05", "00:00", "1:02", "12.5s", "1,978,365", "", " ", "abc", "-5", "1e6"]) {
    assert.equal(asMilliseconds(bad), null, JSON.stringify(bad));
    const r = inspectChapters({ chapters: [c10({ start_ms: bad })] }, SEG10);
    assert.equal(r.chapters, null, bad);
    assert.equal(r.reason, "bad_shape", bad);
  }
  assert.equal(inspectChapters({ chapters: [c10({ end_ms: "33:05" })] }, SEG10).reason, "bad_shape");
  assert.equal(inspectChapters({ chapters: [{ title: "T", description: "d", start: "0:00", end: "0:30" }] }, SEG10).reason, "bad_shape");
});

test("chapters: asMilliseconds is exactly numbers and digit strings", () => {
  assert.equal(asMilliseconds(5), 5);
  assert.equal(asMilliseconds(0), 0);
  assert.equal(asMilliseconds("1978365"), 1_978_365);
  assert.equal(asMilliseconds(NaN), null);
  assert.equal(asMilliseconds(Infinity), null);
  for (const v of [null, undefined, true, [], {}, [5]]) assert.equal(asMilliseconds(v), null);
});

test("chapters: a wrong shape says what ARRIVED: the field names and the type of each value, never a value or any text", () => {
  const r = inspectChapters({ chapters: [{ title: "SECRET-TITLE-WORDS", description: "SECRET-DESCRIPTION", start: "33:05", end: 2000 }] }, SEG10);
  assert.equal(r.reason, "bad_shape");
  assert.match(r.detail, /chapter=1 time_fields keys=title:string,description:string,start:string,end:number$/);
  assert.ok(!/SECRET|33:05|2000/.test(r.detail), r.detail);
  // A name the model invented is counted, never written: it is model output and can carry words from the recording.
  const odd = inspectChapters({ chapters: [{ title: "T", description: "d", start_ms: "0:00", end_ms: 1, "the-speaker-said-recipe": 1, quokka: 2 }] }, SEG10);
  assert.match(odd.detail, /keys=title:string,description:string,start_ms:string,end_ms:number other=2$/);
  assert.ok(!/recipe|quokka/.test(odd.detail));
  assert.equal(describeShape(null), "item=null");
  assert.equal(describeShape("x"), "item=string");
  assert.equal(describeShape([]), "item=array");
  assert.equal(describeShape({}), "keys=none");
  assert.equal(describeShape({ start: null, end: [1], title: {}, description: undefined }), "keys=start:null,end:array,title:object,description:undefined");
  // Text-field failures are described the same way.
  assert.match(inspectChapters({ chapters: [{ title: 5, description: "d", start_ms: 0, end_ms: 10_000 }] }, SEG10).detail, /text_fields keys=title:number,description:string,start_ms:number,end_ms:number/);
});

test("chapters: the retry asks again with the transcript, the refused reply, and the rule with its numbers", () => {
  const text = chaptersRetryInput("1. [0-10000] words", '{"chapters":[...]}', "end_not_near_a_segment_end", "chapter=17 value=1980965 nearest=1978365 off_ms=2600");
  assert.ok(text.startsWith("1. [0-10000] words"), "the transcript comes first, as in the first ask");
  assert.match(text, /Your previous reply:\n\{"chapters":\[\.\.\.\]\}/);
  assert.match(text, /end_not_near_a_segment_end; chapter=17 value=1980965 nearest=1978365 off_ms=2600/);
  assert.match(text, /Copy it from the last line of the chapter/);
  assert.match(text, /complete corrected JSON/);
  assert.match(chaptersRetryInput("x", "y", "bad_shape", "chapter=1 time_fields keys=start:string"), /NUMBERS of milliseconds[^.]*not strings, not clock times/);
  assert.match(chaptersRetryInput("x", "y", "something_new", null), /could not be used/, "an unknown rule still gets a sentence");
  const long = chaptersRetryInput("x", "z".repeat(50_000), "bad_shape", null);
  assert.ok(long.length < 20_000, "the echo of its own reply is bounded");
});

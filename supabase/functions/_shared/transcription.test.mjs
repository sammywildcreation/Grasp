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
  describeShape, chaptersRetryInput, CHAPTER_TOKENS_CAP, MAX_CHAPTER_TOKENS,
} from "./transcription.ts";
import * as transcription from "./transcription.ts";

const SEGS = [
  { start_ms: 0, end_ms: 6000, text: "a" },
  { start_ms: 6000, end_ms: 9000, text: "b" },
  { start_ms: 9000, end_ms: 12000, text: "c" },
];
const ch = (over = {}) => ({ title: "Why proof matters", first_line: 1, last_line: 2, description: "What it covers.", ...over });

test("chapters: a chapter's times are exactly its named lines' own segment boundaries", () => {
  assert.deepEqual(readChapters({ chapters: [ch()] }, SEGS), [
    { title: "Why proof matters", start_ms: 0, end_ms: 9000, description: "What it covers." },
  ]);
  const one = readChapters({ chapters: [ch({ first_line: 2, last_line: 3 })] }, SEGS);
  assert.deepEqual([one[0].start_ms, one[0].end_ms], [6000, 12000]);
  const single = readChapters({ chapters: [ch({ first_line: 3, last_line: 3 })] }, SEGS);
  assert.deepEqual([single[0].start_ms, single[0].end_ms], [9000, 12000], "one line is a chapter");
});

// The REAL failure (7 Nov 2026): chapter 9 value=873540 nearest=872100, chapter 13 value=1608059 nearest=1606619, both off by 1440 ms,
// on a transcript that had come back with 475-485 segments. Whatever the cause, the model cannot write a wrong time any more,
// because it does not write a time. A reply naming lines produces chapters on those lines' own boundaries.
const REAL = Array.from({ length: 480 }, (_, i) => ({ start_ms: i * 4_620 + (i % 7) * 31, end_ms: i * 4_620 + 4_000 + (i % 5) * 17, text: `line ${i}` }));

test("chapters: from the real failure: a reply naming line numbers lands exactly on those lines' own boundaries, whatever the numbers are", () => {
  const reply = { chapters: [
    { title: "Opening", first_line: 1, last_line: 190, description: "d" },
    { title: "Middle", first_line: 191, last_line: 349, description: "d" },
    { title: "Close", first_line: 350, last_line: 480, description: "d" },
  ] };
  const got = inspectChapters(reply, REAL);
  assert.equal(got.reason, null);
  assert.deepEqual(got.chapters.map((c) => [c.start_ms, c.end_ms]), [
    [REAL[0].start_ms, REAL[189].end_ms],
    [REAL[190].start_ms, REAL[348].end_ms],
    [REAL[349].start_ms, REAL[479].end_ms],
  ]);
  // Every stored edge is a number out of the transcript, by construction.
  const own = new Set(REAL.flatMap((s) => [s.start_ms, s.end_ms]));
  for (const c of got.chapters) assert.ok(own.has(c.start_ms) && own.has(c.end_ms));
});

test("chapters: a line number outside the transcript refuses the whole reply", () => {
  for (const [over, why] of [
    [{ first_line: 0 }, "line 0 does not exist"],
    [{ last_line: 4 }, "line 4 does not exist in a 3-line transcript"],
    [{ first_line: -1 }, "negative"],
    [{ first_line: 4, last_line: 4 }, "past the end"],
    [{ first_line: 4, last_line: 2 }, "first past the end, and also before last: the line is what is wrong"],
    [{ first_line: 1, last_line: 0 }, "last line zero"],
  ]) {
    const r = inspectChapters({ chapters: [ch(over)] }, SEGS);
    assert.equal(r.chapters, null, why);
    assert.equal(r.reason, "line_out_of_range", why);
  }
  assert.match(inspectChapters({ chapters: [ch({ last_line: 99 })] }, SEGS).detail, /^chapter=1 first_line=1 last_line=99 lines=3$/);
  // Beside a good chapter, one bad one still refuses everything.
  assert.equal(inspectChapters({ chapters: [ch({ first_line: 1, last_line: 1 }), ch({ first_line: 2, last_line: 9 })] }, SEGS).chapters, null);
});

test("chapters: first must not come after last", () => {
  const r = inspectChapters({ chapters: [ch({ first_line: 3, last_line: 2 })] }, SEGS);
  assert.equal(r.reason, "first_after_last");
  assert.equal(r.detail, "chapter=1 first_line=3 last_line=2");
});

test("chapters: ordered and non-overlapping, and one bad chapter refuses all", () => {
  const a = ch({ first_line: 1, last_line: 1 });
  const b = ch({ first_line: 2, last_line: 3 });
  assert.equal(readChapters({ chapters: [a, b] }, SEGS)?.length, 2);
  assert.equal(inspectChapters({ chapters: [b, a] }, SEGS).reason, "out_of_order");
  assert.equal(inspectChapters({ chapters: [ch({ first_line: 1, last_line: 2 }), ch({ first_line: 2, last_line: 3 })] }, SEGS).reason, "overlapping", "sharing a line is an overlap");
  assert.equal(inspectChapters({ chapters: [ch({ first_line: 1, last_line: 3 }), ch({ first_line: 1, last_line: 3 })] }, SEGS).reason, "overlapping");
  assert.equal(readChapters({ chapters: [a, ch({ title: "" })] }, SEGS), null);
  // A gap between chapters is fine: a stretch the model could not name is left out.
  assert.equal(readChapters({ chapters: [ch({ first_line: 1, last_line: 1 }), ch({ first_line: 3, last_line: 3 })] }, SEGS)?.length, 2);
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

test("chapters: only a transcript with something to divide is worth the call; the model is given line numbers and NO time", () => {
  assert.equal(worthChaptering([{ text: "short" }]), false);
  assert.equal(worthChaptering([{ text: "word ".repeat(60) }]), true);
  assert.equal(chaptersInput(SEGS), "[1] a\n[2] b\n[3] c");
  assert.ok(!/\d{3,}/.test(chaptersInput(REAL.slice(0, 3).map((s) => ({ ...s, text: "w" })))), "no millisecond value reaches the model");
});

test("chapters: nothing that only existed to cope with the model's timestamps is left", () => {
  for (const gone of ["CHAPTER_SNAP_MS", "asMilliseconds"]) assert.equal(transcription[gone], undefined, gone);
  const src = fs.readFileSync(new URL("./transcription.ts", import.meta.url), "utf8");
  for (const word of ["snap", "tolerance", "other_side", "otherSide", "start_not_near", "end_not_near", "timeFields"]) {
    assert.ok(!new RegExp(word, "i").test(src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), `${word} is dead code`);
  }
});

test("chapters: every refusal names its rule, with numbers and never a word from the recording", () => {
  const cases = [
    [null, "not_an_object"], [{}, "no_chapters_list"], [{ chapters: [null] }, "bad_shape"],
    [{ chapters: [{ title: 1, description: "x", first_line: 1, last_line: 2 }] }, "bad_shape"],
    [{ chapters: [{ title: "T", description: "x", first_line: "1", last_line: 2 }] }, "bad_shape"],
    [{ chapters: [{ title: "T", description: "x", first_line: 1.5, last_line: 2 }] }, "bad_shape"],
    [{ chapters: [{ title: "T", description: "x", start_ms: 0, end_ms: 9000 }] }, "bad_shape"],
    [{ chapters: [ch({ title: "" })] }, "title_invalid"],
    [{ chapters: [ch({ title: "a b c d e f g h i j k" })] }, "title_invalid"],
    [{ chapters: [ch({ description: "" })] }, "description_invalid"],
    [{ chapters: [ch({ description: "d".repeat(601) })] }, "description_invalid"],
    [{ chapters: [ch({ last_line: 9 })] }, "line_out_of_range"],
    [{ chapters: [ch({ first_line: 3, last_line: 2 })] }, "first_after_last"],
    [{ chapters: [ch({ first_line: 1, last_line: 2 }), ch({ first_line: 2, last_line: 3 })] }, "overlapping"],
    [{ chapters: [ch({ first_line: 2, last_line: 3 }), ch({ first_line: 1, last_line: 1 })] }, "out_of_order"],
  ];
  for (const [raw, reason] of cases) {
    const r = inspectChapters(raw, SEGS);
    assert.equal(r.chapters, null, reason);
    assert.equal(r.reason, reason);
    if (r.detail) assert.ok(!/[A-Za-z]{4,}/.test(r.detail.replace(/chapter|first_line|last_line|lines|previous_first_line|previous_last_line|chars|words|text_fields|line_fields|none|keys|other|item|title|description|string|number|boolean|object|array|null|undefined|start_ms|end_ms/g, "")), `detail is numbers only: ${r.detail}`);
  }
  assert.equal(inspectChapters({ chapters: [] }, SEGS).reason, null, "an empty list is an answer, not a refusal");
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


test("chapters: the model is asked for line numbers, never times, and one short sentence per chapter", () => {
  const p = chaptersSystemPrompt();
  assert.match(p, /ONE short sentence/);
  assert.match(p, /first_line/);
  assert.match(p, /last_line/);
  assert.match(p, /Never write a time/);
  assert.ok(!/start_ms|end_ms|milliseconds/.test(p), "the prompt no longer mentions a time field");
});

test("chapters: a wrong shape says what ARRIVED: the field names and the type of each value, never a value or any text", () => {
  const r = inspectChapters({ chapters: [{ title: "SECRET-TITLE-WORDS", description: "SECRET-DESCRIPTION", start: "33:05", end: 2000 }] }, SEGS);
  assert.equal(r.reason, "bad_shape");
  assert.match(r.detail, /chapter=1 line_fields keys=title:string,description:string,start:string,end:number$/, "a model that went back to writing times shows it");
  assert.ok(!/SECRET|33:05|2000/.test(r.detail), r.detail);
  // A name the model invented is counted, never written: it is model output and can carry words from the recording.
  const odd = inspectChapters({ chapters: [{ title: "T", description: "d", first_line: "x", last_line: 1, "the-speaker-said-recipe": 1, quokka: 2 }] }, SEGS);
  assert.match(odd.detail, /keys=title:string,description:string,first_line:string,last_line:number other=2$/);
  assert.ok(!/recipe|quokka/.test(odd.detail));
  assert.equal(describeShape(null), "item=null");
  assert.equal(describeShape("x"), "item=string");
  assert.equal(describeShape([]), "item=array");
  assert.equal(describeShape({}), "keys=none");
  assert.equal(describeShape({ first_line: null, last_line: [1], title: {}, description: undefined }), "keys=first_line:null,last_line:array,title:object,description:undefined");
  assert.match(inspectChapters({ chapters: [{ title: 5, description: "d", first_line: 1, last_line: 2 }] }, SEGS).detail, /text_fields keys=title:number,description:string,first_line:number,last_line:number/);
});

test("chapters: the retry asks again with the transcript, the refused reply, and the rule with its numbers", () => {
  const text = chaptersRetryInput("[1] words", '{"chapters":[...]}', "line_out_of_range", "chapter=3 first_line=9 last_line=99 lines=40");
  assert.ok(text.startsWith("[1] words"), "the transcript comes first, as in the first ask");
  assert.match(text, /Your previous reply:\n\{"chapters":\[\.\.\.\]\}/);
  assert.match(text, /line_out_of_range; chapter=3 first_line=9 last_line=99 lines=40/);
  assert.match(text, /Use only the numbers in the brackets/);
  assert.match(text, /complete corrected JSON/);
  assert.match(text, /using only line numbers from the lines above/);
  assert.match(chaptersRetryInput("x", "y", "bad_shape", "chapter=1 line_fields keys=first_line:string"), /whole JSON numbers \(line numbers, not times\)/);
  assert.match(chaptersRetryInput("x", "y", "something_new", null), /could not be used/, "an unknown rule still gets a sentence");
  const long = chaptersRetryInput("x", "z".repeat(50_000), "bad_shape", null);
  assert.ok(long.length < 20_000, "the echo of its own reply is bounded");
});

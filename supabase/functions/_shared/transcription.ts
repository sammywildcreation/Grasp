/**
 * The pure half of transcription: what to send Groq, how to read what comes back, what to do about a 429, and what a
 * title must look like. No network, no database; the Edge Function is glue around this, and this is tested alone.
 *
 * NOT VERIFIED AGAINST THE REAL GROQ. Groq's page documents the segment fields and says words carry only "word,
 * start, and end"; it does not document the top-level shape of `verbose_json`. The reader below follows the OpenAI-compatible
 * shape (`text`, `language`, `duration`, `segments`, a top-level `words`), is tolerant where the page is silent
 * (`duration` and `words` are optional) and strict where the product depends on it (segments with finite times). The first
 * real call is the proof.
 */

export const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
export const GROQ_MODEL = "whisper-large-v3-turbo";

/** Bump when what is asked of the provider changes, so runs stay comparable. */
export const TRANSCRIBE_VERSION = "transcribe-2026-10-28";

/**
 * Groq's free-tier per-file ceiling (25 MB, https://console.groq.com/docs/speech-to-text). The browser's own check is
 * `MAX_AUDIO_BYTES` in lib/upload.ts; a test fails if the two drift, because the failure is silent in both directions.
 */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

/** The longest a run waits out a rate limit inside its own budget. Untuned: set by reading real 429s. */
export const SHORT_RETRY_MAX_S = 30;
/** How many short waits one run will sit through before treating the limit as long. */
export const MAX_SHORT_RETRIES = 2;
/** Used only when a 429 arrives with no readable `retry-after`. Groq documents the header on 429s; this is the guard. */
export const DEFAULT_PAUSE_S = 60;

/** Groq's `prompt` is "limited to 224 tokens". Clipped by characters, conservatively, so it is never refused for length. */
export const PROMPT_MAX_CHARS = 500;

/** A title is six words or fewer (Sam). Enforced in code. */
export const TITLE_MAX_WORDS = 6;
/** A transcript this short gives a title nothing to be about. Untuned. */
export const TITLE_MIN_TRANSCRIPT_WORDS = 15;
/** How much of the transcript the title is written from. Untuned: the start of a talk says what it is. */
export const TITLE_INPUT_MAX_CHARS = 6000;
/** A reply ceiling, flat, not derived from the specified length (the truncation lesson in CLAUDE.md). */
export const MAX_TITLE_TOKENS = 1000;
/** No title is longer than this however few words it is. */
export const TITLE_MAX_CHARS = 80;

/* --------------------------------------------------------------------------------------------- the file */

/**
 * Common audio only, for now (Sam, 28 Oct 2026): no video containers and no bare webm. The extension is what Groq reads
 * the format from, so it is kept.
 */
export const AUDIO_EXTENSIONS = ["mp3", "m4a", "wav", "flac", "ogg", "mpga"] as const;

/** `…/original.m4a` becomes `audio.m4a`; anything unrecognised is refused rather than guessed. */
export function audioFilename(storagePath: string): string | null {
  const ext = storagePath.split(".").pop()?.toLowerCase() ?? "";
  return (AUDIO_EXTENSIONS as readonly string[]).includes(ext) ? `audio.${ext}` : null;
}

/** The subject hint, as Groq's `prompt`: it primes vocabulary and proper nouns, which is where transcription fails. */
export function groqPrompt(subjectHint: string | null | undefined): string | null {
  const text = (subjectHint ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > PROMPT_MAX_CHARS ? text.slice(0, PROMPT_MAX_CHARS).trimEnd() : text;
}

/* ------------------------------------------------------------------------------------------ rate limits */

/** `retry-after` is seconds on a 429 (Groq's rate-limits page). Anything else is unreadable, never guessed. */
export function parseRetryAfter(header: string | null | undefined): number | null {
  if (header == null) return null;
  const text = header.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const seconds = Number(text);
  return Number.isFinite(seconds) ? seconds : null;
}

export type RateLimitDecision =
  | { kind: "wait"; ms: number }
  | { kind: "pause"; seconds: number };

/**
 * A short limit is the per-minute one: wait it out inside the run. A long one is the hourly or daily allowance: stop,
 * keep what exists, and say when. A wait that would run past the worker's budget, or the third short wait in a row, is
 * treated as long too, because a worker cannot hold a request open for ever.
 */
export function decideRateLimit(opts: {
  retryAfterS: number | null;
  shortWaits: number;
  elapsedMs: number;
  budgetMs: number;
}): RateLimitDecision {
  const seconds = opts.retryAfterS ?? DEFAULT_PAUSE_S;
  const ms = Math.ceil(seconds * 1000);
  const fits = opts.elapsedMs + ms <= opts.budgetMs;
  if (opts.retryAfterS !== null && seconds <= SHORT_RETRY_MAX_S && opts.shortWaits < MAX_SHORT_RETRIES && fits) {
    return { kind: "wait", ms };
  }
  return { kind: "pause", seconds };
}

/* ---------------------------------------------------------------------------------------------- the reply */

export type Word = { t: string; start_ms: number; end_ms: number };
export type Segment = {
  id: number;
  text: string;
  start_ms: number;
  end_ms: number;
  /** Per-segment confidence, as the provider reports it. Words have none. */
  avg_logprob: number | null;
  no_speech_prob: number | null;
  compression_ratio: number | null;
  words: Word[];
};
export type Transcription = {
  text: string;
  language: string | null;
  durationMs: number | null;
  segments: Segment[];
};

const ms = (s: unknown): number | null =>
  typeof s === "number" && Number.isFinite(s) && s >= 0 ? Math.round(s * 1000) : null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Reads a `verbose_json` reply. Returns null when it cannot be read as a transcript: a body with no segments array, or a
 * segment with no usable text or times. It never repairs a malformed segment into a plausible one.
 */
export function readTranscription(payload: unknown): Transcription | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (!Array.isArray(p.segments)) return null;

  const segments: Segment[] = [];
  for (const raw of p.segments) {
    if (!raw || typeof raw !== "object") return null;
    const s = raw as Record<string, unknown>;
    const start = ms(s.start);
    const end = ms(s.end);
    if (typeof s.text !== "string" || start === null || end === null || end < start) return null;
    const text = s.text.trim();
    if (!text) continue; // a silent stretch the model labelled with nothing: no line, no invented text
    segments.push({
      id: segments.length,
      text,
      start_ms: start,
      end_ms: end,
      avg_logprob: num(s.avg_logprob),
      no_speech_prob: num(s.no_speech_prob),
      compression_ratio: num(s.compression_ratio),
      words: [],
    });
  }

  // Words come as one flat list; each belongs to the last segment that had started when it did.
  if (Array.isArray(p.words) && segments.length > 0) {
    for (const raw of p.words) {
      if (!raw || typeof raw !== "object") continue;
      const w = raw as Record<string, unknown>;
      const start = ms(w.start);
      const end = ms(w.end);
      if (typeof w.word !== "string" || start === null || end === null) continue;
      let home = segments[0];
      for (const seg of segments) {
        if (seg.start_ms <= start) home = seg;
        else break;
      }
      home.words.push({ t: w.word.trim(), start_ms: start, end_ms: end });
    }
  }

  const joined = segments.map((s) => s.text).join(" ");
  const text = typeof p.text === "string" && p.text.trim() ? p.text.trim() : joined;
  const lastEnd = segments.length ? segments[segments.length - 1].end_ms : null;
  return {
    text,
    language: typeof p.language === "string" && p.language ? p.language : null,
    durationMs: ms(p.duration) ?? lastEnd,
    segments,
  };
}

/** Nothing was said: no usable line, or no letters at all. Reported as such, never as a transcript. */
export function hasSpeech(t: Transcription): boolean {
  return t.segments.length > 0 && /\p{L}/u.test(t.text);
}

/* ---------------------------------------------------------------------------------------------- the title */

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * `noun` is what this source is called (`source-noun.ts` on the app side: audio, video or recording). The model's own words
 * can reach the reader (a chapter's description), so it is told the right one. `transcribe-source` runs for an uploaded
 * audio file today, hence the default; the Record tab, when it exists, passes "recording".
 */
export function titleSystemPrompt(noun: string = "audio") {
  return `You name the ${noun} for the person who made it.

You are given the opening of its transcript. Write a title of at most ${TITLE_MAX_WORDS} words that says what the ${noun} is about, using only what is actually said in it.

Rules:
- Reply with the title alone: no quotation marks, no full stop, no label, no explanation.
- Never write a number or a word like "Untitled".
- If the transcript does not say what the ${noun} is about, reply with exactly NONE.`;
}

/** The transcript's opening, cut at a word boundary. */
export function titleInput(fullText: string): string {
  const text = fullText.replace(/\s+/g, " ").trim();
  if (text.length <= TITLE_INPUT_MAX_CHARS) return text;
  const cut = text.slice(0, TITLE_INPUT_MAX_CHARS);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : cut;
}

/** Worth asking at all: a handful of words has no subject. */
export function worthTitling(fullText: string): boolean {
  return wordCount(fullText) >= TITLE_MIN_TRANSCRIPT_WORDS;
}

/**
 * The model's reply, as a title, or null. The rules are enforced HERE and not trusted to the prompt: non-empty, six
 * words or fewer, not NONE, not a placeholder. A reply that breaks one is rejected, never trimmed down to fit, because a
 * seven-word title cut to six is a guess about what the model meant.
 */
export function cleanTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let t = raw.trim().split(/\r?\n/)[0] ?? "";
  t = t.replace(/^(title\s*:\s*)/i, "").trim();
  t = t.replace(/^["'“”‘’`*#\s]+|["'“”‘’`*\s]+$/g, "");
  t = t.replace(/[.!?:;,\s]+$/, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (!/\p{L}/u.test(t)) return null; // no letters is no title: a stray "{}" or "..." must not become a name
  if (/^none$/i.test(t)) return null;
  if (/\buntitled\b/i.test(t)) return null;
  if (wordCount(t) > TITLE_MAX_WORDS) return null;
  if (t.length > TITLE_MAX_CHARS) return null;
  return t;
}

/* -------------------------------------------------------------------------------------------------- chapters */

export type Chapter = { title: string; start_ms: number; end_ms: number; description: string };

/**
 * The reply ceiling for chapters. It was a flat 4000 and is now a function of how long the recording is
 * (`chapterTokenCeiling`); this is its floor, so a short recording asks for exactly what it always did.
 */
export const MAX_CHAPTER_TOKENS = 4000;
/** What a recording adds to the ceiling per two-minute unit it holds, and the base it grows from. Untuned: see chapterTokenCeiling. */
export const CHAPTER_TOKENS_BASE = 3000;
export const CHAPTER_TOKENS_PER_UNIT = 250;
/**
 * The most a chapters reply may ask for. Not a quality limit: a worker is killed at 150s and the transcript, the title
 * and Groq's call all ran before this one, so a ceiling that took minutes to fill would risk the source never being
 * marked ready. 8000 output tokens is about two minutes at the slow end, and a real reply is far shorter than its ceiling.
 */
export const CHAPTER_TOKENS_CAP = 8000;

/**
 * How many tokens the chapters reply may use, from how many two-minute units the transcript holds (the units the
 * summary and quiz already cut it into: `buildTranscriptUnits`).
 *
 * WHY SCALED AND NOT A BIGGER FLAT NUMBER. The ceiling is per reply and cannot know how long this recording is: a flat
 * figure big enough for two hours wastes nothing (it is a ceiling, not an allocation) but also runs the worker toward its
 * kill for a recording that never needed it, and a flat figure that suits a 40-second clip truncates a 37-minute file.
 * The number of chapters grows with the recording, so the ceiling does too: 37 minutes is 19 units and asks for 7750.
 * The model's hidden reasoning is billed against this ceiling as well (measured at about twofold run to run on the
 * flashcards), which is why the base is generous and not the bare cost of the visible JSON.
 */
export function chapterTokenCeiling(units: number): number {
  const n = Number.isFinite(units) && units > 0 ? Math.floor(units) : 0;
  return Math.min(CHAPTER_TOKENS_CAP, Math.max(MAX_CHAPTER_TOKENS, CHAPTER_TOKENS_BASE + CHAPTER_TOKENS_PER_UNIT * n));
}

/**
 * How far a timestamp the model wrote may sit from a real segment boundary and still be that boundary.
 *
 * WHY 1000 ms. The model is asked to COPY integers, and when it errs it errs in one of two ways: it rounds (to the second
 * at worst, so up to 500 ms off, which is the case this exists for: one value 200 ms out cost a whole 37-minute file its
 * chapters), or it mis-copies a digit, which lands hundreds of milliseconds to seconds or minutes away. A second covers the
 * first with room to spare and is well inside the second kind's usual size; anything farther is a genuine error and still
 * rejects the whole reply. It is also well under a segment (Whisper's run seconds), so the nearest boundary is rarely
 * ambiguous. The worst a snap can do is place a chapter edge less than one second from where the model meant: still a real
 * moment from the transcript, never an invented one.
 */
export const CHAPTER_SNAP_MS = 1000;
/** More transcript than this is not sent: chapters over half a recording would claim to cover all of it. Untuned. */
export const CHAPTERS_INPUT_MAX_CHARS = 250_000;
/** A chapter heading is short; one that is a sentence is the model describing, not naming. Untuned. */
export const CHAPTER_TITLE_MAX_WORDS = 10;
export const CHAPTER_TITLE_MAX_CHARS = 100;
export const CHAPTER_DESCRIPTION_MAX_CHARS = 600;
export const MIN_TRANSCRIPT_WORDS_FOR_CHAPTERS = 60;

/**
 * HOW MANY CHAPTERS to ask for. Sam will react to the count when he sees it, so every number is here and every one is named.
 *
 * A real 37-minute file came back with 17+ chapters: one every two minutes. That is paragraphs, not chapters, and every
 * extra chapter is two more timestamps that can fail. A chapter is a change of subject that runs for several minutes, so the
 * prompt asks for ROUGHLY ONE PER THREE TO FIVE MINUTES: the most is one per 3 minutes, the fewest one per 5.
 *   37 minutes -> 8 to 12 chapters;  6 minutes -> 2 to 3;  2 hours -> 20 (the ceiling).
 * The floors keep a short file from being told to write one chapter (which divides nothing); the ceiling keeps a long one from
 * being asked for fifty. These are asked for and not enforced: a reply with more or fewer is still checked by every other rule
 * and never rejected for its count, because rejecting a whole good reply for being chatty would repeat the failure this fixes.
 */
export const CHAPTER_MINUTES_PER_CHAPTER_MOST = 3;
export const CHAPTER_MINUTES_PER_CHAPTER_FEWEST = 5;
export const CHAPTERS_FEWEST_FLOOR = 2;
export const CHAPTERS_MOST_FLOOR = 3;
export const CHAPTERS_CEILING = 20;

export type ChapterCountRange = { fewest: number; most: number };

/** The number of chapters to ask for, from how long the transcript runs. */
export function chapterCountRange(durationMs: number): ChapterCountRange {
  const minutes = Number.isFinite(durationMs) && durationMs > 0 ? durationMs / 60_000 : 0;
  const most = Math.min(CHAPTERS_CEILING, Math.max(CHAPTERS_MOST_FLOOR, Math.floor(minutes / CHAPTER_MINUTES_PER_CHAPTER_MOST)));
  const fewest = Math.min(most, Math.max(CHAPTERS_FEWEST_FLOOR, Math.ceil(minutes / CHAPTER_MINUTES_PER_CHAPTER_FEWEST)));
  return { fewest, most };
}

export function chaptersSystemPrompt(noun: string = "audio", range?: ChapterCountRange) {
  return `You divide the ${noun} into chapters for the person who made it.

You are given its transcript as numbered lines, each beginning with [start-end] in milliseconds. Group consecutive lines into chapters. For each chapter write:
- title: a heading of at most ${CHAPTER_TITLE_MAX_WORDS} words naming what that stretch is about
- start_ms: the start value copied exactly from the FIRST line of the chapter
- end_ms: the end value copied exactly from the LAST line of the chapter
- description: ONE short sentence (about 25 words) saying what is covered, using only what is actually said

Rules:
- Copy start_ms and end_ms from the lines you were given. Never calculate, round or invent a time.
- Chapters are in order and never overlap.${range ? `
- Write about ${range.fewest === range.most ? range.most : `${range.fewest} to ${range.most}`} chapters. A chapter is a change of subject that runs for several minutes, not a paragraph: fewer, longer chapters are better than many short ones.` : ""}
- Write only what the transcript says. If it does not say what a stretch is about, leave that stretch out.
- Reply with JSON only: {"chapters":[{"title":"","start_ms":0,"end_ms":0,"description":""}]}
- If there is nothing worth dividing, reply {"chapters":[]}.`;
}

/** The segments as the model reads them. Times are the segment's own, so the model has them to copy. */
export function chaptersInput(segments: { text: string; start_ms: number; end_ms: number }[]): string {
  return segments.map((s, i) => `${i + 1}. [${s.start_ms}-${s.end_ms}] ${s.text}`).join("\n");
}

export function worthChaptering(segments: { text: string }[]): boolean {
  const words = segments.reduce((n, s) => n + wordCount(s.text), 0);
  return words >= MIN_TRANSCRIPT_WORDS_FOR_CHAPTERS;
}

/* ---------- tolerant at the edge, strict after it */

/**
 * A chapter edge as milliseconds, or null. A JSON number passes. A string of digits ("1978365", "1978365.0") is the same
 * answer phrased differently and becomes a number. A CLOCK string ("33:05") is refused here and stays a string, so the shape
 * rule refuses it: against a millisecond field it is ambiguous (minutes and seconds? seconds and milliseconds?), and guessing is how
 * a wrong timestamp gets stored. Whatever comes out then goes through the SAME checks as any number: real boundary, tolerance, the
 * two-sided pause rule, order, overlap.
 */
export function asMilliseconds(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && /^\s*\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return null;
}

/** The time fields a chapter may carry under the other obvious names. `start_ms`/`end_ms` win when both are present. */
function timeFields(c: Record<string, unknown>): { start: unknown; end: unknown } {
  return { start: c.start_ms !== undefined ? c.start_ms : c.start, end: c.end_ms !== undefined ? c.end_ms : c.end };
}

/**
 * Field names worth recording when a reply has the wrong shape. A name is the model's own output and can in principle carry
 * words from the recording, so only names from this list are ever recorded; any other is counted ("other=N"), never written.
 */
const KNOWN_FIELD_NAMES = new Set([
  "title", "heading", "name", "description", "summary", "text", "start_ms", "end_ms", "start", "end", "from", "to", "begin",
  "finish", "start_time", "end_time", "timestamp", "time", "start_sec", "end_sec", "seconds", "id", "index",
]);

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** What arrived on a chapter that had the wrong shape: the NAMES present (known ones) and the TYPE of each value. Never a value. */
export function describeShape(item: unknown): string {
  if (!item || typeof item !== "object" || Array.isArray(item)) return `item=${typeOf(item)}`;
  const entries = Object.entries(item as Record<string, unknown>);
  const known = entries.filter(([k]) => KNOWN_FIELD_NAMES.has(k)).map(([k, v]) => `${k}:${typeOf(v)}`);
  const other = entries.length - known.length;
  return `keys=${known.join(",") || "none"}${other > 0 ? ` other=${other}` : ""}`;
}

/** Why a chapters reply was refused. Distinguished where each rule is decided, so a failure says which one bit. */
export type ChapterRejection =
  | "not_an_object"
  | "no_chapters_list"
  | "bad_shape"
  | "title_invalid"
  | "description_invalid"
  | "start_not_near_a_segment_start"
  | "end_not_near_a_segment_end"
  | "end_before_start"
  | "out_of_order"
  | "overlapping";

export type ChapterInspection = {
  chapters: Chapter[] | null;
  /** Null when the reply was accepted. */
  reason: ChapterRejection | null;
  /** Counts and numbers only, never a title or a description: those can quote the recording. */
  detail: string | null;
  /** How many of the model's timestamps were snapped to a real boundary, and the farthest one moved. */
  snapped: number;
  maxSnapMs: number;
  /** How many edges the model wrote from the other side of a pause (see inspectChapters). */
  otherSide: number;
};

/**
 * A moment a chapter edge may name. `match` is the number the model may write; `resolved` is the transcript's own number it
 * is stored as. For a boundary written the way the transcript has it they are equal (`direct`). Across a pause there are two
 * honest descriptions of one boundary (see inspectChapters), and the second resolves to the other side of the pause.
 */
type Boundary = { match: number; resolved: number; direct: boolean };

/** The boundary whose `match` is nearest `value`, if within `tolerance`. A tie keeps the first, which is the direct encoding (pushed first; a tie of the two encodings resolves to the same number anyway). */
function nearest(candidates: Boundary[], value: number, tolerance: number): { resolved: number; match: number; off: number; direct: boolean } | null {
  let best: Boundary | null = null;
  let bestOff = Infinity;
  for (const c of candidates) {
    const off = Math.abs(c.match - value);
    if (off < bestOff) {
      best = c;
      bestOff = off;
    }
  }
  if (best === null || bestOff > tolerance) return null;
  return { resolved: best.resolved, match: best.match, off: bestOff, direct: best.direct };
}

/**
 * The model's reply as chapters, with the reason when it cannot be trusted.
 *
 * THE PRINCIPLE, which snapping does not change: a chapter always begins at a real segment start and ends at a real
 * segment end, and no timestamp is ever invented. A value within CHAPTER_SNAP_MS of a real boundary IS that boundary,
 * misread; it snaps to it, and what is stored is the transcript's own number. A value outside the tolerance is a genuine
 * error and still rejects the whole reply. Order and overlap are checked AFTER snapping, on the real boundaries.
 *
 * One chapter that breaks a rule rejects the whole reply, never trimmed and never repaired beyond the snap: a list half of
 * which the reader cannot trust is worse than the honest empty tab. `[]` is a valid answer ("nothing worth dividing").
 */
export function inspectChapters(
  raw: unknown,
  segments: { start_ms: number; end_ms: number }[],
): ChapterInspection {
  let snapped = 0;
  let maxSnapMs = 0;
  let otherSide = 0;
  const refuse = (reason: ChapterRejection, detail: string | null = null): ChapterInspection => ({
    chapters: null, reason, detail, snapped, maxSnapMs, otherSide,
  });
  if (!raw || typeof raw !== "object") return refuse("not_an_object");
  const list = (raw as Record<string, unknown>).chapters;
  if (!Array.isArray(list)) return refuse("no_chapters_list");
  // The segments in time order, so "the one before" and "the one after" mean what they say.
  const ordered = [...segments].sort((x, y) => x.start_ms - y.start_ms);
  const starts: Boundary[] = [];
  const ends: Boundary[] = [];
  ordered.forEach((seg, k) => {
    starts.push({ match: seg.start_ms, resolved: seg.start_ms, direct: true });
    ends.push({ match: seg.end_ms, resolved: seg.end_ms, direct: true });
    // A pause between two segments is ONE boundary with two honest descriptions: where the speech before it stopped, and
    // where the speech after it began. A chapter may end at either (it ends at the earlier, the transcript's own end), and
    // begin at either (it begins at the later, the transcript's own start). Nothing is invented: both resolve to a real
    // number from the transcript, and the tolerance around each is the same one.
    const next = ordered[k + 1];
    if (next) {
      starts.push({ match: seg.end_ms, resolved: next.start_ms, direct: false });
      ends.push({ match: next.start_ms, resolved: seg.end_ms, direct: false });
    }
  });
  const out: Chapter[] = [];
  let previousEnd = -1;
  let previousStart = -1;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== "object") return refuse("bad_shape", `chapter=${i + 1} ${describeShape(item)}`);
    const c = item as Record<string, unknown>;
    if (typeof c.title !== "string" || typeof c.description !== "string") return refuse("bad_shape", `chapter=${i + 1} text_fields ${describeShape(c)}`);
    const raw_ = timeFields(c);
    const startRaw = asMilliseconds(raw_.start);
    const endRaw = asMilliseconds(raw_.end);
    if (startRaw === null || endRaw === null) return refuse("bad_shape", `chapter=${i + 1} time_fields ${describeShape(c)}`);
    const title = c.title.replace(/\s+/g, " ").trim();
    const description = c.description.replace(/\s+/g, " ").trim();
    if (!title || !/\p{L}/u.test(title) || wordCount(title) > CHAPTER_TITLE_MAX_WORDS || title.length > CHAPTER_TITLE_MAX_CHARS) {
      return refuse("title_invalid", `chapter=${i + 1} words=${wordCount(title)} chars=${title.length}`);
    }
    if (!description || description.length > CHAPTER_DESCRIPTION_MAX_CHARS) {
      return refuse("description_invalid", `chapter=${i + 1} chars=${description.length}`);
    }
    const start = nearest(starts, startRaw, CHAPTER_SNAP_MS);
    if (!start) {
      const near = nearest(starts, startRaw, Infinity);
      return refuse("start_not_near_a_segment_start", `chapter=${i + 1} value=${startRaw} nearest=${near?.match ?? "none"} off_ms=${near?.off ?? "none"}`);
    }
    const end = nearest(ends, endRaw, CHAPTER_SNAP_MS);
    if (!end) {
      const near = nearest(ends, endRaw, Infinity);
      return refuse("end_not_near_a_segment_end", `chapter=${i + 1} value=${endRaw} nearest=${near?.match ?? "none"} off_ms=${near?.off ?? "none"}`);
    }
    for (const edge of [start, end]) {
      if (edge.off > 0) {
        snapped += 1;
        maxSnapMs = Math.max(maxSnapMs, edge.off);
      }
      // Counted apart from the tolerance: this is not a near miss, it is the other side of a pause.
      if (!edge.direct && edge.resolved !== edge.match) otherSide += 1;
    }
    const startMs = start.resolved;
    const endMs = end.resolved;
    if (endMs < startMs) return refuse("end_before_start", `chapter=${i + 1} start=${startMs} end=${endMs}`);
    // Before the previous chapter began is out of order; after it began but before it ended is an overlap.
    if (startMs < previousStart) return refuse("out_of_order", `chapter=${i + 1} start=${startMs} previous_start=${previousStart}`);
    if (startMs < previousEnd) return refuse("overlapping", `chapter=${i + 1} start=${startMs} previous_end=${previousEnd}`);
    previousStart = startMs;
    previousEnd = endMs;
    out.push({ title, start_ms: startMs, end_ms: endMs, description });
  }
  return { chapters: out, reason: null, detail: null, snapped, maxSnapMs, otherSide };
}

/** The accepted chapters, or null. Kept for callers that do not need the reason. */
export function readChapters(
  raw: unknown,
  segments: { start_ms: number; end_ms: number }[],
): Chapter[] | null {
  return inspectChapters(raw, segments).chapters;
}


/* ---------- one retry, with the reason */

/** What each rule that can bite means for the model, in words it can act on. Numbers go in `detail`, never words from the recording. */
const REJECTION_ADVICE: Record<string, string> = {
  unparseable: "The reply was not a single JSON object.",
  not_an_object: "The reply was not a JSON object.",
  no_chapters_list: 'The reply had no "chapters" list.',
  bad_shape: "A chapter was missing a field or had one of the wrong type. Every chapter needs title and description as text, and start_ms and end_ms as JSON NUMBERS of milliseconds copied from the lines (not strings, not clock times like 33:05).",
  title_invalid: "A title was empty, had no letters, or was too long.",
  description_invalid: "A description was empty or too long.",
  start_not_near_a_segment_start: "A start_ms was not within a second of the start of any line. Copy it from the first line of the chapter.",
  end_not_near_a_segment_end: "An end_ms was not within a second of the end of any line. Copy it from the last line of the chapter.",
  end_before_start: "A chapter ended before it started.",
  out_of_order: "Chapters were not in order.",
  overlapping: "Two chapters overlapped.",
};

/** The most of its own earlier reply the model is shown again. Far above any real reply; a bound, not a tuning. */
export const CHAPTERS_RETRY_ECHO_MAX_CHARS = 16_000;

/**
 * The second ask. The transcript again, the model's own refused reply, and the rule that bit with the offending numbers (the
 * same numbers-only text that goes into `chapters_detail`). One retry only, decided by the caller.
 */
export function chaptersRetryInput(input: string, previousReply: string, reason: string, detail: string | null): string {
  const advice = REJECTION_ADVICE[reason] ?? "The reply could not be used.";
  return `${input}

---
Your previous reply was refused, so none of it was used.

Your previous reply:
${previousReply.slice(0, CHAPTERS_RETRY_ECHO_MAX_CHARS)}

Why it was refused (${reason}${detail ? `; ${detail}` : ""}): ${advice}

Reply again with the complete corrected JSON, in the same format, using only start and end values copied from the lines above.`;
}

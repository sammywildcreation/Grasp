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

You are given its transcript as numbered lines, each beginning with its line number in square brackets, like [12]. Group consecutive lines into chapters. For each chapter write:
- title: a heading of at most ${CHAPTER_TITLE_MAX_WORDS} words naming what that stretch is about
- first_line: the number of the FIRST line of the chapter
- last_line: the number of the LAST line of the chapter
- description: ONE short sentence (about 25 words) saying what is covered, using only what is actually said

Rules:
- first_line and last_line are line numbers, whole numbers taken from the brackets. Never write a time.
- Chapters are in order and never overlap: a chapter's first_line comes after the previous chapter's last_line.${range ? `
- Write about ${range.fewest === range.most ? range.most : `${range.fewest} to ${range.most}`} chapters. A chapter is a change of subject that runs for several minutes, not a paragraph: fewer, longer chapters are better than many short ones.` : ""}
- Write only what the transcript says. If it does not say what a stretch is about, leave that stretch out.
- Reply with JSON only: {"chapters":[{"title":"","first_line":1,"last_line":1,"description":""}]}
- If there is nothing worth dividing, reply {"chapters":[]}.`;
}

/**
 * The segments as the model reads them: a line number and the words, and NO time. The model never sees a timestamp and so
 * cannot copy one wrongly; a chapter's times come from the lines it names, out of our own data (`inspectChapters`).
 * The number is the segment's position in the array given, which is the same array `inspectChapters` is given.
 */
export function chaptersInput(segments: { text: string }[]): string {
  return segments.map((s, i) => `[${i + 1}] ${s.text}`).join("\n");
}

export function worthChaptering(segments: { text: string }[]): boolean {
  const words = segments.reduce((n, s) => n + wordCount(s.text), 0);
  return words >= MIN_TRANSCRIPT_WORDS_FOR_CHAPTERS;
}

/* ---------- the model names lines; we own the times */

/**
 * Field names worth recording when a reply has the wrong shape. A name is the model's own output and can in principle carry
 * words from the recording, so only names from this list are ever recorded; any other is counted ("other=N"), never written.
 * The time names stay on the list on purpose: a model that goes back to writing times is exactly what this should show.
 */
const KNOWN_FIELD_NAMES = new Set([
  "title", "heading", "name", "description", "summary", "text", "first_line", "last_line", "line", "lines", "start_ms",
  "end_ms", "start", "end", "from", "to", "begin", "finish", "start_time", "end_time", "timestamp", "time", "id", "index",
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
  | "line_out_of_range"
  | "first_after_last"
  | "out_of_order"
  | "overlapping";

export type ChapterInspection = {
  chapters: Chapter[] | null;
  /** Null when the reply was accepted. */
  reason: ChapterRejection | null;
  /** Counts and numbers only, never a title or a description: those can quote the recording. */
  detail: string | null;
};

/** A line number is a JSON whole number. Anything else, strings included ("1"), is not one; there is no coercion. */
const isLineNumber = (v: unknown): v is number => Number.isInteger(v);

/**
 * The model's reply as chapters, with the reason when it cannot be trusted.
 *
 * THE CONTRACT, the same one citations follow: the model names a place by an identifier we gave it (a line number), and code
 * maps that to the location from our own data. A chapter's `start_ms` is the start of its first line's segment and its
 * `end_ms` the end of its last line's segment, so a wrong timestamp is not something we catch: it cannot be produced. What is
 * left to validate is only that the lines exist, that first <= last, and that chapters are in order and do not overlap.
 *
 * `segments` must be the array `chaptersInput` numbered (line N is `segments[N - 1]`).
 *
 * One chapter that breaks a rule rejects the whole reply, never trimmed and never repaired: a list half of which the reader
 * cannot trust is worse than the honest empty tab. `[]` is a valid answer ("nothing worth dividing").
 */
export function inspectChapters(
  raw: unknown,
  segments: { start_ms: number; end_ms: number }[],
): ChapterInspection {
  const refuse = (reason: ChapterRejection, detail: string | null = null): ChapterInspection => ({ chapters: null, reason, detail });
  if (!raw || typeof raw !== "object") return refuse("not_an_object");
  const list = (raw as Record<string, unknown>).chapters;
  if (!Array.isArray(list)) return refuse("no_chapters_list");
  const lines = segments.length;
  const out: Chapter[] = [];
  let previousFirst = 0;
  let previousLast = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== "object") return refuse("bad_shape", `chapter=${i + 1} ${describeShape(item)}`);
    const c = item as Record<string, unknown>;
    if (typeof c.title !== "string" || typeof c.description !== "string") return refuse("bad_shape", `chapter=${i + 1} text_fields ${describeShape(c)}`);
    const first = c.first_line;
    const last = c.last_line;
    if (!isLineNumber(first) || !isLineNumber(last)) {
      return refuse("bad_shape", `chapter=${i + 1} line_fields ${describeShape(c)}`);
    }
    const title = c.title.replace(/\s+/g, " ").trim();
    const description = c.description.replace(/\s+/g, " ").trim();
    if (!title || !/\p{L}/u.test(title) || wordCount(title) > CHAPTER_TITLE_MAX_WORDS || title.length > CHAPTER_TITLE_MAX_CHARS) {
      return refuse("title_invalid", `chapter=${i + 1} words=${wordCount(title)} chars=${title.length}`);
    }
    if (!description || description.length > CHAPTER_DESCRIPTION_MAX_CHARS) {
      return refuse("description_invalid", `chapter=${i + 1} chars=${description.length}`);
    }
    if (first < 1 || first > lines || last < 1 || last > lines) {
      return refuse("line_out_of_range", `chapter=${i + 1} first_line=${first} last_line=${last} lines=${lines}`);
    }
    if (last < first) return refuse("first_after_last", `chapter=${i + 1} first_line=${first} last_line=${last}`);
    // Before the previous chapter began is out of order; after it began but not past its end is an overlap.
    if (first < previousFirst) return refuse("out_of_order", `chapter=${i + 1} first_line=${first} previous_first_line=${previousFirst}`);
    if (first <= previousLast) return refuse("overlapping", `chapter=${i + 1} first_line=${first} previous_last_line=${previousLast}`);
    previousFirst = first;
    previousLast = last;
    out.push({ title, start_ms: segments[first - 1].start_ms, end_ms: segments[last - 1].end_ms, description });
  }
  return { chapters: out, reason: null, detail: null };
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
  bad_shape: "A chapter was missing a field or had one of the wrong type. Every chapter needs title and description as text, and first_line and last_line as whole JSON numbers (line numbers, not times).",
  title_invalid: "A title was empty, had no letters, or was too long.",
  description_invalid: "A description was empty or too long.",
  line_out_of_range: "A first_line or last_line was not the number of any line. Use only the numbers in the brackets.",
  first_after_last: "A chapter's last_line came before its first_line.",
  out_of_order: "Chapters were not in order.",
  overlapping: "Two chapters overlapped: a chapter's first_line must come after the previous chapter's last_line.",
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

Reply again with the complete corrected JSON, in the same format, using only line numbers from the lines above.`;
}

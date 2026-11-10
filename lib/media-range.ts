/**
 * The range a reader picks on an audio source ("Select Part"; AUDIO-VIDEO-UI.md section 2.6): two times, both required, that SCOPE
 * GENERATION and nothing else. The file is not cut, nothing is re-encoded, no source is made, and the chapters and the transcript stay
 * whole. This is the maths and the rules of choosing it; the screen and the database both lean on it, so the screen cannot offer a
 * range the database refuses and the database cannot hold one the screen would not.
 *
 * Times are whole milliseconds and are chosen in whole seconds (the fields say mm:ss, and the handles snap to the second).
 */

export type MediaRange = { startMs: number; endMs: number };

/** A range is at least this long: "to" must be after "from", and a second is the grain the fields can say. */
export const MIN_RANGE_MS = 1000;

/**
 * A time as a reader types it: `m:ss`, `mm:ss` or `h:mm:ss`. Seconds are below 60, and so are minutes once there are hours.
 * Anything else is NOT guessed at, so a bare "90" is not 90 seconds (it could as well be 90 minutes): null, and the field says so.
 */
export function parseRangeTime(text: string): number | null {
  const m = text.trim().match(/^(?:(\d{1,3}):)?(\d{1,3}):(\d{2})$/);
  if (!m) return null;
  const hours = m[1] === undefined ? 0 : Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = Number(m[3]);
  if (seconds > 59) return null;
  if (m[1] !== undefined && minutes > 59) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

/** A time as the fields show it: `0:20`, `12:05`, `1:02:09`, rounded down to the second, as a clock does. */
export function formatRangeTime(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export type RangeProblem = "not_whole" | "negative" | "to_not_after_from" | "outside";

export type RangeCheck = { ok: true; range: MediaRange } | { ok: false; problem: RangeProblem };

/**
 * Can this range be applied to a file of this length? `durationMs` is the source's own length; unknown (null) is never "fine":
 * a range on a file whose length is not known cannot be checked to lie inside it, so it is `outside`.
 */
export function checkRange(startMs: number, endMs: number, durationMs: number | null): RangeCheck {
  if (!Number.isInteger(startMs) || !Number.isInteger(endMs)) return { ok: false, problem: "not_whole" };
  if (startMs < 0 || endMs < 0) return { ok: false, problem: "negative" };
  if (endMs <= startMs) return { ok: false, problem: "to_not_after_from" };
  if (durationMs === null || !Number.isFinite(durationMs) || endMs > durationMs) return { ok: false, problem: "outside" };
  return { ok: true, range: { startMs, endMs } };
}

/* ---------------------------------------------------------------------------- the draft: fields and handles in step */

/**
 * What the fields and the handles share. The TEXT is what the reader typed (it may be half a time); the MS are the last times that
 * were valid, which is where the handles stand. Typing moves the handles whenever the text is a time; dragging rewrites the text. Neither
 * ever leaves the other behind, because there is only this one thing.
 */
export type RangeDraft = { fromText: string; toText: string; fromMs: number; toMs: number };

export const draftOf = (range: MediaRange): RangeDraft => ({
  fromText: formatRangeTime(range.startMs),
  toText: formatRangeTime(range.endMs),
  fromMs: range.startMs,
  toMs: range.endMs,
});

/** The whole file, where a range starts when Select Part is chosen: both handles at the ends, narrowed from there. */
export const fullDraft = (durationMs: number): RangeDraft => draftOf({ startMs: 0, endMs: Math.max(0, Math.floor(durationMs / 1000) * 1000) });

/** The reader typed in a field. A text that is a time moves its handle; one that is not leaves the handle where it was. */
export function typed(draft: RangeDraft, field: "from" | "to", text: string): RangeDraft {
  const ms = parseRangeTime(text);
  if (field === "from") return { ...draft, fromText: text, fromMs: ms ?? draft.fromMs };
  return { ...draft, toText: text, toMs: ms ?? draft.toMs };
}

/**
 * The reader dragged (or nudged) a handle to `ms`. It snaps to the second, may not leave the file, and may not cross the other
 * handle (a second is the least a range can be), and it rewrites its field to say where it now is.
 */
export function dragged(draft: RangeDraft, handle: "from" | "to", ms: number, durationMs: number): RangeDraft {
  const whole = Math.round(ms / 1000) * 1000;
  const end = Math.max(0, Math.floor(durationMs / 1000) * 1000);
  if (handle === "from") {
    const next = Math.min(Math.max(0, whole), Math.max(0, Math.min(draft.toMs, end) - MIN_RANGE_MS));
    return { ...draft, fromMs: next, fromText: formatRangeTime(next) };
  }
  const next = Math.max(Math.min(end, whole), Math.min(draft.fromMs + MIN_RANGE_MS, end));
  return { ...draft, toMs: next, toText: formatRangeTime(next) };
}

/** A field left with half a time in it goes back to saying where its handle is. */
export function settled(draft: RangeDraft, field: "from" | "to"): RangeDraft {
  return field === "from"
    ? { ...draft, fromText: formatRangeTime(draft.fromMs) }
    : { ...draft, toText: formatRangeTime(draft.toMs) };
}

export type DraftState =
  | { kind: "ready"; range: MediaRange }
  | { kind: "incomplete" }
  | { kind: "invalid"; problem: RangeProblem };

/** Is there something to apply? Both fields must BE times (a half-typed one is not), and the pair must be a range inside the file. */
export function draftState(draft: RangeDraft, durationMs: number | null): DraftState {
  const from = parseRangeTime(draft.fromText);
  const to = parseRangeTime(draft.toText);
  if (from === null || to === null) return { kind: "incomplete" };
  const checked = checkRange(from, to, durationMs);
  return checked.ok ? { kind: "ready", range: checked.range } : { kind: "invalid", problem: checked.problem };
}

export const sameRange = (a: MediaRange | null, b: MediaRange | null): boolean =>
  a === null || b === null ? a === b : a.startMs === b.startMs && a.endMs === b.endMs;

/** The range as the database holds it: two nullable columns that are both set or both null. */
export function rangeFromColumns(start: unknown, end: unknown): MediaRange | null {
  return typeof start === "number" && typeof end === "number" && Number.isInteger(start) && Number.isInteger(end) && end > start && start >= 0
    ? { startMs: start, endMs: end }
    : null;
}

/** Where a time stands along a track, as a fraction of its length, clamped to the track. */
export const fractionOf = (ms: number, spanMs: number): number => (spanMs > 0 ? Math.min(1, Math.max(0, ms / spanMs)) : 0);

/** The time under a pointer that is `x` pixels along a track `width` pixels wide. */
export const timeAt = (x: number, width: number, spanMs: number): number => (width > 0 ? Math.min(spanMs, Math.max(0, (x / width) * spanMs)) : 0);

/** What a reader is told when a range cannot be applied. MINE, flagged: none was drawn. Named for the source's own noun. */
export function rangeProblemLine(problem: RangeProblem, noun: string): string {
  if (problem === "outside") return `That reaches past the end of the ${noun}.`;
  if (problem === "to_not_after_from") return "To has to be after From.";
  return "Use a time like 1:30.";
}

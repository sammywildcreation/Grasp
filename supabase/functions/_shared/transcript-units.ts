/**
 * A recording read as numbered units, so the summary's existing machinery can run on it unchanged.
 *
 * WHY THIS EXISTS, AND WHY IT IS SHAPED THIS WAY. `citations.ts`, `slots.ts`, the chunker and the summary's coverage
 * logic take "pages" and hand back chunks that remember which page they came from. They do not care what a page means.
 * Summary, quiz and flashcards are verified on real documents and depend on that code, so for a recording we do not
 * touch it: the transcript is cut into units of about two minutes, the units are passed in as pages, and the machinery
 * behaves exactly as it does for a document.
 *
 * The cost of that choice is a lie inside the generation step: the field called `page` holds a UNIT NUMBER. It must
 * never leave that step. Everything here is named for what it really is (unit, transcript, recording), and the adapter
 * in `transcript-store.ts` translates a unit number into the time range it stands for before anything is written, so a
 * unit number is never persisted and a reader is never shown a page number for a recording.
 *
 * Units are DERIVED, never stored: a pure function of `transcripts.segments` and one window constant. Nothing here
 * writes a row, and nothing touches `source_pages` (rows there would tell the reader, the page count and the document
 * path that a recording has pages).
 */

/**
 * How long a unit is, about. The one place the number is written, as RUNNING_WINDOW_MS is.
 *
 * Changing it is safe for what is already written: a saved summary carries real times, not unit numbers, so no existing
 * citation moves. It only changes how a run cuts the transcript from then on. Untuned: two minutes is the brief's figure.
 */
export const TRANSCRIPT_UNIT_WINDOW_MS = 120_000;

/**
 * Does a source of this kind have a transcript and times, so that it is generated from as units rather than pages? Audio, video and a RECORDING all
 * do, and are the same to every generator: a video is audio with a picture (the picture never reaches this code), and a recording is audio the reader
 * made here. The one place the question is asked, so the gates in the four functions that ask it cannot disagree (video, 10 Nov 2026: they used to say
 * `=== "audio"`). "recording" joined here on 11 Nov 2026, when the Record tab was built, and here and nowhere else, as this comment promised.
 */
export const isTimedMedia = (kind: string | null | undefined): boolean => kind === "audio" || kind === "video" || kind === "recording"; // one place

/**
 * A trailing unit shorter than this is folded into the one before it, so a recording that ends a few seconds past a
 * boundary does not get a unit of one sentence that the coverage sweep would then have to ask about on its own.
 * A quarter of the window; untuned.
 */
export const TRANSCRIPT_UNIT_MIN_TAIL_MS = TRANSCRIPT_UNIT_WINDOW_MS / 4;

export type TranscriptSegment = { text: string; start_ms: number; end_ms: number };

/**
 * A RANGE THE READER PICKED ("Select Part", `sources.range_start_ms` / `range_end_ms`): generate from THAT STRETCH ONLY (10 Nov 2026).
 * It scopes generation and nothing else: the file is not cut and the chapters and transcript stay whole. This is the whole mechanism:
 * the segments are filtered to the range BEFORE units are built from them, so units, chunks, slots, coverage and citations downstream
 * run on what remains and cannot tell the difference.
 */
export type TimeScope = { startMs: number; endMs: number };

/**
 * How far past a range's edge a segment may reach and still be IN, in ms.
 *
 * THE RULE FOR A SEGMENT ON THE BOUNDARY, stated once: **a segment is in only if it lies WHOLLY inside the range, give or take
 * RANGE_SLACK_MS at each edge. It is never cut in half.** Why this and not "any overlap" or "more than half in": the reader picks to the
 * second and a speech-to-text segment ends between seconds, so the common straddler is a segment that ends a fraction of a second past
 * "To" or starts a fraction before "From", and that one is IN, whole. A segment that reaches more than the slack past an edge is OUT, whole,
 * so a citation is never somewhere the reader did not select: every unit built from what is in lies inside the range by at most this much.
 * The cost, said plainly: a segment straddling an edge by more than the slack is left out even if most of it was inside, so a pick can lose
 * up to one segment at each end. Untuned: a second and a half is the brief's "a second or two".
 */
export const RANGE_SLACK_MS = 1500;

/** Is this segment in the range? No range: everything is. */
export function inScope(seg: { start_ms: number; end_ms: number }, scope: TimeScope | null): boolean {
  if (scope === null) return true;
  return seg.start_ms >= scope.startMs - RANGE_SLACK_MS && seg.end_ms <= scope.endMs + RANGE_SLACK_MS;
}

/** The range as `sources` holds it: two nullable integers, both set and sane, or none. Mirrors `rangeFromColumns` in `lib/media-range.ts` (a function bundles only its own directory). */
export function scopeFromColumns(start: unknown, end: unknown): TimeScope | null {
  return typeof start === "number" && typeof end === "number" && Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start
    ? { startMs: start, endMs: end }
    : null;
}

export const sameScope = (a: TimeScope | null, b: TimeScope | null): boolean =>
  a === null || b === null ? a === b : a.startMs === b.startMs && a.endMs === b.endMs;

/** One unit. `n` is the number the summary machinery calls a page. Starts at 1. */
export type TranscriptUnit = { n: number; start_ms: number; end_ms: number; text: string };

/** What a saved summary section cites for a recording: the stretch of audio it came from. Never a unit number. */
export type TimeRangeCite = { start_ms: number; end_ms: number };

function usable(s: unknown): s is TranscriptSegment {
  if (!s || typeof s !== "object") return false;
  const { text, start_ms, end_ms } = s as Record<string, unknown>;
  return (
    typeof text === "string" &&
    text.trim().length > 0 &&
    typeof start_ms === "number" &&
    typeof end_ms === "number" &&
    Number.isFinite(start_ms) &&
    Number.isFinite(end_ms) &&
    start_ms >= 0 &&
    end_ms >= start_ms
  );
}

/**
 * Cuts a transcript into units of about `windowMs`, each built from WHOLE segments: a segment is never split, so no
 * sentence is cut. A segment longer than the window is a unit of its own. Segments with no text are skipped (they carry
 * no words to cite), and so is anything that begins after the recording ended when the duration is known.
 *
 * Deterministic: the same segments and window give the same units in the same order with the same numbers, every run.
 * Every unit's range lies inside the recording: `end_ms` is clamped to `durationMs` when it is known.
 */
export function buildTranscriptUnits(
  segments: unknown,
  opts: { durationMs?: number | null; windowMs?: number; range?: TimeScope | null } = {},
): TranscriptUnit[] {
  const windowMs = opts.windowMs ?? TRANSCRIPT_UNIT_WINDOW_MS;
  const duration =
    typeof opts.durationMs === "number" && Number.isFinite(opts.durationMs) && opts.durationMs > 0
      ? opts.durationMs
      : null;

  const list = (Array.isArray(segments) ? segments : [])
    .filter(usable)
    .filter((s) => duration === null || s.start_ms < duration)
    // A range keeps whole segments only (`inScope`); no range keeps all of them, exactly as before.
    .filter((s) => inScope(s, opts.range ?? null))
    .map((s, i) => ({ s, i }))
    // Ordered by time, ties kept in the order given, so a transcript saved out of order still cuts the same way.
    .sort((a, b) => a.s.start_ms - b.s.start_ms || a.i - b.i)
    .map(({ s }) => ({
      text: s.text.trim(),
      start_ms: s.start_ms,
      end_ms: duration === null ? s.end_ms : Math.min(s.end_ms, duration),
    }));

  const cut: Array<{ start_ms: number; end_ms: number; parts: string[] }> = [];
  for (const seg of list) {
    const open = cut[cut.length - 1];
    if (open && seg.end_ms - open.start_ms <= windowMs) {
      open.parts.push(seg.text);
      open.end_ms = Math.max(open.end_ms, seg.end_ms);
    } else {
      cut.push({ start_ms: seg.start_ms, end_ms: seg.end_ms, parts: [seg.text] });
    }
  }

  const last = cut[cut.length - 1];
  const before = cut[cut.length - 2];
  if (last && before && last.end_ms - last.start_ms < TRANSCRIPT_UNIT_MIN_TAIL_MS) {
    before.parts.push(...last.parts);
    before.end_ms = Math.max(before.end_ms, last.end_ms);
    cut.pop();
  }

  return cut.map((u, i) => ({ n: i + 1, start_ms: u.start_ms, end_ms: u.end_ms, text: u.parts.join(" ") }));
}

/** The shape the summary machinery reads. The `page` here is a unit number, and this is the only place that says so. */
export function unitsAsPages(units: TranscriptUnit[]): Array<{ page: number; text: string }> {
  return units.map((u) => ({ page: u.n, text: u.text }));
}

/** The stretch of audio a unit number stands for, or null if there is no such unit. */
export function unitTimeRange(units: TranscriptUnit[], n: unknown): TimeRangeCite | null {
  const u = typeof n === "number" ? units.find((x) => x.n === n) : undefined;
  return u ? { start_ms: u.start_ms, end_ms: u.end_ms } : null;
}

/**
 * The unit a stored time range belongs to, so the glue's own reads (coverage, prune, order) can be answered in the
 * units it counts in. By the unit that contains the range's start, which survives a changed window: a range written
 * under an older window still lands in the unit that now holds its start. Falls back to the nearest start, never to
 * nothing, so a read can always be answered.
 */
export function unitOfTimeRange(units: TranscriptUnit[], cite: unknown): number | null {
  if (units.length === 0 || !cite || typeof cite !== "object") return null;
  const start = (cite as Record<string, unknown>).start_ms;
  if (typeof start !== "number" || !Number.isFinite(start)) return null;
  const holding = units.find((u) => start >= u.start_ms && start < u.end_ms);
  if (holding) return holding.n;
  let best = units[0];
  for (const u of units) if (Math.abs(u.start_ms - start) < Math.abs(best.start_ms - start)) best = u;
  return best.n;
}

/** m:ss, or h:mm:ss from an hour. Kept here because an Edge Function bundles only its own directory. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

/** "4:00–6:00, 8:00–10:00": the units' stretches, for a message that must not carry a unit number. */
export function describeUnitTimes(units: TranscriptUnit[], numbers: number[]): string {
  return numbers
    .map((n) => units.find((u) => u.n === n))
    .filter((u): u is TranscriptUnit => !!u)
    .map((u) => `${clock(u.start_ms)}–${clock(u.end_ms)}`)
    .join(", ");
}

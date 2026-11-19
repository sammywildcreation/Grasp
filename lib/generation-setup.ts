/**
 * What the setup forms decide, as plain functions — shared by the quiz and the
 * flashcards.
 *
 * Moved out of `quiz-setup.ts` (6 Oct 2026) so a second form does not grow its own
 * copy of rules that are silently wrong when they drift: which counts are offered,
 * what a topic is, when Generate may be pressed, what the server's refusals mean.
 * Nothing here renders anything, so all of it is tested without a browser — and the
 * quiz's tests still import from here, which is what proves the move did not unbind
 * them.
 */
import type { IndexEntry } from "./outline";
import type { MediaNoun } from "./source-noun";
import { formatRangeTime, type MediaRange } from "./media-range";

/** Sam's ruling, 3 Oct 2026: counts are 5, 10, 15 or 20 (a quiz and a deck alike). */
export const GENERATION_COUNTS = [5, 10, 15, 20] as const;
export const MIN_COUNT = GENERATION_COUNTS[0];

/**
 * The shape both generators take (`parseScope` in `_shared/quiz-request.ts` and
 * `_shared/flashcard-request.ts`, which are copies of one another).
 */
export type GenerationScope =
  | { kind: "document" }
  | { kind: "section"; title: string; from_page: number; to_page: number };

export type TopicOption = {
  id: string;
  label: string;
  scope: GenerationScope;
  /**
   * Set when the source has a PART picked ("Select Part"): the stretch as a stable key. The generator reads the part from the source
   * itself, so this does not change what is sent; it changes what the picker SAYS and when the capacity is asked again (a different
   * part carries a different number of questions).
   */
  rangeKey?: string;
};

/**
 * Timed media's only scope, in its own noun: "The whole audio", "The whole video", "The whole recording" (one shape, not a
 * different phrasing per kind; Sam, 7 Nov 2026). Same id and scope as the document's (the server knows one whole-source
 * scope). Chapters as scope options are not ruled, and media has no pages or headings to list, so there is nothing else
 * here and nothing builds more. COPY IS MINE, flagged.
 */
export function mediaTopics(noun: MediaNoun, range: MediaRange | null = null): TopicOption[] {
  // With a part picked, the picker names the STRETCH instead, so the picker and the range can never disagree about what is being
  // generated from (10 Nov 2026). Same id and scope: the server reads the part from the source. COPY IS MINE, flagged.
  if (range) {
    return [
      {
        id: "document",
        label: `The part from ${formatRangeTime(range.startMs)} to ${formatRangeTime(range.endMs)}`,
        scope: { kind: "document" },
        rangeKey: `${range.startMs}-${range.endMs}`,
      },
    ];
  }
  return [{ id: "document", label: `The whole ${noun}`, scope: { kind: "document" } }];
}

/** Is this topic list the one for a source with a part picked? */
export const hasPart = (topics: TopicOption[]): boolean => topics.some((t) => t.rangeKey !== undefined);

export const THIS_DOCUMENT: TopicOption = {
  id: "document",
  label: "This document",
  scope: { kind: "document" },
};

/**
 * "This document", then the document's own sections.
 *
 * A quiz or a deck is an activity of ONE source, so this scopes within it; there is no
 * "All documents". Sections come from the same index the reader shows — the
 * PDF's bookmarks, or headings found in the text — and nothing else: with
 * neither, the only topic is the whole document, rather than a list invented
 * from page numbers.
 *
 * A section runs from its own page to the page before the next entry at the
 * same or a shallower level, and the last one runs to the end. Entries nested
 * deeper are folded into their parent, so a long outline offers its chapters
 * and not every sub-heading. Two entries that start on the same page leave no
 * page range of their own for the first, so it is dropped rather than given a
 * range that belongs to its neighbour.
 */
export function topicOptions(
  entries: IndexEntry[],
  pageCount: number | null,
): TopicOption[] {
  const topics: TopicOption[] = [THIS_DOCUMENT];
  if (!pageCount || pageCount < 1 || entries.length === 0) return topics;

  const top = Math.min(...entries.map((e) => e.level));
  const chapters = entries.filter((e) => e.level === top && e.page <= pageCount);

  const used = new Set<string>();
  for (let i = 0; i < chapters.length; i++) {
    const from = chapters[i].page;
    const next = chapters[i + 1];
    const to = next ? next.page - 1 : pageCount;
    if (to < from) continue;

    // Two sections can share a title ("Summary"); the pages tell them apart.
    const id = `section:${from}-${to}`;
    if (used.has(id)) continue;
    used.add(id);

    const title = chapters[i].title;
    topics.push({
      id,
      label: title,
      scope: { kind: "section", title, from_page: from, to_page: to },
    });
  }
  return topics;
}

/* ------------------------------------------------------------------ counts */

export type CountOption = { value: number; disabled: boolean };

/**
 * Every count is offered; the ones the text cannot support are disabled, so
 * the server's 422 can never be sent from this form. The reader sees why, once,
 * under the field (`capacityLine`), not repeated on every option.
 */
export function countOptions(capacity: number, offerWhatItCan = false): CountOption[] {
  // A source that can carry fewer than the smallest count offers what it can carry, rather than refusing: refusing is
  // right only when it can carry none. Off for documents, which keep the drawn behaviour (every count, the small ones disabled).
  const small = smallCount(capacity, offerWhatItCan);
  if (small !== null) return [{ value: small, disabled: false }];
  return GENERATION_COUNTS.map((value) => ({ value, disabled: value > capacity }));
}

/** The one count a source offers when it can carry fewer than the smallest standard count, or null. */
export function smallCount(capacity: number, offerWhatItCan: boolean): number | null {
  return offerWhatItCan && capacity >= 1 && capacity < MIN_COUNT ? Math.floor(capacity) : null;
}

/** The two sentences under the count field, in each feature's own words. */
export type CapacityCopy = {
  tooShort: string;
  supports: (n: number) => string;
};

/** The line under the count field, or null when every count is available. */
export function capacityLine(capacity: number, copy: CapacityCopy): string | null {
  if (capacity < MIN_COUNT) return copy.tooShort;
  if (capacity < GENERATION_COUNTS[GENERATION_COUNTS.length - 1]) {
    return copy.supports(capacity);
  }
  return null;
}

/**
 * True when the line under the count field is a REASON GENERATION CANNOT RUN: the source can carry no count at all, so
 * the field has nothing to offer. Only that line turns red. "This document supports N questions" is helper copy (some
 * counts are disabled, generation still works) and keeps its ordinary colour. Same rule for the quiz and the flashcards,
 * and the same `offerWhatItCan` the options use, so a short audio that CAN carry two questions is not flagged.
 */
export function capacityBlocksGeneration(capacity: number, offerWhatItCan = false): boolean {
  return capacity < MIN_COUNT && smallCount(capacity, offerWhatItCan) === null;
}

/**
 * The count to hold once the capacity is known. The one chosen stays if it is
 * still allowed; otherwise the largest that is, so a topic switch cannot leave
 * the form on a count it would be refused for. `null` when nothing is allowed.
 */
export function reconcileCount(selected: number, capacity: number, offerWhatItCan = false): number | null {
  const small = smallCount(capacity, offerWhatItCan);
  if (small !== null) return small;
  const allowed = GENERATION_COUNTS.filter((c) => c <= capacity);
  if (allowed.length === 0) return null;
  if (allowed.includes(selected as (typeof GENERATION_COUNTS)[number])) return selected;
  return allowed[allowed.length - 1];
}

/* ------------------------------------------------------------------ submit */

export type CapacityState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; capacity: number };

/**
 * Generate is live only when the capacity is known and the count is one the text
 * supports. The flashcards stop here (their deck is named for them, never typed).
 */
export function canGenerateCount(
  form: { count: number | null },
  capacity: CapacityState,
  busy: boolean,
  offerWhatItCan = false,
): boolean {
  if (busy || capacity.status !== "ready") return false;
  if (form.count === null || form.count > capacity.capacity) return false;
  if (capacity.capacity < MIN_COUNT) return smallCount(capacity.capacity, offerWhatItCan) !== null && form.count >= 1;
  return true;
}

/**
 * The quiz's gate: the count and the capacity, and nothing else. The Title field is gone (Sam, 12
 * Oct 2026): a quiz is named after its scope and the date, like a deck (`deckName`), never typed.
 */
export function canGenerate(
  form: { count: number | null },
  capacity: CapacityState,
  busy: boolean,
  offerWhatItCan = false,
): boolean {
  return canGenerateCount(form, capacity, busy, offerWhatItCan);
}

/* ----------------------------------------------------------- server replies */

export type CapacityResult =
  | { ok: true; capacity: number }
  | { ok: false; error: string };

/**
 * What a reply from the capacity call means. `no_text` is "there is nothing to
 * ask about", which is the too-short state, not a failure to check.
 */
export function interpretCapacity(status: number, body: unknown): CapacityResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (status === 409 && b.error === "no_text") return { ok: true, capacity: 0 };
  if (status >= 200 && status < 300 && typeof b.capacity === "number" && b.capacity >= 0) {
    return { ok: true, capacity: Math.floor(b.capacity) };
  }
  return { ok: false, error: typeof b.error === "string" ? b.error : `status ${status}` };
}

/** Which words a feature's start reply uses for "a study session is open". */
export type StartOptions = {
  /** The `error` the function answers with. */
  inProgressError: string;
  /** The code the screen is handed. */
  inProgressCode: string;
  /** The key that carries the open attempt or session's id, in the reply and in the result. */
  idKey: string;
  /** The key that carries the new run's id in a 202. */
  runKey: string;
};

export const QUIZ_START: StartOptions = {
  inProgressError: "attempt_in_progress",
  inProgressCode: "attempt_in_progress",
  idKey: "attemptId",
  runKey: "quizRunId",
};

export const FLASHCARDS_START: StartOptions = {
  inProgressError: "session_in_progress",
  inProgressCode: "session_in_progress",
  idKey: "sessionId",
  runKey: "setRunId",
};

export type StartResult =
  | { ok: true; alreadyRunning?: false; activityId?: string; quizRunId?: string; setRunId?: string }
  /** A run is going. Attach to it; it is not a failure. */
  | { ok: true; alreadyRunning: true; activityId?: string }
  | { ok: false; code: "would_replace" }
  | { ok: false; code: "attempt_in_progress"; attemptId?: string }
  | { ok: false; code: "session_in_progress"; sessionId?: string }
  | { ok: false; code: "exceeds_capacity"; capacity: number }
  | { ok: false; code: "failed"; error: string };

/**
 * What a generator answered. The refusals that are about the reader's own
 * state — a run going, an attempt or session open, something that would be
 * replaced, a count the text cannot support — each have their own code so the
 * screen can say the right thing, and none of them is reported as a generic
 * error. The words for "open" differ by feature and are the caller's (`opts`).
 */
export function interpretStart(
  status: number,
  body: unknown,
  opts: StartOptions = QUIZ_START,
): StartResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

  if (status === 202 || (status >= 200 && status < 300)) {
    return { ok: true, activityId: str(b.activityId), [opts.runKey]: str(b[opts.runKey]) } as StartResult;
  }
  if (status === 409) {
    if (b.error === "already_running") {
      return { ok: true, alreadyRunning: true, activityId: str(b.activityId) };
    }
    if (b.error === "would_replace") return { ok: false, code: "would_replace" };
    if (b.error === opts.inProgressError) {
      return { ok: false, code: opts.inProgressCode, [opts.idKey]: str(b[opts.idKey]) } as StartResult;
    }
  }
  if (status === 422 && b.error === "exceeds_capacity" && typeof b.capacity === "number") {
    return { ok: false, code: "exceeds_capacity", capacity: b.capacity };
  }
  return { ok: false, code: "failed", error: str(b.error) ?? `status ${status}` };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The short form, "6 Oct", in the reader's own calendar (no year, no leading zero). */
export function shortDate(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

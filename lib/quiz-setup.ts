/**
 * What the quiz setup form decides, as plain functions.
 *
 * The form is `380:13884`. Nothing here renders anything: the rules that could
 * be silently wrong — which counts are offered, what a topic is, when Generate
 * may be pressed, what the server's refusals mean — are pure so they can be
 * tested without a browser.
 */
import type { IndexEntry } from "./outline";

/** Sam's ruling, 3 Oct 2026: counts are 5, 10, 15 or 20. */
export const QUESTION_COUNTS = [5, 10, 15, 20] as const;
export const MIN_QUESTIONS = QUESTION_COUNTS[0];

export type QuestionTypeChoice = "multiple_choice" | "true_false" | "mixed";
export type LevelChoice = "easy" | "medium" | "hard" | "mixed";

/**
 * "Mixed" is drawn; the other two labels are not. They are this project's own
 * names for the two kinds ("multiple choice and true/false", PHASE-3.md), the
 * only strings in this form that the frame does not carry.
 */
export const TYPE_OPTIONS: { value: QuestionTypeChoice; label: string }[] = [
  { value: "multiple_choice", label: "Multiple choice" },
  { value: "true_false", label: "True/false" },
  { value: "mixed", label: "Mixed" },
];

export const LEVEL_OPTIONS: { value: LevelChoice; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
  { value: "mixed", label: "Mixed" },
];

/** Drawn, and a sensible default (Sam, 5 Oct 2026). */
export const DEFAULT_LEVEL: LevelChoice = "medium";
export const DEFAULT_TYPE: QuestionTypeChoice = "mixed";

/** Sam's strings, 5 Oct 2026. */
export const QUIZ_SETUP_COPY = {
  tooShort: "This document is too short for a quiz",
  supports: (n: number) => `This document supports ${n} questions`,
  capacityFailed: "Couldn't check how many questions this document supports.",
  replaces: "Generating a new quiz replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.",
} as const;

/* ------------------------------------------------------------------ scope */

/** The shape `generate-quiz` takes (`parseScope` in `_shared/quiz-request.ts`). */
export type QuizScope =
  | { kind: "document" }
  | { kind: "section"; title: string; from_page: number; to_page: number };

export type TopicOption = { id: string; label: string; scope: QuizScope };

export const THIS_DOCUMENT: TopicOption = {
  id: "document",
  label: "This document",
  scope: { kind: "document" },
};

/**
 * "This document", then the document's own sections.
 *
 * A quiz is an activity of ONE source, so this scopes within it; there is no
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
export function countOptions(capacity: number): CountOption[] {
  return QUESTION_COUNTS.map((value) => ({ value, disabled: value > capacity }));
}

/** The line under the count field, or null when every count is available. */
export function capacityLine(capacity: number): string | null {
  if (capacity < MIN_QUESTIONS) return QUIZ_SETUP_COPY.tooShort;
  if (capacity < QUESTION_COUNTS[QUESTION_COUNTS.length - 1]) {
    return QUIZ_SETUP_COPY.supports(capacity);
  }
  return null;
}

/**
 * The count to hold once the capacity is known. The one chosen stays if it is
 * still allowed; otherwise the largest that is, so a topic switch cannot leave
 * the form on a count it would be refused for. `null` when nothing is allowed.
 */
export function reconcileCount(selected: number, capacity: number): number | null {
  const allowed = QUESTION_COUNTS.filter((c) => c <= capacity);
  if (allowed.length === 0) return null;
  if (allowed.includes(selected as (typeof QUESTION_COUNTS)[number])) return selected;
  return allowed[allowed.length - 1];
}

/* ------------------------------------------------------------------ submit */

export type QuizForm = {
  topicId: string;
  title: string;
  count: number | null;
  questionType: QuestionTypeChoice;
  level: LevelChoice;
};

export type CapacityState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; capacity: number };

/**
 * Generate is live only when the capacity is known, the count is one the text
 * supports, and the reader has typed a title. The title is never prefilled: every
 * quiz would end up named after the document.
 */
export function canGenerate(form: QuizForm, capacity: CapacityState, busy: boolean): boolean {
  if (busy || capacity.status !== "ready") return false;
  if (form.count === null || form.count > capacity.capacity) return false;
  if (capacity.capacity < MIN_QUESTIONS) return false;
  return form.title.trim().length > 0;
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

export type StartQuizResult =
  | { ok: true; alreadyRunning?: false; activityId?: string; quizRunId?: string }
  /** A run is going. Attach to it; it is not a failure. */
  | { ok: true; alreadyRunning: true; activityId?: string }
  | { ok: false; code: "would_replace" }
  | { ok: false; code: "attempt_in_progress"; attemptId?: string }
  | { ok: false; code: "exceeds_capacity"; capacity: number }
  | { ok: false; code: "failed"; error: string };

/**
 * What `generate-quiz` answered. The refusals that are about the reader's own
 * state — a run going, an attempt open, a quiz that would be replaced, a count
 * the text cannot support — each have their own code so the screen can say the
 * right thing, and none of them is reported as a generic error.
 */
export function interpretStart(status: number, body: unknown): StartQuizResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

  if (status === 202 || (status >= 200 && status < 300)) {
    return { ok: true, activityId: str(b.activityId), quizRunId: str(b.quizRunId) };
  }
  if (status === 409) {
    if (b.error === "already_running") {
      return { ok: true, alreadyRunning: true, activityId: str(b.activityId) };
    }
    if (b.error === "would_replace") return { ok: false, code: "would_replace" };
    if (b.error === "attempt_in_progress") {
      return { ok: false, code: "attempt_in_progress", attemptId: str(b.attemptId) };
    }
  }
  if (status === 422 && b.error === "exceeds_capacity" && typeof b.capacity === "number") {
    return { ok: false, code: "exceeds_capacity", capacity: b.capacity };
  }
  return { ok: false, code: "failed", error: str(b.error) ?? `status ${status}` };
}

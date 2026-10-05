/**
 * Which screen the quiz view shows, and the words on it — as plain functions.
 *
 * From "Document - Quiz form - generating.." (380:14164, with the progress count
 * 5898:7756 and Cancel 5898:7757 added 5 Oct 2026) and "Generation failed — quiz"
 * (5624:7642). The decisions that could be silently wrong — when a run is
 * stalled, when a cancelled run is a failure, what a finished one says about
 * itself — are here so they can be tested without a browser.
 */
import { isStalled } from "./stall";
import { formatSourceDate } from "./source-format";
import { resultLine } from "./quiz-take";

export type QuizStatus = "none" | "pending" | "processing" | "ready" | "partial" | "failed";

export type QuizRowState = {
  status: QuizStatus;
  errorCode: string | null;
  updatedAt: string | null;
  progressDone: number;
  progressTotal: number;
  /** `activities.live_run_id`: the quiz the reader can open. Null when none. */
  liveRunId: string | null;
};

export type QuizScreen = "setup" | "generating" | "stalled" | "failed" | "finished";

/** The code a cancelled run leaves. Same value as `CANCELLED_CODE` in the function. */
export const CANCELLED = "cancelled";

/**
 * The code a RESTORED activity carries when the newest run failed but the reader's
 * older quiz is still readable (same value as `RUN_FAILED_CODE` in the function). The
 * status is the older quiz's, so no failure screen is shown over a quiz they can still
 * use; this code is how the screen learns the replacement did not work.
 */
export const RUN_FAILED = "run_failed";

/** The row says its newest run failed, but there is a quiz to use. */
export function isRestoredAfterFailure(row: QuizRowState | null): boolean {
  return !!row && (row.status === "ready" || row.status === "partial") && row.errorCode === RUN_FAILED;
}

/** Sam's words (5 Oct 2026). Shown once, with Try again. */
export const QUIZ_REPLACE_FAILED_COPY = {
  note: "That didn't work. Your previous quiz is still here.",
  retry: "Try again",
} as const;

/**
 * - nothing yet, or a cancelled run with nothing left: the setup form.
 * - a run going: generating; the same screen with a note once it has been silent
 *   for as long as the server waits before it will take a new request.
 * - failed for any other reason: the failure screen. A run the reader cancelled
 *   is NOT a failure, and telling them "Quiz didn't generate" after they pressed
 *   Cancel would say something untrue about what they did.
 * - ready or partial: finished. Nothing in this view; the History row speaks.
 */
export function quizScreen(row: QuizRowState | null, now = Date.now()): QuizScreen {
  if (!row || row.status === "none") return "setup";
  if (row.status === "processing" || row.status === "pending") {
    return isStalled(row.status, row.updatedAt, now) ? "stalled" : "generating";
  }
  if (row.status === "failed") return row.errorCode === CANCELLED ? "setup" : "failed";
  return "finished";
}

/** Questions written out of questions asked for, as a width. Never past the ends. */
export function progressPercent(done: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round((done / total) * 100)));
}

/** Drawn on the frames, except where noted. */
export const QUIZ_GENERATING_COPY = {
  heading: "Generating Your Quiz",
  subtitle:
    "Writing one question for each part of the document. This keeps going if you leave the page.",
  count: (done: number, total: number) => `${done} of ${total} questions written`,
  cancel: "Cancel",
  /** Sam's words (5 Oct 2026): the frame cannot draw a stall. */
  stalled: "This is taking longer than it should. You can wait, or cancel and start again.",
} as const;

/**
 * The failure frame's first two lines and its button, verbatim. Its third line —
 * "If it keeps failing, the file may be scanned pages rather than text." — is NOT
 * used: it was written for the summary, and for a quiz it cannot be true. A
 * document with no readable text never reaches generation (the capacity call
 * says "too short" first), so a failure here is not about scanned pages, and
 * saying so would send the reader to fix the wrong thing.
 */
export const QUIZ_FAILED_COPY = {
  title: "Quiz didn't generate",
  body: "Something failed on our side — your document is untouched. This usually works on a second try.",
  retry: "Try again",
} as const;

/**
 * What the History row says under "Quiz". Same pattern as the summary's
 * ("Made 4 hours ago from all 192 pages"): what exists and nothing about what
 * does not. A partial quiz says how many of the asked-for questions it has.
 */
export function quizMeta(
  row: QuizRowState,
  now = new Date(),
  /** The latest finished attempt, or null/undefined when the quiz has not been taken. */
  result?: { correct: number; total: number } | null,
): string {
  if (row.status === "processing" || row.status === "pending") return "Writing now";
  if (row.status === "failed") return "Stopped before finishing";
  const when = formatSourceDate(row.updatedAt, now);
  const made = when ? `Made ${when.toLowerCase()}` : "Made";
  const n = row.progressDone;
  const count =
    row.status === "partial" && row.progressTotal > n
      ? `${n} of ${row.progressTotal} questions`
      : `${n} ${n === 1 ? "question" : "questions"}`;
  const taken = result ? ` · ${resultLine(result.correct, result.total)}` : "";
  return `${made} · ${count}${taken}`;
}

/** A row worth listing in History: something is running, broke, or is readable. */
export function showsInHistory(row: QuizRowState | null): boolean {
  if (!row || row.status === "none") return false;
  if (row.status === "failed" && row.errorCode === CANCELLED) return false;
  return true;
}

/**
 * A row that opens the quiz view. Every listed row does now: one being written or
 * failed opens Cancel / Try again, and a finished one opens the quiz to take. (It was
 * an information row while a quiz could not be taken yet.)
 */
export function opensQuizView(row: QuizRowState | null): boolean {
  return showsInHistory(row);
}

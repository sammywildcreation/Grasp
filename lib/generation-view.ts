/**
 * Which screen a generation view shows, as plain functions — shared by the quiz
 * and the flashcards.
 *
 * Moved out of `quiz-view.ts` (6 Oct 2026). The decisions that could be silently
 * wrong — when a run is stalled, when a cancelled run is a failure, how a bar's
 * width is worked out — are here once, so a second feature cannot grow a second
 * copy. What each feature SAYS stays with the feature.
 */
import { isStalled } from "./stall";

/** What the generating screen says. Each feature supplies its own words. */
export type GeneratingCopy = {
  heading: string;
  subtitle: string;
  count: (done: number, total: number) => string;
  cancel: string;
  stalled: string;
};

export type GenerationStatus = "none" | "pending" | "processing" | "ready" | "partial" | "failed";

export type GenerationRowState = {
  status: GenerationStatus;
  errorCode: string | null;
  updatedAt: string | null;
  progressDone: number;
  progressTotal: number;
  /** The pointer to what the reader can open (`live_run_id` for a quiz, `live_set_run_id` for flashcards). Null when none. */
  liveRunId: string | null;
};

export type GenerationScreen = "setup" | "generating" | "stalled" | "failed" | "finished";

/** The code a cancelled run leaves. Same value as `CANCELLED_CODE` in the functions. */
export const CANCELLED = "cancelled";

/**
 * The code a RESTORED activity carries when the newest run failed but the reader's
 * older quiz is still readable (same value as `RUN_FAILED_CODE` in the functions). The
 * status is the older one's, so no failure screen is shown over something they can
 * still use; this code is how the screen learns the replacement did not work.
 */
export const RUN_FAILED = "run_failed";

/** The row says its newest run failed, but there is a quiz to use. */
export function isRestoredAfterFailure(row: GenerationRowState | null): boolean {
  return !!row && (row.status === "ready" || row.status === "partial") && row.errorCode === RUN_FAILED;
}

/**
 * - nothing yet, or a cancelled run with nothing left: the setup form.
 * - a run going: generating; the same screen with a note once it has been silent
 *   for as long as the server waits before it will take a new request.
 * - failed for any other reason: the failure screen. A run the reader cancelled
 *   is NOT a failure, and telling them "Quiz didn't generate" after they pressed
 *   Cancel would say something untrue about what they did.
 * - ready or partial: finished. Nothing in this view; the History row speaks.
 */
export function generationScreen(row: GenerationRowState | null, now = Date.now()): GenerationScreen {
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


/**
 * FROZEN REFERENCE (11 Oct 2026). A byte-for-byte snapshot of quiz-cancel.ts as it was before the run
 * loop was merged into run-core.ts, kept ONLY so the differential test (run-core.diff.test.mjs)
 * can run the core and this original on the same inputs and demand identical stores, logs, counts and
 * results. Nothing in the product imports it. Do not edit it, and do not fix anything in it: a fix
 * belongs in run-core.ts (or the tool), and the test will say if the two ever disagree.
 */
/**
 * What cancelling a quiz run does to the rows, decided without touching any.
 *
 * Cancel is the first control in the product that stops something costing real
 * money, so what it leaves behind has to be exactly right and exactly testable.
 * The glue reads the rows and applies the plan; the decisions live here.
 *
 * **The reader's older quiz survives.** A replacement is written beside the live
 * quiz and only swapped in on success, so cancelling one means deleting what it
 * wrote and putting the activity back the way it was. That is why the status is
 * RESTORED, not set to "failed": a cancelled replacement that left a readable
 * quiz marked failed would be telling the reader something untrue about it.
 *
 * **The live quiz is never deleted by a cancel.** A resume shares the live quiz
 * (it fills the missing slots of the same run), so cancelling one must leave
 * that quiz alone.
 *
 * (The old "MIRRORED" instruction that stood here is deleted: the mirroring rule no longer applies to
 * the run loop or to cancel, which are one thing now. See CLAUDE.md, "The run merge".)
 */

export type CancelFacts = {
  /** `activities.status` of the quiz activity. */
  status: string;
  /** `activities.live_run_id`: the quiz the reader can open. */
  liveRunId: string | null;
  /** Every `quizzes.run_id` belonging to this activity. */
  quizRunIds: string[];
  /** The live quiz's stored question count, or null when it has no row. */
  liveQuestionCount: number | null;
  /** The live quiz's `slot_count`, or null when it has no row. */
  liveSlotCount: number | null;
};

export type CancelPlan =
  | { kind: "not_running" }
  | {
      kind: "cancel";
      /** Quiz runs to delete; the cascade removes their questions and rejections. */
      deleteQuizRunIds: string[];
      activity: {
        status: "ready" | "partial" | "failed";
        error_code: string | null;
        error_message: null;
        progress_done: number;
        progress_total: number;
        phase: null;
        phase_pages: null;
      };
    };

/** A run is going while the row says so; nothing else can be cancelled. */
export function isCancellable(status: string): boolean {
  return status === "processing" || status === "pending";
}

export const CANCELLED_CODE = "cancelled";

/**
 * The activity as the reader's older quiz describes it: complete is `ready`, fewer
 * is `partial`, with its own counts. Null when there is no readable quiz behind
 * `live_run_id` (the pointer is null, or its row is gone).
 *
 * Shared by Cancel and by a failed run, because both have the same job: a run that
 * did not finish must not leave the reader unable to reach a quiz that still exists.
 */
export function restoreFromLive(
  f: Pick<CancelFacts, "liveRunId" | "liveQuestionCount" | "liveSlotCount">,
): { status: "ready" | "partial"; progress_done: number; progress_total: number } | null {
  if (f.liveRunId === null || f.liveQuestionCount === null || f.liveSlotCount === null) return null;
  const done = f.liveQuestionCount;
  const total = f.liveSlotCount;
  return { status: done >= total ? "ready" : "partial", progress_done: done, progress_total: total };
}

export function planCancel(f: CancelFacts): CancelPlan {
  if (!isCancellable(f.status)) return { kind: "not_running" };

  // Everything that is not the live quiz was written by the run being cancelled.
  const deleteQuizRunIds = f.quizRunIds.filter((id) => id !== f.liveRunId);

  const restored = restoreFromLive(f);
  if (restored) {
    return {
      kind: "cancel",
      deleteQuizRunIds,
      activity: {
        status: restored.status,
        error_code: null,
        error_message: null,
        progress_done: restored.progress_done,
        progress_total: restored.progress_total,
        phase: null,
        phase_pages: null,
      },
    };
  }

  // Nothing readable exists, so the run's own quiz row goes too and the reader
  // is back at the setup form. `failed` with a code that says why.
  return {
    kind: "cancel",
    deleteQuizRunIds: f.quizRunIds,
    activity: {
      status: "failed",
      error_code: CANCELLED_CODE,
      error_message: null,
      progress_done: 0,
      progress_total: 0,
      phase: null,
      phase_pages: null,
    },
  };
}

/**
 * The code a RESTORED activity carries when the newest run failed but the reader's
 * older quiz is still readable. The status is the older quiz's (ready or partial),
 * so nothing is shown over a quiz they can still use; this code is how the screen
 * learns that the replacement did not work, so it can say so once. The run's real
 * reason stays on `generation_runs.error_code`.
 */
export const RUN_FAILED_CODE = "run_failed";

export type FailureFacts = Pick<CancelFacts, "liveRunId" | "liveQuestionCount" | "liveSlotCount"> & {
  /** This run's own quiz, which is only deleted when it is not the live one. */
  quizRunId: string;
  errorMessage: string;
};

export type FailurePlan =
  | { kind: "failed" }
  | {
      kind: "restore";
      /** The failed run's quiz row, or null when it IS the live quiz (a resume). */
      deleteQuizRunId: string | null;
      activity: {
        status: "ready" | "partial";
        error_code: typeof RUN_FAILED_CODE;
        error_message: string;
        progress_done: number;
        progress_total: number;
        phase: null;
        phase_pages: null;
      };
    };

/**
 * What a run that ended `failed` does to the rows. With a readable older quiz it
 * RESTORES the activity (Sam's ruling, 5 Oct 2026): leaving the reader unable to
 * reach a quiz that still exists, because an unrelated attempt to replace it failed,
 * is the product punishing them for its own error. With none, it is a plain failure.
 */
export function planFailure(f: FailureFacts): FailurePlan {
  const restored = restoreFromLive(f);
  if (!restored) return { kind: "failed" };
  return {
    kind: "restore",
    deleteQuizRunId: f.liveRunId === f.quizRunId ? null : f.quizRunId,
    activity: {
      status: restored.status,
      error_code: RUN_FAILED_CODE,
      error_message: f.errorMessage.slice(0, 500),
      progress_done: restored.progress_done,
      progress_total: restored.progress_total,
      phase: null,
      phase_pages: null,
    },
  };
}

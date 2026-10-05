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

export function planCancel(f: CancelFacts): CancelPlan {
  if (!isCancellable(f.status)) return { kind: "not_running" };

  // Everything that is not the live quiz was written by the run being cancelled.
  const deleteQuizRunIds = f.quizRunIds.filter((id) => id !== f.liveRunId);

  const hasLive =
    f.liveRunId !== null && f.liveQuestionCount !== null && f.liveSlotCount !== null;

  if (hasLive) {
    // The older quiz is still there and readable. Put the activity back as it
    // describes THAT quiz: complete is ready, anything less is partial.
    const done = f.liveQuestionCount as number;
    const total = f.liveSlotCount as number;
    return {
      kind: "cancel",
      deleteQuizRunIds,
      activity: {
        status: done >= total ? "ready" : "partial",
        error_code: null,
        error_message: null,
        progress_done: done,
        progress_total: total,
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

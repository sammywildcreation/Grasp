/**
 * What cancelling or failing a generation run does to the rows, decided without touching any. One
 * planner for every generator: the rules are the same whatever the run was writing.
 *
 * **The reader's older result survives.** A replacement is written beside the live one and only
 * swapped in on success, so cancelling one means deleting what it wrote and leaving the older one alone;
 * the activity's status is RESTORED from it. Marking the activity `failed` over a result the reader can
 * still open would be telling them something untrue about it. **The live result is never deleted by a
 * cancel**: a resume shares the live run, so its rows are the reader's, and a cancelled resume stops
 * writing and deletes nothing. Only with nothing readable behind the pointer is the run's own row
 * deleted and the activity `failed`.
 *
 * Neutral names (`runIds`, `liveItemCount`, `deleteRunIds`): each tool's cancel module is a THIN SHIM
 * that renames them into its own vocabulary and decides nothing. A decision belongs here or in the tool.
 */

export type CancelFacts = {
  /** `activities.status` of the activity. */
  status: string;
  /** The live-run pointer: the result the reader can open. */
  liveRunId: string | null;
  /** Every run id of this activity's results. */
  runIds: string[];
  /** The live result's stored item count, or null when it has no row. */
  liveItemCount: number | null;
  /** The live result's `slot_count`, or null when it has no row. */
  liveSlotCount: number | null;
};

export type CancelPlan =
  | { kind: "not_running" }
  | {
      kind: "cancel";
      /** Runs to delete; the cascade removes their items and rejections. */
      deleteRunIds: string[];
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
 * The activity as the reader's older result describes it: complete is `ready`, fewer
 * is `partial`, with its own counts. Null when there is no readable result behind
 * the live-run pointer (the pointer is null, or its row is gone).
 *
 * Shared by Cancel and by a failed run, because both have the same job: a run that
 * did not finish must not leave the reader unable to reach a result that still exists.
 */
export function restoreFromLive(
  f: Pick<CancelFacts, "liveRunId" | "liveItemCount" | "liveSlotCount">,
): { status: "ready" | "partial"; progress_done: number; progress_total: number } | null {
  if (f.liveRunId === null || f.liveItemCount === null || f.liveSlotCount === null) return null;
  const done = f.liveItemCount;
  const total = f.liveSlotCount;
  return { status: done >= total ? "ready" : "partial", progress_done: done, progress_total: total };
}

export function planCancel(f: CancelFacts): CancelPlan {
  if (!isCancellable(f.status)) return { kind: "not_running" };

  // Everything that is not the live result was written by the run being cancelled.
  const deleteRunIds = f.runIds.filter((id) => id !== f.liveRunId);

  const restored = restoreFromLive(f);
  if (restored) {
    return {
      kind: "cancel",
      deleteRunIds,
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

  // Nothing readable exists, so the run's own row goes too and the reader
  // is back at the setup form. `failed` with a code that says why.
  return {
    kind: "cancel",
    deleteRunIds: f.runIds,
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
 * older result is still readable. The status is the older result's (ready or partial),
 * so nothing is shown over a result they can still use; this code is how the screen
 * learns that the replacement did not work, so it can say so once. The run's real
 * reason stays on `generation_runs.error_code`.
 */
export const RUN_FAILED_CODE = "run_failed";

export type FailureFacts = Pick<CancelFacts, "liveRunId" | "liveItemCount" | "liveSlotCount"> & {
  /** This run's own row, which is only deleted when it is not the live one. */
  runId: string;
  errorMessage: string;
};

export type FailurePlan =
  | { kind: "failed" }
  | {
      kind: "restore";
      /** The failed run's row, or null when it IS the live result (a resume). */
      deleteRunId: string | null;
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
 * What a run that ended `failed` does to the rows. With a readable older result it
 * RESTORES the activity (Sam's ruling, 5 Oct 2026): leaving the reader unable to
 * reach a result that still exists, because an unrelated attempt to replace it failed,
 * is the product punishing them for its own error. With none, it is a plain failure.
 */
export function planFailure(f: FailureFacts): FailurePlan {
  const restored = restoreFromLive(f);
  if (!restored) return { kind: "failed" };
  return {
    kind: "restore",
    deleteRunId: f.liveRunId === f.runId ? null : f.runId,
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

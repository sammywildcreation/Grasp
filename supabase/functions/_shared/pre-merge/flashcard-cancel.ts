/**
 * FROZEN REFERENCE (11 Oct 2026). A byte-for-byte snapshot of flashcard-cancel.ts as it was before the run
 * loop was merged into run-core.ts, kept ONLY so the differential test (run-core.diff.test.mjs)
 * can run the core and this original on the same inputs and demand identical stores, logs, counts and
 * results. Nothing in the product imports it. Do not edit it, and do not fix anything in it: a fix
 * belongs in run-core.ts (or the tool), and the test will say if the two ever disagree.
 */
/**
 * What cancelling a flashcard run does to the rows, decided without touching any.
 *
 * Cancel is the first control in the product that stops something costing real
 * money, so what it leaves behind has to be exactly right and exactly testable.
 * The glue reads the rows and applies the plan; the decisions live here.
 *
 * **The reader's older set survives.** A replacement is written beside the live
 * set and only swapped in on success, so cancelling one means deleting what it
 * wrote and putting the activity back the way it was. That is why the status is
 * RESTORED, not set to "failed": a cancelled replacement that left a readable
 * set marked failed would be telling the reader something untrue about it.
 *
 * **The live set is never deleted by a cancel.** A resume shares the live set
 * (it fills the missing slots of the same run), so cancelling one must leave
 * that set alone.
 *
 * (The old "MIRRORED" instruction that stood here is deleted: the mirroring rule no longer applies to
 * the run loop or to cancel, which are one thing now. See CLAUDE.md, "The run merge".)
 */

export type CancelFacts = {
  /** `activities.status` of the set activity. */
  status: string;
  /** `activities.live_set_run_id`: the set the reader can open. */
  liveRunId: string | null;
  /** Every `flashcard_sets.run_id` belonging to this activity. */
  setRunIds: string[];
  /** The live set's stored card count, or null when it has no row. */
  liveCardCount: number | null;
  /** The live set's `slot_count`, or null when it has no row. */
  liveSlotCount: number | null;
};

export type CancelPlan =
  | { kind: "not_running" }
  | {
      kind: "cancel";
      /** Set runs to delete; the cascade removes their cards and rejections. */
      deleteSetRunIds: string[];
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
 * The activity as the reader's older set describes it: complete is `ready`, fewer
 * is `partial`, with its own counts. Null when there is no readable set behind
 * `live_set_run_id` (the pointer is null, or its row is gone).
 *
 * Shared by Cancel and by a failed run, because both have the same job: a run that
 * did not finish must not leave the reader unable to reach a set that still exists.
 */
export function restoreFromLive(
  f: Pick<CancelFacts, "liveRunId" | "liveCardCount" | "liveSlotCount">,
): { status: "ready" | "partial"; progress_done: number; progress_total: number } | null {
  if (f.liveRunId === null || f.liveCardCount === null || f.liveSlotCount === null) return null;
  const done = f.liveCardCount;
  const total = f.liveSlotCount;
  return { status: done >= total ? "ready" : "partial", progress_done: done, progress_total: total };
}

export function planCancel(f: CancelFacts): CancelPlan {
  if (!isCancellable(f.status)) return { kind: "not_running" };

  // Everything that is not the live set was written by the run being cancelled.
  const deleteSetRunIds = f.setRunIds.filter((id) => id !== f.liveRunId);

  const restored = restoreFromLive(f);
  if (restored) {
    return {
      kind: "cancel",
      deleteSetRunIds,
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

  // Nothing readable exists, so the run's own set row goes too and the reader
  // is back at the setup form. `failed` with a code that says why.
  return {
    kind: "cancel",
    deleteSetRunIds: f.setRunIds,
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
 * older set is still readable. The status is the older set's (ready or partial),
 * so nothing is shown over a set they can still use; this code is how the screen
 * learns that the replacement did not work, so it can say so once. The run's real
 * reason stays on `generation_runs.error_code`.
 */
export const RUN_FAILED_CODE = "run_failed";

export type FailureFacts = Pick<CancelFacts, "liveRunId" | "liveCardCount" | "liveSlotCount"> & {
  /** This run's own set, which is only deleted when it is not the live one. */
  setRunId: string;
  errorMessage: string;
};

export type FailurePlan =
  | { kind: "failed" }
  | {
      kind: "restore";
      /** The failed run's set row, or null when it IS the live set (a resume). */
      deleteSetRunId: string | null;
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
 * What a run that ended `failed` does to the rows. With a readable older set it
 * RESTORES the activity (Sam's ruling, 5 Oct 2026): leaving the reader unable to
 * reach a set that still exists, because an unrelated attempt to replace it failed,
 * is the product punishing them for its own error. With none, it is a plain failure.
 */
export function planFailure(f: FailureFacts): FailurePlan {
  const restored = restoreFromLive(f);
  if (!restored) return { kind: "failed" };
  return {
    kind: "restore",
    deleteSetRunId: f.liveRunId === f.setRunId ? null : f.setRunId,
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

/**
 * What a successful finish does to the reader's study sessions (8 Oct 2026).
 *
 * A REPLACEMENT (the live set changes) deletes every session of the deck, explicitly:
 * the "session in progress" lock is gone, so someone may have a session open when a
 * new deck lands, and sessions no longer hang off a run, so nothing cascades to them
 * from the old set being pruned. Leaving them would leave a session about cards that
 * no longer exist. A first set has no sessions to delete, and a RESUME fills the
 * missing cards of the SAME set (the live set does not change), so it must not touch
 * a reader's review progress at all.
 *
 * Proved against the real schema in PGlite (the delete is the only thing that removes
 * them; a mutation that omits it leaves them behind).
 */
export function planSwap(f: { liveRunId: string | null; setRunId: string }): {
  deleteSessions: boolean;
  pruneOthers: boolean;
} {
  const replacing = f.liveRunId !== null && f.liveRunId !== f.setRunId;
  return { deleteSessions: replacing, pruneOthers: true };
}

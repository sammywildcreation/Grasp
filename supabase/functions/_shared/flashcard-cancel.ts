/**
 * What cancelling a flashcard run does to the rows: a THIN SHIM over cancel-core.ts that renames the
 * core's neutral fields into the flashcards' vocabulary and decides NOTHING. The rules (the older set
 * survives, the live set is never deleted by a cancel, a failed replacement restores the older one)
 * are written once, in cancel-core.ts, with their reasons. A decision never belongs in this file.
 */
import {
  CANCELLED_CODE,
  RUN_FAILED_CODE,
  isCancellable,
  planCancel as corePlanCancel,
  planFailure as corePlanFailure,
  restoreFromLive as coreRestoreFromLive,
} from "./cancel-core.ts";

export { CANCELLED_CODE, RUN_FAILED_CODE, isCancellable };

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

type CoreActivity = {
  status: "ready" | "partial" | "failed";
  error_code: string | null;
  error_message: null;
  progress_done: number;
  progress_total: number;
  phase: null;
  phase_pages: null;
};

export type CancelPlan =
  | { kind: "not_running" }
  | {
      kind: "cancel";
      /** Set runs to delete; the cascade removes their cards and rejections. */
      deleteSetRunIds: string[];
      activity: CoreActivity;
    };

export function restoreFromLive(
  f: Pick<CancelFacts, "liveRunId" | "liveCardCount" | "liveSlotCount">,
): { status: "ready" | "partial"; progress_done: number; progress_total: number } | null {
  return coreRestoreFromLive({
    liveRunId: f.liveRunId,
    liveItemCount: f.liveCardCount,
    liveSlotCount: f.liveSlotCount,
  });
}

export function planCancel(f: CancelFacts): CancelPlan {
  const p = corePlanCancel({
    status: f.status,
    liveRunId: f.liveRunId,
    runIds: f.setRunIds,
    liveItemCount: f.liveCardCount,
    liveSlotCount: f.liveSlotCount,
  });
  return p.kind === "not_running"
    ? p
    : { kind: "cancel", deleteSetRunIds: p.deleteRunIds, activity: p.activity };
}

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

export function planFailure(f: FailureFacts): FailurePlan {
  const p = corePlanFailure({
    liveRunId: f.liveRunId,
    liveItemCount: f.liveCardCount,
    liveSlotCount: f.liveSlotCount,
    runId: f.setRunId,
    errorMessage: f.errorMessage,
  });
  return p.kind === "failed" ? p : { kind: "restore", deleteSetRunId: p.deleteRunId, activity: p.activity };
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

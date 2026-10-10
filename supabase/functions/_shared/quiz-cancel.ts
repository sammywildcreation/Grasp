/**
 * What cancelling a quiz run does to the rows: a THIN SHIM over cancel-core.ts that renames the
 * core's neutral fields into the quiz's vocabulary and decides NOTHING. The rules (the older quiz
 * survives, the live quiz is never deleted by a cancel, a failed replacement restores the older one)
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
      /** Quiz runs to delete; the cascade removes their questions and rejections. */
      deleteQuizRunIds: string[];
      activity: CoreActivity;
    };

export function restoreFromLive(
  f: Pick<CancelFacts, "liveRunId" | "liveQuestionCount" | "liveSlotCount">,
): { status: "ready" | "partial"; progress_done: number; progress_total: number } | null {
  return coreRestoreFromLive({
    liveRunId: f.liveRunId,
    liveItemCount: f.liveQuestionCount,
    liveSlotCount: f.liveSlotCount,
  });
}

export function planCancel(f: CancelFacts): CancelPlan {
  const p = corePlanCancel({
    status: f.status,
    liveRunId: f.liveRunId,
    runIds: f.quizRunIds,
    liveItemCount: f.liveQuestionCount,
    liveSlotCount: f.liveSlotCount,
  });
  return p.kind === "not_running"
    ? p
    : { kind: "cancel", deleteQuizRunIds: p.deleteRunIds, activity: p.activity };
}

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

export function planFailure(f: FailureFacts): FailurePlan {
  const p = corePlanFailure({
    liveRunId: f.liveRunId,
    liveItemCount: f.liveQuestionCount,
    liveSlotCount: f.liveSlotCount,
    runId: f.quizRunId,
    errorMessage: f.errorMessage,
  });
  return p.kind === "failed" ? p : { kind: "restore", deleteQuizRunId: p.deleteRunId, activity: p.activity };
}

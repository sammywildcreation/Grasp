/**
 * Writing a quiz: a THIN SHIM over run-core.ts, vocabulary adaptation and nothing else.
 *
 * The loop (truncation halving, the grouped sweep, handover, cancel checks, the not-stored rule) is
 * one thing for every generator and lives in run-core.ts. What is the quiz's own is here: the words
 * in its log lines, its prompt and reply resolution (the seed that assigns each slot's kind and level
 * stays inside THIS resolve), where its valid item sits on an outcome, and its own columns on a
 * rejection row. **A decision never belongs in this file**: if a shim grows one, it moves to the core
 * (if every tool needs it) or into the tool (if only this one does).
 */
import type { Chunk } from "./citations.ts";
import {
  CommonRejection,
  type RunDeps,
  type RunFinish,
  type RunPhase,
  type RunStore,
  type RunVocab,
  RunCancelled,
  runGeneration,
} from "./run-core.ts";
import {
  finishState,
  questionsPrompt,
  renderSlots,
  resolveQuestions,
  retryNote,
  type QuestionOutcome,
  type RejectReason,
  type Slot,
  type ValidQuestion,
} from "./quiz.ts";

export { RunCancelled };
export type QuizPhase = RunPhase;
export type QuizFinish = RunFinish;

/** One rejection, with the question that was rejected, for the audit trail. */
export type RejectionRow = CommonRejection<RejectReason> & {
  stem: string | null;
  correct_answer: string | null;
};

export type QuizStore = {
  recordRejections(rows: RejectionRow[]): Promise<void>;
  filledSlots(): Promise<Set<number>>;
  saveQuestions(questions: ValidQuestion[]): Promise<number[]>;
  setProgress(done: number, total: number): Promise<void>;
  setPhase(phase: QuizPhase, slots: number[] | null): Promise<void>;
  recordBatch(delta: {
    returned: number;
    rejected: number;
    empty: boolean;
    inputTokens: number;
    outputTokens: number;
    durationMs: number;
  }): Promise<void>;
  finish(result: QuizFinish): Promise<void>;
  isLive(): Promise<boolean>;
};

export type QuizDeps = Omit<RunDeps<ValidQuestion, RejectionRow>, "store"> & { store: QuizStore };

type RunInput = {
  slots: Slot[];
  chunks: Chunk[];
  seed: string;
  requested: number;
  /** The call size a previous invocation settled on after a truncation. */
  batchSize: number | null;
};

/** The store, under the core's one name for "save what validated". Method calls keep their `this`. */
function coreStore(s: QuizStore): RunStore<ValidQuestion, RejectionRow> {
  return {
    recordRejections: (rows) => s.recordRejections(rows),
    filledSlots: () => s.filledSlots(),
    saveItems: (items) => s.saveQuestions(items),
    setProgress: (done, total) => s.setProgress(done, total),
    setPhase: (phase, slots) => s.setPhase(phase, slots),
    recordBatch: (delta) => s.recordBatch(delta),
    finish: (result) => s.finish(result),
    isLive: () => s.isLive(),
  };
}

export function quizVocab(
  seed: string,
): RunVocab<Slot, ValidQuestion, QuestionOutcome, RejectReason, { stem: string | null; correct_answer: string | null }> {
  return {
    fn: "generate-quiz",
    item: "question",
    Items: "Questions",
    prompt: (retry, notes) => questionsPrompt(retry, notes),
    retryNote,
    renderSlots,
    resolve: (reply, batch, chunks) => resolveQuestions(reply, batch, chunks, seed),
    finishState,
    itemOf: (o) => o.question,
    auditRow: (o) => ({
      stem: o.attempted?.stem ?? null,
      correct_answer: o.attempted?.correct_answer ?? null,
    }),
  };
}

export async function runQuiz(
  input: RunInput,
  deps: QuizDeps,
): Promise<{ handedOver: boolean; cancelled?: boolean }> {
  const { seed, ...rest } = input;
  return runGeneration(rest, { ...deps, store: coreStore(deps.store) }, quizVocab(seed));
}

/**
 * Writing a set of flashcards: a THIN SHIM over run-core.ts, vocabulary adaptation and nothing else.
 *
 * The loop is one thing for every generator and lives in run-core.ts. What is the flashcards' own is
 * here: the words in its log lines, its prompt and reply resolution, where its valid item sits on an
 * outcome, and its own columns on a rejection row. **A decision never belongs in this file**: if a
 * shim grows one, it moves to the core (if every tool needs it) or into the tool (if only this one does).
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
  cardsPrompt,
  renderSlots,
  resolveCards,
  retryNote,
  type CardOutcome,
  type RejectReason,
  type Slot,
  type ValidCard,
} from "./flashcards.ts";

export { RunCancelled };
export type FlashcardPhase = RunPhase;
export type FlashcardsFinish = RunFinish;

type CardColumns = {
  question: string | null;
  answer: string | null;
  /** The model's stated reason for declining, when it gave one. Never logged. */
  model_reason: string | null;
};

/** One rejection, with the card that was rejected, for the audit trail. */
export type RejectionRow = CommonRejection<RejectReason> & CardColumns;

export type FlashcardStore = {
  recordRejections(rows: RejectionRow[]): Promise<void>;
  filledSlots(): Promise<Set<number>>;
  saveCards(cards: ValidCard[]): Promise<number[]>;
  setProgress(done: number, total: number): Promise<void>;
  setPhase(phase: FlashcardPhase, slots: number[] | null): Promise<void>;
  recordBatch(delta: {
    returned: number;
    rejected: number;
    empty: boolean;
    inputTokens: number;
    outputTokens: number;
    durationMs: number;
  }): Promise<void>;
  finish(result: FlashcardsFinish): Promise<void>;
  isLive(): Promise<boolean>;
};

export type FlashcardDeps = Omit<RunDeps<ValidCard, RejectionRow>, "store"> & { store: FlashcardStore };

type RunInput = {
  slots: Slot[];
  chunks: Chunk[];
  requested: number;
  /** The call size a previous invocation settled on after a truncation. */
  batchSize: number | null;
};

/** The store, under the core's one name for "save what validated". Method calls keep their `this`. */
function coreStore(s: FlashcardStore): RunStore<ValidCard, RejectionRow> {
  return {
    recordRejections: (rows) => s.recordRejections(rows),
    filledSlots: () => s.filledSlots(),
    saveItems: (items) => s.saveCards(items),
    setProgress: (done, total) => s.setProgress(done, total),
    setPhase: (phase, slots) => s.setPhase(phase, slots),
    recordBatch: (delta) => s.recordBatch(delta),
    finish: (result) => s.finish(result),
    isLive: () => s.isLive(),
  };
}

export const flashcardVocab: RunVocab<Slot, ValidCard, CardOutcome, RejectReason, CardColumns> = {
  fn: "generate-flashcards",
  item: "card",
  Items: "Cards",
  prompt: (retry, notes) => cardsPrompt(retry, notes),
  retryNote,
  renderSlots,
  resolve: (reply, batch, chunks) => resolveCards(reply, batch, chunks),
  finishState,
  itemOf: (o) => o.card,
  auditRow: (o) => ({
    question: o.attempted?.question ?? null,
    answer: o.attempted?.answer ?? null,
    // STORED, NEVER LOGGED, and that asymmetry is deliberate (Sam, 6 Oct 2026): the model's words
    // may quote the reader's document, so they live in the database and must never reach a log
    // line. Do not remove this as dead weight and do not route it through `detail`, which IS logged.
    model_reason: o.modelReason ?? null,
  }),
};

export async function runFlashcards(
  input: RunInput,
  deps: FlashcardDeps,
): Promise<{ handedOver: boolean; cancelled?: boolean }> {
  return runGeneration(input, { ...deps, store: coreStore(deps.store) }, flashcardVocab);
}

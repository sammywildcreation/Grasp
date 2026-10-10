/**
 * FROZEN REFERENCE (11 Oct 2026). A byte-for-byte snapshot of quiz-run.ts as it was before the run
 * loop was merged into run-core.ts, kept ONLY so the differential test (run-core.diff.test.mjs)
 * can run the core and this original on the same inputs and demand identical stores, logs, counts and
 * results. Nothing in the product imports it. Do not edit it, and do not fix anything in it: a fix
 * belongs in run-core.ts (or the tool), and the test will say if the two ever disagree.
 */
/**
 * Writing a quiz: the loop, with the model and the database handed in.
 *
 * The edge function is glue around this. It is separate for the reason
 * lib/row-watcher.ts is: the failures that cost money and trust — a batch that
 * truncates, a slot that comes back with no valid question, the API stopping
 * halfway, a handover, a resume — only exist in the orchestration, and the
 * function around it has no runtime here to test them in.
 *
 * It follows generate-summary's shape on purpose, and uses the same shared
 * pieces: halving on `max_tokens`, a grouped coverage sweep that falls back to
 * asking one slot alone, a time budget that hands the rest to a fresh worker,
 * and a final state decided from counts. What differs is the unit. A summary
 * owes every page; a quiz owes one question per slice of the document, and the
 * slice is the thing that is counted.
 *
 * Progress is stateless: what has been written is what is stored, so a handover
 * or a resume recomputes what is still owed instead of carrying a cursor.
 *
 * (The old "MIRRORED" instruction that stood here is deleted: the mirroring rule no longer applies to
 * the run loop or to cancel, which are one thing now. See CLAUDE.md, "The run merge".)
 */
import type { Chunk } from "../citations.ts";
import {
  askWithHalving,
  type BlockSummary,
  describeBlocks,
  GenerationError,
  parseJsonObject,
  type Usage,
} from "../generation.ts";
import {
  finishState,
  questionsPrompt,
  rejectedBy,
  renderSlots,
  replyShape,
  resolveQuestions,
  retryNote,
  type QuestionOutcome,
  type RejectReason,
  type Slot,
  type ValidQuestion,
} from "../quiz.ts";
import { groupSlots, slotsThatFit } from "../slots.ts";

export type QuizPhase = "writing" | "covering" | "finishing";

export type QuizFinish = {
  status: "ready" | "partial" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  /** Questions stored for this run, including any from an earlier invocation. */
  delivered: number;
  slotCount: number;
  requested: number;
  /** Why answered slots produced nothing, by reason. Counted, never hidden. */
  rejections: Record<string, number>;
  /** How each accepted piece of evidence matched, so a bad match can be traced. */
  evidenceMatches: Record<string, number>;
};

/** One rejection, with the question that was rejected, for the audit trail. */
export type RejectionRow = {
  slot: number;
  attempt: "first" | "retry";
  reason: RejectReason;
  rejected_by: "model" | "check";
  detail: string | null;
  offending: string[] | null;
  stem: string | null;
  correct_answer: string | null;
  evidence: string[] | null;
  chunk_id: string | null;
  chunk_page: number | null;
  chunk_text: string | null;
};

export type QuizStore = {
  /**
   * Keeps the questions that were rejected. "Watch the rejection rate" is a
   * number with nothing to look at unless the rejected question survives. A
   * failure here must never fail the run: this is the audit trail, not the quiz.
   */
  recordRejections(rows: RejectionRow[]): Promise<void>;
  /** The slots that already have a stored question. */
  filledSlots(): Promise<Set<number>>;
  /**
   * Written as each batch validates, which is what makes progress real.
   * Returns the slots that were ACTUALLY persisted. A question the database
   * ignored is not delivered, and counting it would present a quiz as complete
   * that is not — the one claim this whole file exists not to make.
   */
  saveQuestions(questions: ValidQuestion[]): Promise<number[]>;
  setProgress(done: number, total: number): Promise<void>;
  /** Also the heartbeat: the write bumps updated_at. */
  setPhase(phase: QuizPhase, slots: number[] | null): Promise<void>;
  recordBatch(delta: {
    returned: number;
    rejected: number;
    empty: boolean;
    inputTokens: number;
    outputTokens: number;
    durationMs: number;
  }): Promise<void>;
  /** The swap, the prune, or the failure. Called once, at the very end. */
  finish(result: QuizFinish): Promise<void>;
  /**
   * Is this run still the one the reader is waiting for? False once it has been
   * cancelled (the activity is no longer `processing`, or belongs to another run).
   * Asked before every model call and again after, so a cancel costs at most the
   * one call already in flight.
   */
  isLive(): Promise<boolean>;
};

/**
 * Thrown to unwind a run that was cancelled. Deliberately NOT a
 * `GenerationError`: those mean "the model could not be reached" and are caught,
 * counted and turned into a partial quiz. A cancelled run writes nothing more —
 * not a save, not a progress count, and above all not a `finish`, which would
 * overwrite the state the cancel just restored.
 */
export class RunCancelled extends Error {
  constructor() {
    super("run cancelled");
  }
}

export type QuizDeps = {
  ask(
    system: string,
    user: string,
    maxTokens: number,
  ): Promise<{ text: string; truncated: boolean; usage?: Usage; blocks?: BlockSummary }>;
  store: QuizStore;
  /** Hands the rest to a fresh worker. Throws GenerationError if refused. */
  handover(next: { batchSize: number | null }): Promise<void>;
  now(): number;
  startedAt: number;
  /** Start no new call after this much time has passed. */
  budgetMs: number;
  /** Chunks of text per call. Tuned from recorded token counts, not guessed. */
  maxChunksPerCall: number;
  /**
   * Questions per call. Bounds what comes OUT, where `maxChunksPerCall` bounds
   * what goes in. Also untuned: raise it from measured output, not reasoning.
   */
  maxSlotsPerCall: number;
  maxOutputTokens: number;
  log: { info(message: string): void; warn(message: string): void };
};

export async function runQuiz(
  input: RunInput,
  deps: QuizDeps,
): Promise<{ handedOver: boolean; cancelled?: boolean }> {
  try {
    return await runQuizInner(input, deps);
  } catch (e) {
    if (e instanceof RunCancelled) {
      deps.log.info("generate-quiz: run was cancelled, stopping without writing anything more");
      return { handedOver: false, cancelled: true };
    }
    throw e;
  }
}

type RunInput = {
    slots: Slot[];
    chunks: Chunk[];
    seed: string;
    requested: number;
    /** The call size a previous invocation settled on after a truncation. */
    batchSize: number | null;
};

async function runQuizInner(
  input: RunInput,
  deps: QuizDeps,
): Promise<{ handedOver: boolean }> {
  const { slots, chunks, seed, requested } = input;
  const { store, log } = deps;
  const chunkById = new Map(chunks.map((c) => [c.id, c]));
  const batchSlots = new Map(slots.map((s) => [s.slot, s]));

  const filled = await store.filledSlots();
  const pending = slots.filter((s) => !filled.has(s.slot));
  const filledNow = new Set(filled);

  /** Smaller only after a truncation, and it sticks, as in the summary. */
  let cap = input.batchSize ?? Number.POSITIVE_INFINITY;
  let stopped: GenerationError | null = null;
  let sweepRefused = false;

  const rejections: Record<string, number> = {};
  /** Slots that were rejected at least once, so a recovery can be told from a loss. */
  const everRejected = new Set<number>();
  /**
   * Why each slot LAST failed, and with what offending value. It does two jobs:
   * the retry is told the reason (rejecting on the first attempt burns a slot for
   * what may be a slip the model would fix if told), and a slot that is still
   * lost at the end can say exactly why — so a false rejection by one of our
   * checks and a real shortfall are told apart from the logs alone.
   */
  const lastRejection = new Map<
    number,
    { reason: RejectReason | "not_stored"; detail?: string; values?: string[] }
  >();
  const evidenceMatches: Record<string, number> = {};
  let usage = { input: 0, output: 0 };
  let batchStarted = deps.now();

  const overBudget = () => deps.now() - deps.startedAt > deps.budgetMs;

  /** One model call, with its tokens counted whether or not it was kept. */
  const callModel = async (batch: Slot[], retry: boolean) => {
    // Before the call: a cancelled run asks the model nothing more.
    if (!(await store.isLive())) throw new RunCancelled();
    const t0 = deps.now();
    // The retry says WHY each slot failed. A reason that is only a log line
    // helps whoever reads the log; the model needs it too.
    const notes = retry
      ? batch.flatMap((s) => {
          const last = lastRejection.get(s.slot);
          return last && last.reason !== "not_stored"
            ? [retryNote(s.slot, last.reason, last.values)]
            : [];
        })
      : [];
    const system = questionsPrompt(retry, notes);
    const user = renderSlots(batch, chunkById);
    const result = await deps.ask(system, user, deps.maxOutputTokens);
    // After the call: a reply that arrives for a cancelled run is thrown away
    // unread. It was already paid for; writing it would put questions into a quiz
    // the reader cancelled.
    if (!(await store.isLive())) throw new RunCancelled();
    usage.input += result.usage?.inputTokens ?? 0;
    usage.output += result.usage?.outputTokens ?? 0;
    // Counts only, never the reply: it can hold the reader's document. Which
    // prompt was used is logged because the first attempt and the retry do not
    // ask the same thing, so their token counts are not comparable, and a log
    // that does not say which is which invites comparing them.
    const shape = replyShape(result.text);
    log.info(
      `generate-quiz call (${retry ? "retry" : "first"} prompt): ` +
        `${batch.length} slot(s) [${batch.map((s) => s.slot).join(", ")}], ` +
        `${batch.reduce((n, s) => n + s.chunkIds.length, 0)} chunk(s), ` +
        `${deps.now() - t0}ms, ${result.usage?.inputTokens ?? "?"} in / ` +
        `${result.usage?.outputTokens ?? "?"} out${result.truncated ? ", TRUNCATED" : ""}; ` +
        `prompt ${system.length} + ${user.length} chars; ` +
        `reply ${shape.chars} chars (JSON ${shape.jsonChars}, ${shape.before} before, ${shape.after} after); ` +
        // Kinds and sizes of content block, never content: whether output tokens
        // are being spent on anything other than the reply that is read.
        `blocks ${describeBlocks(result.blocks)}`,
    );
    return result;
  };

  const interpret = (text: string, batch: Slot[]): QuestionOutcome[] => {
    let reply: Record<string, unknown>;
    try {
      reply = parseJsonObject(text);
    } catch (e) {
      // Not a failure of the run: the slots simply were not answered, and the
      // sweep asks about them again.
      log.warn(`generate-quiz: reply unparseable — ${String(e)}`);
      return batch.map((s) => ({ slot: s.slot, answered: false }));
    }
    return resolveQuestions(reply, batch, chunks, seed);
  };

  /** Store what validated, count what did not, and report the batch. */
  const absorb = async (outcomes: QuestionOutcome[], retry: boolean): Promise<number> => {
    const which = retry ? "retry" : "first";
    const accepted: ValidQuestion[] = [];
    const audit: RejectionRow[] = [];
    for (const o of outcomes) {
      if (o.question) {
        accepted.push(o.question);
        lastRejection.delete(o.slot);
        for (const item of o.question.evidence) {
          evidenceMatches[item.match] = (evidenceMatches[item.match] ?? 0) + 1;
        }
      } else if (o.rejected) {
        everRejected.add(o.slot);
        rejections[o.rejected] = (rejections[o.rejected] ?? 0) + 1;
        lastRejection.set(o.slot, { reason: o.rejected, detail: o.detail, values: o.values });
        // What the model wrote, and the chunk it cited, so this rejection can be
        // looked at and not only counted. The chunk is taken only if it really is
        // one of this slot's: a citation to anything else is not a chunk to show.
        const slot = batchSlots.get(o.slot);
        const chunk =
          o.attempted?.chunk_id && slot?.chunkIds.includes(o.attempted.chunk_id)
            ? chunkById.get(o.attempted.chunk_id)
            : undefined;
        audit.push({
          slot: o.slot,
          attempt: which,
          reason: o.rejected,
          rejected_by: rejectedBy(o.rejected),
          detail: o.detail ?? null,
          offending: o.values ?? null,
          stem: o.attempted?.stem ?? null,
          correct_answer: o.attempted?.correct_answer ?? null,
          evidence: o.attempted?.evidence ?? null,
          chunk_id: o.attempted?.chunk_id ?? null,
          chunk_page: chunk?.page ?? null,
          chunk_text: chunk?.text ?? null,
        });
        // The reason, the offending value and who rejected it. Values are counts,
        // lengths, types, opaque ids, numeric tokens and the label of the
        // phrasing that matched — never the question's words or the document's.
        log.warn(
          `generate-quiz: slot ${o.slot} produced no question — ${o.rejected} ` +
            `[${rejectedBy(o.rejected)}, ${which} prompt]` +
            (o.detail ? `: ${o.detail}` : ""),
        );
      } else if (!o.answered) {
        log.warn(`generate-quiz: slot ${o.slot} had no entry in the reply [${which} prompt]`);
      }
    }
    let stored = 0;
    if (audit.length > 0) {
      try {
        await store.recordRejections(audit);
      } catch (e) {
        // The audit trail is not the quiz. Losing it is logged, not fatal.
        log.warn(`generate-quiz: could not record ${audit.length} rejection(s) — ${String(e)}`);
      }
    }
    if (accepted.length > 0) {
      const persisted = new Set(await store.saveQuestions(accepted));
      for (const q of accepted) {
        if (persisted.has(q.slot)) {
          filledNow.add(q.slot);
          stored += 1;
        } else {
          everRejected.add(q.slot);
          rejections.not_stored = (rejections.not_stored ?? 0) + 1;
          lastRejection.set(q.slot, { reason: "not_stored", detail: "validated, but the database did not store it" });
          log.warn(`generate-quiz: slot ${q.slot} validated but was not stored [check, ${which} prompt]`);
        }
      }
    }
    await store.setProgress(filledNow.size, slots.length);
    await store.recordBatch({
      returned: outcomes.filter((o) => o.answered).length,
      rejected: outcomes.filter((o) => o.answered && !o.question).length + (accepted.length - stored),
      empty: stored === 0,
      inputTokens: usage.input,
      outputTokens: usage.output,
      durationMs: deps.now() - batchStarted,
    });
    usage = { input: 0, output: 0 };
    batchStarted = deps.now();
    return stored;
  };

  /* ---------------------------------------------------------------- main pass */

  let cursor = 0;
  while (cursor < pending.length) {
    // Checked before starting a call, never in the middle of one.
    if (cursor > 0 && overBudget()) {
      if (!(await store.isLive())) throw new RunCancelled();
      try {
        await deps.handover({ batchSize: Number.isFinite(cap) ? cap : null });
        return { handedOver: true };
      } catch (e) {
        if (e instanceof GenerationError) {
          stopped = e;
          break;
        }
        throw e;
      }
    }

    const size = Math.min(
      cap,
      slotsThatFit(pending, cursor, deps.maxChunksPerCall, deps.maxSlotsPerCall),
    );
    await store.setPhase(
      "writing",
      pending.slice(cursor, cursor + size).map((s) => s.slot),
    );

    const attempt = await askWithHalving({
      items: pending,
      at: cursor,
      startSize: size,
      unit: "slot",
      call: (batch) => callModel(batch, false),
      onHalve: ({ at, from, to }) =>
        log.warn(`generate-quiz: call at ${at} truncated at ${from} slot(s), retrying at ${to}`),
    });

    if (!attempt.ok) {
      // The model could not be reached, or one slot cannot be answered in one
      // reply. Neither throws away what is already written.
      stopped = attempt.error;
      break;
    }

    // The smaller size sticks, but only if there WAS a truncation: a call that
    // simply had fewer slots left must not shrink every call after it.
    if (attempt.size < size) cap = attempt.size;

    await absorb(interpret(attempt.text, attempt.batch), false);
    cursor += attempt.batch.length;
  }

  /* -------------------------------------------------------------------- sweep */

  /** One slot by itself: the fallback, and the answer to silence. */
  const sweepOne = async (slot: Slot) => {
    await store.setPhase("covering", [slot.slot]);
    let result: { text: string; truncated: boolean };
    try {
      result = await callModel([slot], true);
    } catch (e) {
      if (e instanceof GenerationError) {
        log.warn(`generate-quiz sweep: slot ${slot.slot} refused — ${e.code}`);
        sweepRefused = true;
        return;
      }
      throw e;
    }
    if (result.truncated) {
      log.warn(`generate-quiz sweep: slot ${slot.slot} truncated`);
      return;
    }
    await absorb(interpret(result.text, [slot]), true);
  };

  /** Several unfilled slots in one call, then any the model ignored alone. */
  const sweepGroup = async (group: Slot[]) => {
    if (group.length === 1) return sweepOne(group[0]);
    await store.setPhase("covering", group.map((s) => s.slot));

    let result: { text: string; truncated: boolean };
    try {
      result = await callModel(group, true);
    } catch (e) {
      if (e instanceof GenerationError) {
        // The identical request one slot at a time would be refused the same
        // way, once per slot.
        log.warn(`generate-quiz sweep: group refused — ${e.code}`);
        sweepRefused = true;
        return;
      }
      throw e;
    }

    if (result.truncated) {
      log.warn(`generate-quiz sweep: group truncated, asking one slot at a time`);
      for (const slot of group) {
        if (overBudget() || sweepRefused) break;
        await sweepOne(slot);
      }
      return;
    }

    const outcomes = interpret(result.text, group);
    await absorb(outcomes, true);

    // Silence is not an answer: a slot the model never mentioned is asked
    // about by itself.
    for (const o of outcomes) {
      if (o.answered || overBudget() || sweepRefused) continue;
      const slot = group.find((s) => s.slot === o.slot);
      if (slot) await sweepOne(slot);
    }
  };

  if (!stopped) {
    const unfilled = pending.filter((s) => !filledNow.has(s.slot));
    for (const group of groupSlots(unfilled, deps.maxChunksPerCall, deps.maxSlotsPerCall)) {
      if (overBudget() || sweepRefused) break;
      await sweepGroup(group);
    }
  }

  /* ------------------------------------------------------------------- finish */

  await store.setPhase("finishing", null);

  const delivered = filledNow.size;
  const state = finishState({
    requested,
    slotCount: slots.length,
    delivered,
    stoppedCode: stopped?.code ?? null,
  });
  const missing = slots.filter((s) => !filledNow.has(s.slot)).map((s) => s.slot);

  const errorMessage = stopped
    ? stopped.message.slice(0, 500)
    : missing.length > 0
      ? `Questions not written for slots: ${missing.join(", ")}`
      : state.errorCode === "too_little_text"
        ? `Asked for ${requested}; the text supports ${slots.length}`
        : null;

  // Said by what actually happened. This used to warn "incomplete" whenever any
  // slot had been rejected, including ones the retry then recovered, so a
  // finished quiz was logged as unfinished: a log saying something the database
  // does not. Only a quiz that is not ready is incomplete.
  const recovered = [...everRejected].filter((s) => filledNow.has(s)).length;
  if (state.status === "ready") {
    log.info(
      `generate-quiz finished: ${delivered}/${slots.length} slots filled` +
        (recovered > 0
          ? `; ${recovered} slot(s) were rejected on a first attempt and recovered by retry ` +
            `(rejections ${JSON.stringify(rejections)})`
          : "") +
        `; evidence matches ${JSON.stringify(evidenceMatches)}`,
    );
  } else {
    // Each slot still missing, with why it LAST failed and who rejected it. A
    // false rejection by one of our checks and a real shortfall both end as
    // `partial`; this is the line that tells them apart.
    const lost = missing.map((s) => {
      const last = lastRejection.get(s);
      if (!last) return `slot ${s} never answered`;
      return (
        `slot ${s} ${last.reason} [${rejectedBy(last.reason)}]` +
        (last.detail ? ` (${last.detail})` : "")
      );
    });
    const byCheck = missing.filter((s) => {
      const r = lastRejection.get(s);
      return r && rejectedBy(r.reason) === "check";
    }).length;
    const byModel = missing.filter((s) => lastRejection.get(s)?.reason === "declined").length;
    log.warn(
      `generate-quiz incomplete: ${delivered}/${slots.length} slots filled` +
        (recovered > 0 ? `, ${recovered} recovered by retry` : "") +
        `; lost: ${lost.length > 0 ? lost.join("; ") : "none"}` +
        (lost.length > 0 ? ` — ${byCheck} to our checks, ${byModel} model declines` : "") +
        `; rejections ${JSON.stringify(rejections)}, ` +
        `evidence matches ${JSON.stringify(evidenceMatches)}` +
        (stopped ? `, stopped: ${stopped.code}` : `, ${state.errorCode}`),
    );
  }

  await store.finish({
    ...state,
    errorMessage,
    delivered,
    slotCount: slots.length,
    requested,
    rejections,
    evidenceMatches,
  });
  return { handedOver: false };
}

/**
 * The generation run: the loop every generator shares, with the model and the database handed in.
 *
 * A run is the same job whatever it produces: ask the model slice by slice, halve a batch that
 * truncates, sweep the slots that came back empty, hand the rest to a fresh worker when the time is
 * up, stop at once on a cancel, write what validated as it validates, and decide the final state from
 * counts. That is one behaviour, and every fix to it used to have to be made twice (quiz-run.ts and
 * flashcard-run.ts were copies on purpose until this existed).
 *
 * **What this is NOT: a `kind` switch.** Nothing in here asks which tool it is serving or branches on
 * the answer. Everything that differs between tools arrives as an ADAPTER (`RunVocab`): the words a
 * log line uses, how to build the prompt, how to resolve a reply (so the quiz's seed stays inside the
 * quiz's own `resolve`), where the valid item lives on an outcome, the tool's own columns on a
 * rejection row, and how to save. If this file ever needs `if (kind === ...)`, stop: that is two
 * different things wearing one coat, and they belong in two files.
 *
 * Progress is stateless: what has been written is what is stored, so a handover or a resume
 * recomputes what is still owed instead of carrying a cursor.
 *
 * quiz-run.ts and flashcard-run.ts are THIN SHIMS over this (vocabulary adaptation and nothing
 * else). A decision never belongs in a shim: it belongs here or in the tool.
 */
import type { Chunk } from "./citations.ts";
import {
  askWithHalving,
  type BlockSummary,
  describeBlocks,
  GenerationError,
  parseJsonObject,
  type Usage,
} from "./generation.ts";
import { rejectedBy, replyShape } from "./run-support.ts";
import { groupSlots, slotsThatFit } from "./slots.ts";

export type RunPhase = "writing" | "covering" | "finishing";

export type RunFinish = {
  status: "ready" | "partial" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  /** Items stored for this run, including any from an earlier invocation. */
  delivered: number;
  slotCount: number;
  requested: number;
  /** Why answered slots produced nothing, by reason. Counted, never hidden. */
  rejections: Record<string, number>;
  /** How each accepted piece of evidence matched, so a bad match can be traced. */
  evidenceMatches: Record<string, number>;
};

/** The fields of a rejection row every tool has; the tool's own columns come from `auditRow`. */
export type CommonRejection<R extends string> = {
  slot: number;
  attempt: "first" | "retry";
  reason: R;
  rejected_by: "model" | "check";
  detail: string | null;
  offending: string[] | null;
  evidence: string[] | null;
  chunk_id: string | null;
  chunk_page: number | null;
  chunk_text: string | null;
};

export type RunStore<I, Row> = {
  /**
   * Keeps the items that were rejected. "Watch the rejection rate" is a number with nothing to look at
   * unless the rejected item survives. A failure here must never fail the run: this is the audit
   * trail, not the product.
   */
  recordRejections(rows: Row[]): Promise<void>;
  /** The slots that already have a stored item. */
  filledSlots(): Promise<Set<number>>;
  /**
   * Written as each batch validates, which is what makes progress real. Returns the slots that were
   * ACTUALLY persisted. An item the database ignored is not delivered, and counting it would present
   * a run as complete that is not: the one claim this whole file exists not to make.
   */
  saveItems(items: I[]): Promise<number[]>;
  setProgress(done: number, total: number): Promise<void>;
  /** Also the heartbeat: the write bumps updated_at. */
  setPhase(phase: RunPhase, slots: number[] | null): Promise<void>;
  /**
   * `rejected` is TWO measures under one name: our validation checks AND validated items the database did
   * not store. See the caveat where it is computed, and `comment on column generation_runs.items_rejected`.
   */
  recordBatch(delta: {
    returned: number;
    rejected: number;
    empty: boolean;
    inputTokens: number;
    outputTokens: number;
    durationMs: number;
  }): Promise<void>;
  /** The swap, the prune, or the failure. Called once, at the very end. */
  finish(result: RunFinish): Promise<void>;
  /**
   * Is this run still the one the reader is waiting for? False once it has been cancelled (the
   * activity is no longer `processing`, or belongs to another run). Asked before every model call and
   * again after, so a cancel costs at most the one call already in flight.
   */
  isLive(): Promise<boolean>;
};

/**
 * Thrown to unwind a run that was cancelled. Deliberately NOT a `GenerationError`: those mean "the
 * model could not be reached" and are caught, counted and turned into a partial result. A cancelled
 * run writes nothing more: not a save, not a progress count, and above all not a `finish`, which would
 * overwrite the state the cancel just restored. ONE definition for every tool.
 */
export class RunCancelled extends Error {
  constructor() {
    super("run cancelled");
  }
}

export type RunDeps<I, Row> = {
  ask(
    system: string,
    user: string,
    maxTokens: number,
  ): Promise<{ text: string; truncated: boolean; usage?: Usage; blocks?: BlockSummary }>;
  store: RunStore<I, Row>;
  /** Hands the rest to a fresh worker. Throws GenerationError if refused. */
  handover(next: { batchSize: number | null }): Promise<void>;
  now(): number;
  startedAt: number;
  /** Start no new call after this much time has passed. */
  budgetMs: number;
  /** Chunks of text per call. Tuned from recorded token counts, not guessed. */
  maxChunksPerCall: number;
  /**
   * Items per call. Bounds what comes OUT, where `maxChunksPerCall` bounds what goes in. Also
   * untuned: raise it from measured output, not reasoning.
   */
  maxSlotsPerCall: number;
  maxOutputTokens: number;
  log: { info(message: string): void; warn(message: string): void };
};

export type RunInput<S> = {
  slots: S[];
  chunks: Chunk[];
  requested: number;
  /** The call size a previous invocation settled on after a truncation. */
  batchSize: number | null;
};

/** What the model's answer for one slot came to. The shape both tools' outcomes already have. */
export type RunOutcome<R extends string> = {
  slot: number;
  answered: boolean;
  rejected?: R;
  detail?: string;
  values?: string[];
  attempted?: { evidence: string[]; chunk_id: string | null };
};

/**
 * Everything that differs between tools, as INPUTS (never as a flag the loop asks about).
 * `S` is the tool's slot, `I` its valid item, `O` its outcome, `R` its rejection reasons, `X` the
 * columns of its own that go on a rejection row.
 */
export type RunVocab<
  S extends { slot: number; chunkIds: string[] },
  I extends { slot: number; evidence: { match: string }[] },
  O extends RunOutcome<R>,
  R extends string,
  X extends Record<string, unknown>,
> = {
  /** The function's name, the prefix of every log line: "generate-quiz". */
  fn: string;
  /** What one item is called in a log line: "question", "card". */
  item: string;
  /** The same, capitalised and plural, for the line that names missing slots: "Questions". */
  Items: string;
  /** The system prompt for a first attempt or a retry (with a note per slot being retried). */
  prompt(retry: boolean, notes: string[]): string;
  /** One line telling the model why a slot failed, for the retry prompt. */
  retryNote(slot: number, reason: R, values?: string[]): string;
  /** The user message: the slots and the text each owns. */
  renderSlots(batch: S[], chunkById: Map<string, Chunk>): string;
  /** Resolves a parsed reply against a batch. Anything the tool needs besides these is closed over. */
  resolve(reply: Record<string, unknown>, batch: S[], chunks: Chunk[]): O[];
  /** The valid item an outcome carries, if it carries one. */
  itemOf(o: O): I | undefined;
  /** The tool's own columns on a rejection row. */
  auditRow(o: O): X;
  /**
   * The final state, decided from counts. The tool's own because the error codes it stores are its own
   * words (`questions_not_written`, `no_valid_questions` vs `cards_not_written`, `no_valid_cards`): a
   * difference the differential test caught, and one the database and the logs show.
   */
  finishState(a: {
    requested: number;
    slotCount: number;
    delivered: number;
    stoppedCode: string | null;
  }): { status: "ready" | "partial" | "failed"; errorCode: string | null };
};

export async function runGeneration<
  S extends { slot: number; chunkIds: string[] },
  I extends { slot: number; evidence: { match: string }[] },
  O extends RunOutcome<R>,
  R extends string,
  X extends Record<string, unknown>,
>(
  input: RunInput<S>,
  deps: RunDeps<I, CommonRejection<R> & X>,
  v: RunVocab<S, I, O, R, X>,
): Promise<{ handedOver: boolean; cancelled?: boolean }> {
  try {
    return await runInner(input, deps, v);
  } catch (e) {
    if (e instanceof RunCancelled) {
      deps.log.info(`${v.fn}: run was cancelled, stopping without writing anything more`);
      return { handedOver: false, cancelled: true };
    }
    throw e;
  }
}

async function runInner<
  S extends { slot: number; chunkIds: string[] },
  I extends { slot: number; evidence: { match: string }[] },
  O extends RunOutcome<R>,
  R extends string,
  X extends Record<string, unknown>,
>(
  input: RunInput<S>,
  deps: RunDeps<I, CommonRejection<R> & X>,
  v: RunVocab<S, I, O, R, X>,
): Promise<{ handedOver: boolean }> {
  const { slots, chunks, requested } = input;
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
  const lastRejection = new Map<number, { reason: R | "not_stored"; detail?: string; values?: string[] }>();
  const evidenceMatches: Record<string, number> = {};
  let usage = { input: 0, output: 0 };
  let batchStarted = deps.now();

  const overBudget = () => deps.now() - deps.startedAt > deps.budgetMs;

  /** One model call, with its tokens counted whether or not it was kept. */
  const callModel = async (batch: S[], retry: boolean) => {
    // Before the call: a cancelled run asks the model nothing more.
    if (!(await store.isLive())) throw new RunCancelled();
    const t0 = deps.now();
    // The retry says WHY each slot failed. A reason that is only a log line
    // helps whoever reads the log; the model needs it too.
    const notes = retry
      ? batch.flatMap((s) => {
          const last = lastRejection.get(s.slot);
          return last && last.reason !== "not_stored"
            ? [v.retryNote(s.slot, last.reason, last.values)]
            : [];
        })
      : [];
    const system = v.prompt(retry, notes);
    const user = v.renderSlots(batch, chunkById);
    const result = await deps.ask(system, user, deps.maxOutputTokens);
    // After the call: a reply that arrives for a cancelled run is thrown away
    // unread. It was already paid for; writing it would put items into a run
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
      `${v.fn} call (${retry ? "retry" : "first"} prompt): ` +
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

  const interpret = (text: string, batch: S[]): O[] => {
    let reply: Record<string, unknown>;
    try {
      reply = parseJsonObject(text);
    } catch (e) {
      // Not a failure of the run: the slots simply were not answered, and the
      // sweep asks about them again.
      log.warn(`${v.fn}: reply unparseable — ${String(e)}`);
      return batch.map((s) => ({ slot: s.slot, answered: false }) as O);
    }
    return v.resolve(reply, batch, chunks);
  };

  /** Store what validated, count what did not, and report the batch. */
  const absorb = async (outcomes: O[], retry: boolean): Promise<number> => {
    const which = retry ? "retry" : "first";
    const accepted: I[] = [];
    const audit: (CommonRejection<R> & X)[] = [];
    for (const o of outcomes) {
      const made = v.itemOf(o);
      if (made) {
        accepted.push(made);
        lastRejection.delete(o.slot);
        for (const item of made.evidence) {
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
          // The tool's own columns (the quiz's stem and correct answer; the flashcards' question,
          // answer and the model's stated reason for declining).
          ...v.auditRow(o),
          evidence: o.attempted?.evidence ?? null,
          chunk_id: o.attempted?.chunk_id ?? null,
          chunk_page: chunk?.page ?? null,
          chunk_text: chunk?.text ?? null,
        } as CommonRejection<R> & X);
        // The reason, the offending value and who rejected it. Values are counts,
        // lengths, types, opaque ids, numeric tokens and the label of the
        // phrasing that matched — never the item's words or the document's.
        log.warn(
          `${v.fn}: slot ${o.slot} produced no ${v.item} — ${o.rejected} ` +
            `[${rejectedBy(o.rejected)}, ${which} prompt]` +
            (o.detail ? `: ${o.detail}` : ""),
        );
      } else if (!o.answered) {
        log.warn(`${v.fn}: slot ${o.slot} had no entry in the reply [${which} prompt]`);
      }
    }
    let stored = 0;
    if (audit.length > 0) {
      try {
        await store.recordRejections(audit);
      } catch (e) {
        // The audit trail is not the product. Losing it is logged, not fatal.
        log.warn(`${v.fn}: could not record ${audit.length} rejection(s) — ${String(e)}`);
      }
    }
    if (accepted.length > 0) {
      const persisted = new Set(await store.saveItems(accepted));
      for (const q of accepted) {
        if (persisted.has(q.slot)) {
          filledNow.add(q.slot);
          stored += 1;
        } else {
          everRejected.add(q.slot);
          rejections.not_stored = (rejections.not_stored ?? 0) + 1;
          lastRejection.set(q.slot, { reason: "not_stored", detail: "validated, but the database did not store it" });
          log.warn(`${v.fn}: slot ${q.slot} validated but was not stored [check, ${which} prompt]`);
        }
      }
    }
    await store.setProgress(filledNow.size, slots.length);
    await store.recordBatch({
      returned: outcomes.filter((o) => o.answered).length,
      // CAVEAT, READ BEFORE USING THE FIGURE: this one number is two different things. It counts items our
      // own validation checks rejected AND items that validated and then were not stored (a database drop,
      // `accepted.length - stored`). It is written to `generation_runs.items_rejected` as a single figure,
      // so a rise can mean the model is writing worse items OR the database is losing writes. Tell them
      // apart from the log lines: `produced no ...` is a check, `validated but was not stored` is the
      // database (and `rejections.not_stored` in the finish line counts the second kind alone).
      rejected: outcomes.filter((o) => o.answered && !v.itemOf(o)).length + (accepted.length - stored),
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
        log.warn(`${v.fn}: call at ${at} truncated at ${from} slot(s), retrying at ${to}`),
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
  const sweepOne = async (slot: S) => {
    await store.setPhase("covering", [slot.slot]);
    let result: { text: string; truncated: boolean };
    try {
      result = await callModel([slot], true);
    } catch (e) {
      if (e instanceof GenerationError) {
        log.warn(`${v.fn} sweep: slot ${slot.slot} refused — ${e.code}`);
        sweepRefused = true;
        return;
      }
      throw e;
    }
    if (result.truncated) {
      log.warn(`${v.fn} sweep: slot ${slot.slot} truncated`);
      return;
    }
    await absorb(interpret(result.text, [slot]), true);
  };

  /** Several unfilled slots in one call, then any the model ignored alone. */
  const sweepGroup = async (group: S[]) => {
    if (group.length === 1) return sweepOne(group[0]);
    await store.setPhase("covering", group.map((s) => s.slot));

    let result: { text: string; truncated: boolean };
    try {
      result = await callModel(group, true);
    } catch (e) {
      if (e instanceof GenerationError) {
        // The identical request one slot at a time would be refused the same
        // way, once per slot.
        log.warn(`${v.fn} sweep: group refused — ${e.code}`);
        sweepRefused = true;
        return;
      }
      throw e;
    }

    if (result.truncated) {
      log.warn(`${v.fn} sweep: group truncated, asking one slot at a time`);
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
  const state = v.finishState({
    requested,
    slotCount: slots.length,
    delivered,
    stoppedCode: stopped?.code ?? null,
  });
  const missing = slots.filter((s) => !filledNow.has(s.slot)).map((s) => s.slot);

  const errorMessage = stopped
    ? stopped.message.slice(0, 500)
    : missing.length > 0
      ? `${v.Items} not written for slots: ${missing.join(", ")}`
      : state.errorCode === "too_little_text"
        ? `Asked for ${requested}; the text supports ${slots.length}`
        : null;

  // Said by what actually happened. This used to warn "incomplete" whenever any
  // slot had been rejected, including ones the retry then recovered, so a
  // finished run was logged as unfinished: a log saying something the database
  // does not. Only a run that is not ready is incomplete.
  const recovered = [...everRejected].filter((s) => filledNow.has(s)).length;
  if (state.status === "ready") {
    log.info(
      `${v.fn} finished: ${delivered}/${slots.length} slots filled` +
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
      `${v.fn} incomplete: ${delivered}/${slots.length} slots filled` +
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

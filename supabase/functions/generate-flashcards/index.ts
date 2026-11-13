/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * generate-flashcards
 *
 * Writes a set from a document: one card owed from each equal slice of
 * the text, each carrying the page it came from and a sentence copied from it.
 *
 * This file is glue. The decisions that matter — how the document is divided,
 * what makes a card valid, when a set is complete — are in _shared/flashcards.ts
 * and the shared loop in _shared/run-core.ts (through the thin shim
 * _shared/flashcard-run.ts), where they are tested with the model and the
 * database faked. What is here is what cannot be: the request, the guards, and
 * the statements that touch Supabase.
 *
 * MIRRORED with generate-quiz/index.ts: the one place (with the request files) where the
 * mirroring rule still applies. A fix here MUST be made in generate-quiz/index.ts in the same
 * commit unless it is about what only flashcards do (the session delete after a swap). The glue has
 * NO automated coverage and cannot be merged until it has some (CLAUDE.md, "The run merge").
 *
 * Three answers are given before any model call is made, because discovering
 * them after the credit is spent is the worst place to find out:
 *   - `capacity`   how many cards this text can support
 *   - `exceeds_capacity`  asked for more than that (422)
 *   - `would_replace`     a set exists and `replace` was not sent (409)
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { chunkPages } from "../_shared/citations.ts";
import {
  callClaudeDetailed,
  GenerationError,
  MODEL,
  selfInvoke,
} from "../_shared/generation.ts";
import { planCancel, planFailure, planSwap, CANCELLED_CODE } from "../_shared/flashcard-cancel.ts";
import { claimActivity, isRunning, RUNNING_WINDOW_MS } from "../_shared/claim.ts";
import { supabaseClaimStore } from "../_shared/claim-store.ts";
import {
  allocateSlots,
  inFlightPosition,
  planPositions,
  finishState,
  flashcardCapacity,
} from "../_shared/flashcards.ts";
import {
  decideStart,
  parseScope,
  type FlashcardConfig,
  type Scope,
} from "../_shared/flashcard-request.ts";
import { runFlashcards, type FlashcardsFinish, type FlashcardStore } from "../_shared/flashcard-run.ts";
import { loadRecordingUnits, recordingDb } from "../_shared/transcript-store.ts";
import { partsDb } from "../_shared/text-store.ts";
import { isTimedMedia, sameScope, scopeFromColumns, type TimeScope } from "../_shared/transcript-units.ts";

/** Bump when the prompt changes, so rejection rates stay comparable. */
const PROMPT_VERSION = "flashcards-slotted-2026-10-06b";

/**
 * Chunks of text per call. **A starting point, not a tuned number.** Output
 * scales with the number of cards, not with the text, so a call can carry
 * more than the summary's eight — but truncation halving hides a batch that is
 * too large as "working, just slower and twice the cost". Every run records its
 * input and output tokens on generation_runs; raise this from a measured figure
 * on a real document, not from reasoning.
 */
const MAX_CHUNKS_PER_CALL = 15;

/**
 * Questions per call. **Also a starting point, not a tuned number.** Chunks
 * bound what goes in; this bounds what comes out, and a reply that outgrows
 * MAX_OUTPUT_TOKENS is truncated and redone, which is paid for twice. The first
 * real run wrote 3139 output tokens for five slots against a 4000 ceiling, so
 * four was chosen to leave headroom. That is one run, on one small document,
 * and the batch call and the retry call that followed it use different prompts,
 * so no per-card rate has been derived from them. Raise or lower this from
 * the token counts on `generation_runs` and the reply shape in the logs, after a
 * run that exercises batching.
 */
const MAX_SLOTS_PER_CALL = 4;

/** The per-reply ceiling, flat, for the reasons given in generate-summary. */
const MAX_OUTPUT_TOKENS = 4000;

/** Start no new call after this. A worker is killed at 150s. */
const BUDGET_MS = 90_000;

type Job = {
  sourceId: string;
  userId: string;
  activityId: string;
  /** The generation_runs row, for telemetry. One per attempt. */
  runId: string;
  /** The flashcard_sets row: the set itself, which a resume shares across attempts. */
  setRunId: string;
  /** The call size a truncation settled on, carried across a handover. */
  batchSize?: number | null;
  /** The source is timed media: see `run()` and `_shared/transcript-store.ts`. Rides the handover on the job. */
  recording?: boolean;
  /** The source has PARTS (pasted text, or a .txt or .docx file): the run is handed `partsDb` (`_shared/text-store.ts`). Rides the handover. */
  parts?: boolean;
  /** The part of the recording the reader picked, read ONCE when the run started (null: the whole). Rides the handover, so a continuation cuts the transcript as the run it continues did. */
  range?: TimeScope | null;
};

/** The chunks of the source that fall inside the scope, in order. */
async function loadChunks(
  db: ReturnType<typeof serviceClient>,
  sourceId: string,
  scope: Scope,
) {
  const { data: pages } = await db
    .from("source_pages")
    .select("page, text")
    .eq("source_id", sourceId)
    .order("page");
  const inScope = (pages ?? []).filter(
    (p) => scope.kind === "document" || (p.page >= scope.from_page && p.page <= scope.to_page),
  );
  return { hasPages: (pages ?? []).length > 0, chunks: chunkPages(inScope) };
}

function supabaseFlashcardStore(
  db: ReturnType<typeof serviceClient>,
  job: Job,
): FlashcardStore {
  const { activityId, setRunId, runId } = job;

  /**
   * Is this run still the one the reader is waiting for? A cancel moves the
   * activity out of `processing` (and a newer run replaces `run_id`), so either
   * says "stop". One read, in the same region as the database.
   */
  const isLive = async () => {
    const { data } = await db
      .from("activities")
      .select("status, run_id")
      .eq("id", activityId)
      .maybeSingle();
    return !!data && data.run_id === runId && (data.status === "processing" || data.status === "pending");
  };

  return {
    isLive,

    async filledSlots() {
      const { data } = await db
        .from("flashcards")
        .select("slot")
        .eq("run_id", setRunId);
      return new Set((data ?? []).map((r: { slot: number }) => r.slot));
    },

    async saveCards(cards) {
      // Written at an in-flight position, far above any real one, so a resume
      // can never collide with the numbering a finished run was compacted to.
      // A slot that is somehow written twice is ignored on (run_id, slot).
      // What comes back is what was really stored: an ignored row is not
      // returned, and the caller must not count it as delivered.
      const { data, error } = await db
        .from("flashcards")
        .upsert(
          cards.map((c) => ({
            activity_id: activityId,
            run_id: setRunId,
            position: inFlightPosition(c.slot),
            slot: c.slot,
            question: c.question,
            answer: c.answer,
            explanation: c.explanation,
            // [{text, match}, ...]: each sentence exactly as it matched.
            evidence: c.evidence,
            page: c.page,
          })),
          { onConflict: "run_id,slot", ignoreDuplicates: true },
        )
        .select("slot");
      if (error) throw new Error(`Could not store cards: ${error.message}`);
      return (data ?? []).map((r: { slot: number }) => r.slot);
    },

    async recordRejections(rows) {
      const { error } = await db.from("flashcard_rejections").insert(
        rows.map((r) => ({
          run_id: runId,
          set_run_id: job.setRunId,
          source_id: job.sourceId,
          user_id: job.userId,
          ...r,
        })),
      );
      if (error) throw new Error(error.message);
    },

    async setProgress(done, total) {
      await db
        .from("activities")
        .update({ progress_done: done, progress_total: total })
        .eq("id", activityId);
    },

    // Also the heartbeat: the write bumps updated_at, which is what keeps a
    // busy run from being called stalled and restarted on top of itself.
    async setPhase(phase, slots) {
      await db
        .from("activities")
        .update({ phase, phase_pages: slots })
        .eq("id", activityId);
    },

    async recordBatch(d) {
      const { data: cur } = await db
        .from("generation_runs")
        .select(
          "items_returned, items_rejected, batches_run, batches_empty, input_tokens, output_tokens, duration_ms",
        )
        .eq("id", runId)
        .maybeSingle();
      await db
        .from("generation_runs")
        .update({
          items_returned: (cur?.items_returned ?? 0) + d.returned,
          items_rejected: (cur?.items_rejected ?? 0) + d.rejected,
          batches_run: (cur?.batches_run ?? 0) + 1,
          batches_empty: (cur?.batches_empty ?? 0) + (d.empty ? 1 : 0),
          input_tokens: Number(cur?.input_tokens ?? 0) + d.inputTokens,
          output_tokens: Number(cur?.output_tokens ?? 0) + d.outputTokens,
          duration_ms: (cur?.duration_ms ?? 0) + d.durationMs,
        })
        .eq("id", runId);
    },

    async finish(r: FlashcardsFinish) {
      // A cancelled run does not finish. The cancel has already put the activity
      // back and deleted what this run wrote; a late failure from a worker that
      // was mid-call (its save hit a deleted row) must not overwrite that.
      if (!(await isLive())) {
        console.log("generate-flashcards: finish skipped, the run is no longer live (cancelled)");
        return;
      }
      const { data: act } = await db
        .from("activities")
        .select("live_set_run_id")
        .eq("id", activityId)
        .single();
      const idle = { phase: null, phase_pages: null };

      if (r.status === "failed") {
        // The reader's older set, if there is one, was never touched: that is the
        // point of writing a replacement beside it. So a failed run must not leave
        // them unable to reach it (Sam's ruling, 5 Oct 2026): the activity is
        // RESTORED to what that set is, carrying a code that says the newest run
        // did not work, and the screen says so once. Only with nothing readable
        // behind it is this a plain failure.
        const liveRunId = (act?.live_set_run_id as string | null) ?? null;
        let liveSlotCount: number | null = null;
        let liveCardCount: number | null = null;
        if (liveRunId) {
          const { data: live } = await db
            .from("flashcard_sets")
            .select("slot_count")
            .eq("run_id", liveRunId)
            .maybeSingle();
          if (live) {
            liveSlotCount = live.slot_count;
            const { count } = await db
              .from("flashcards")
              .select("id", { count: "exact", head: true })
              .eq("run_id", liveRunId);
            liveCardCount = count ?? 0;
          }
        }
        const plan = planFailure({
          liveRunId,
          liveCardCount,
          liveSlotCount,
          setRunId,
          errorMessage: r.errorMessage ?? r.errorCode ?? "",
        });

        if (plan.kind === "restore") {
          // Flip first, conditionally (a cancel that landed since the check above
          // must not be overwritten), and only then delete what this run wrote.
          const { data: restored } = await db
            .from("activities")
            .update(plan.activity)
            .eq("id", activityId)
            .in("status", ["processing", "pending"])
            .select("id");
          if (!restored?.length) return;
          if (plan.deleteSetRunId) {
            await db.from("flashcard_sets").delete().eq("run_id", plan.deleteSetRunId);
          }
          console.log(
            `generate-flashcards: run failed (${r.errorCode}), restored the older set as ${plan.activity.status}`,
          );
          await db.from("generation_runs").update({ error_code: r.errorCode }).eq("id", runId);
          return;
        }

        // Nothing worth keeping from this run. Delete it — the cascade takes
        // anything under it — unless it is the set the reader can open.
        if (act?.live_set_run_id !== setRunId) {
          await db.from("flashcard_sets").delete().eq("run_id", setRunId);
        }
        // Conditional on the run still being the one going: if a cancel landed
        // since the check above, this must not overwrite what it restored.
        const { data: flipped } = await db
          .from("activities")
          .update({
            status: "failed",
            error_code: r.errorCode,
            error_message: r.errorMessage,
            progress_done: r.delivered,
            progress_total: r.slotCount,
            ...idle,
          })
          .eq("id", activityId)
          .in("status", ["processing", "pending"])
          .select("id");
        if (!flipped?.length) return;
      } else {
        // Number the cards 1..N in the order of the document: a set that
        // came up short should read 1, 2, 3, not 1, 2, 5. Applied one update at
        // a time, in two phases, so the unique position is never violated.
        const { data: rows } = await db
          .from("flashcards")
          .select("id, slot, position")
          .eq("run_id", setRunId);
        for (const u of planPositions(rows ?? [])) {
          await db.from("flashcards").update({ position: u.position }).eq("id", u.id);
        }

        // The swap: this run becomes the one the reader opens, then the others
        // are pruned. Pruning is one delete and the cascade does the rest.
        // The swap is conditional, and the prune happens only if it applied. A
        // cancel that landed in this window has already restored the old set;
        // pruning "everything that is not this run" then would delete the set the
        // reader still has, and leave them with none.
        const { data: swapped } = await db
          .from("activities")
          .update({
            live_set_run_id: setRunId,
            status: r.status,
            error_code: r.errorCode,
            error_message: r.errorMessage,
            progress_done: r.delivered,
            progress_total: r.slotCount,
            ...idle,
          })
          .eq("id", activityId)
          .in("status", ["processing", "pending"])
          .select("id");
        if (!swapped?.length) return;
        // A replacement ends the reader's sessions with the old deck, EXPLICITLY:
        // nothing cascades to them from the set (they belong to the activity), and the
        // "session in progress" lock that used to refuse this run is gone. A resume
        // keeps the same live set and keeps its sessions (planSwap).
        const swap = planSwap({ liveRunId: (act?.live_set_run_id as string | null) ?? null, setRunId });
        if (swap.deleteSessions) {
          const { error: sessionError } = await db
            .from("flashcard_sessions")
            .delete()
            .eq("activity_id", activityId);
          if (sessionError) {
            console.error(`generate-flashcards: could not delete sessions: ${sessionError.message}`);
          }
        }
        await db
          .from("flashcard_sets")
          .delete()
          .eq("activity_id", activityId)
          .neq("run_id", setRunId);
      }

      await db
        .from("generation_runs")
        .update({ error_code: r.errorCode })
        .eq("id", runId);
    },
  };
}

async function run(job: Job) {
  const rawDb = serviceClient();
  // A document's run is handed the service client itself, exactly as before. Timed media's is handed the same client behind
  // the unit/time translation shared with the summary and the quiz (`_shared/transcript-store.ts`).
  const db = job.recording
    ? recordingDb(rawDb, await loadRecordingUnits(rawDb, job.sourceId, job.range ?? null), { keepPhasePages: true })
    : job.parts
      ? partsDb(rawDb)
      : rawDb;
  const store = supabaseFlashcardStore(db, job);
  const started = Date.now();

  // An unexpected failure is reported through the same finish as any other, so
  // it keeps what was written and cleans up what should not stay.
  const abort = async (code: string, message: string, cfg?: FlashcardConfig) => {
    console.error(`generate-flashcards ${code}: ${message}`);
    const { count } = await db
      .from("flashcards")
      .select("id", { count: "exact", head: true })
      .eq("run_id", job.setRunId);
    const delivered = count ?? 0;
    const state = finishState({
      requested: cfg?.requested_count ?? 0,
      slotCount: cfg?.slot_count ?? 0,
      delivered,
      stoppedCode: code,
    });
    await store.finish({
      ...state,
      errorMessage: message.slice(0, 500),
      delivered,
      slotCount: cfg?.slot_count ?? 0,
      requested: cfg?.requested_count ?? 0,
      rejections: {},
      evidenceMatches: {},
    });
  };

  let cfg: FlashcardConfig | undefined;
  try {
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return abort("no_api_key", "ANTHROPIC_API_KEY is not set");

    const { data: row } = await db
      .from("flashcard_sets")
      .select("title, requested_count, scope, slot_count")
      .eq("run_id", job.setRunId)
      .maybeSingle();
    if (!row) return abort("generation_failed", "The set row is missing");
    cfg = row as FlashcardConfig;

    const { chunks } = await loadChunks(db, job.sourceId, cfg.scope);
    if (chunks.length === 0) return abort("no_text", "Source has no extracted text", cfg);

    // Seeded by the set's own id, so every invocation rebuilds the identical
    // slots and the identical option order.
    const slots = allocateSlots(chunks, cfg.requested_count);

    await runFlashcards(
      {
        slots,
        chunks,
        requested: cfg.requested_count,
        batchSize: job.batchSize ?? null,
      },
      {
        store,
        startedAt: started,
        budgetMs: BUDGET_MS,
        maxChunksPerCall: MAX_CHUNKS_PER_CALL,
        maxSlotsPerCall: MAX_SLOTS_PER_CALL,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        now: () => Date.now(),
        log: {
          info: (m) => console.log(m),
          warn: (m) => console.warn(m),
        },
        ask: (system, user, maxTokens) => callClaudeDetailed(apiKey, system, user, maxTokens, {
            thinking: "default",
          }),
        handover: (next) =>
          selfInvoke("generate-flashcards", { ...job, batchSize: next.batchSize }),
      },
    );
  } catch (e) {
    if (e instanceof GenerationError) return abort(e.code, e.message, cfg);
    await abort("generation_failed", e instanceof Error ? e.message : String(e), cfg);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Missing Authorization header" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Expected a JSON body" }, 400);
  }

  // A continuation carries the service role key, which only this project has.
  const isContinuation =
    body.internal === true &&
    auth === `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`;

  if (isContinuation) {
    const job = body as unknown as Job;
    if (!job.sourceId || !job.activityId || !job.setRunId) {
      return json({ error: "Bad continuation" }, 400);
    }
    console.log(
      `generate-flashcards handover: source=${job.sourceId} activity=${job.activityId} ` +
        `set=${job.setRunId} run=${job.runId} batchSize=${job.batchSize ?? "none"}`,
    );
    EdgeRuntime.waitUntil(run(job));
    return json({ status: "processing" }, 202);
  }

  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);

  // RLS is the ownership check.
  const caller = callerClient(auth);
  const { data: source } = await caller
    .from("sources")
    .select("id, user_id, status, page_count, kind, has_parts, range_start_ms, range_end_ms")
    .eq("id", sourceId)
    .single();

  if (!source) return json({ error: "Not found" }, 404);
  if (source.status !== "ready") {
    return json({ error: `Source is ${source.status}, not ready` }, 409);
  }

  const db = serviceClient();

  /* Cancel. The first control in the product that stops something costing real
     money, so what it leaves is decided by `planCancel` (tested) and applied here
     in an order that cannot strand the reader: the activity is flipped FIRST, so
     the worker's next `isLive` check says stop; only then is the run's own set
     deleted. The flip is conditional on the run still going, which is also how a
     cancel that loses a race to a finishing run is told so (409) and does nothing. */
  if (body.action === "cancel") {
    const { data: act } = await db
      .from("activities")
      .select("id, status, live_set_run_id")
      .eq("source_id", sourceId)
      .eq("kind", "flashcards")
      .maybeSingle();
    if (!act) return json({ error: "not_running" }, 409);

    const { data: sets } = await db.from("flashcard_sets").select("run_id").eq("activity_id", act.id);
    let liveSlotCount: number | null = null;
    let liveCardCount: number | null = null;
    if (act.live_set_run_id) {
      const { data: live } = await db
        .from("flashcard_sets")
        .select("slot_count")
        .eq("run_id", act.live_set_run_id)
        .maybeSingle();
      if (live) {
        liveSlotCount = live.slot_count;
        const { count } = await db
          .from("flashcards")
          .select("id", { count: "exact", head: true })
          .eq("run_id", act.live_set_run_id);
        liveCardCount = count ?? 0;
      }
    }

    const plan = planCancel({
      status: act.status,
      liveRunId: act.live_set_run_id,
      setRunIds: (sets ?? []).map((q: { run_id: string }) => q.run_id),
      liveCardCount,
      liveSlotCount,
    });
    if (plan.kind === "not_running") return json({ error: "not_running" }, 409);

    const { data: flipped } = await db
      .from("activities")
      .update(plan.activity)
      .eq("id", act.id)
      .in("status", ["processing", "pending"])
      .select("run_id");
    if (!flipped?.length) return json({ error: "not_running" }, 409);

    if (plan.deleteSetRunIds.length > 0) {
      await db.from("flashcard_sets").delete().in("run_id", plan.deleteSetRunIds);
    }
    const cancelledRun = flipped[0].run_id;
    if (cancelledRun) {
      await db.from("generation_runs").update({ error_code: CANCELLED_CODE }).eq("id", cancelledRun);
    }
    console.log(
      `generate-flashcards cancelled: activity=${act.id} run=${cancelledRun} ` +
        `restored=${plan.activity.status} deleted=${plan.deleteSetRunIds.length}`,
    );
    return json({ status: plan.activity.status }, 200);
  }

  /* A retry on a partial set resumes the SAME run and fills only the missing
     slots, using the settings that run was made with. Anything else is a new
     set, which replaces the old one only when the caller says so. */
  const resume = body.resume === true;

  const recording = isTimedMedia(source.kind);
  // The part of the recording this run will be built from, read once, here. A document has none.
  const range: TimeScope | null = recording ? scopeFromColumns(source.range_start_ms, source.range_end_ms) : null;
  let scope: Scope | undefined;
  let capacity = 0;
  if (!resume) {
    const parsed = parseScope(body.scope, source.page_count);
    if (typeof parsed === "string") return json({ error: parsed }, 400);
    scope = parsed;
    // Timed media is made into cards as a whole. Chapters as a scope are not ruled, and it has no pages or sections.
    if (recording && scope.kind !== "document") return json({ error: "scope must be document for timed media" }, 400);

    const { hasPages, chunks } = await loadChunks(
      recording ? recordingDb(db, await loadRecordingUnits(db, sourceId, range), { keepPhasePages: true }) : db,
      sourceId,
      scope,
    );
    if (!hasPages || chunks.length === 0) return json({ error: "no_text" }, 409);
    capacity = flashcardCapacity(chunks);

    // Free to answer — no model call — and the form needs it to offer a number
    // the text can actually support. Answered even while a set is running.
    if (body.action === "capacity") return json({ capacity }, 200);
  }

  const { data: prior } = await db
    .from("activities")
    .select("id, status, updated_at, live_set_run_id, scope_start_ms, scope_end_ms")
    .eq("source_id", sourceId)
    .eq("kind", "flashcards")
    .maybeSingle();

  let liveTitle: string | null = null;
  if (prior?.live_set_run_id) {
    const { data: live } = await db
      .from("flashcard_sets")
      .select("title")
      .eq("run_id", prior.live_set_run_id)
      .maybeSingle();
    liveTitle = live?.title ?? null;
  }

  // The order of the answers is the behaviour; see _shared/flashcard-request.ts.
  const decision = decideStart({
    body,
    scope,
    capacity,
    prior,
    liveTitle,
    windowMs: RUNNING_WINDOW_MS,
  });
  if (decision.kind === "refuse") {
    if (decision.body.error === "already_running") {
      console.log(`generate-flashcards refused: ${prior?.id} already running`);
    }
    return json(decision.body, decision.status);
  }

  const alreadyRunning = (activityId: string) =>
    json({ error: "already_running", status: "processing", activityId }, 409);

  let cfg: FlashcardConfig;
  let setRunId: string | null = null;

  if (decision.kind === "resume") {
    // A resume fills the missing slots of a deck that was cut a certain way, so it is a resume only if the source is still cut that way:
    // a range picked or changed since would put cards from two cuts in one deck (and a deck persists, with its due dates). The reader makes a new deck instead.
    if (!sameScope(scopeFromColumns(prior?.scope_start_ms, prior?.scope_end_ms), range)) return json({ error: "range_changed" }, 409);
    const { data: live } = await db
      .from("flashcard_sets")
      .select("title, requested_count, scope, slot_count")
      .eq("run_id", prior!.live_set_run_id)
      .maybeSingle();
    if (!live) return json({ error: "nothing_to_resume" }, 409);
    cfg = live as FlashcardConfig;
    setRunId = prior!.live_set_run_id;
  } else {
    cfg = decision.cfg;
  }

  let delivered = 0;
  if (resume && setRunId) {
    const { count } = await db
      .from("flashcards")
      .select("id", { count: "exact", head: true })
      .eq("run_id", setRunId);
    delivered = count ?? 0;
  }

  const claimed = await claimActivity({
    store: supabaseClaimStore(db, { sourceId, userId: source.user_id, kind: "flashcards" }),
    prior,
    values: {
      status: "processing",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
      error_code: null,
      error_message: null,
      progress_done: delivered,
      progress_total: cfg.slot_count,
      resume_cursor: null,
      phase: "writing",
      phase_pages: null,
      // What this run is built from, recorded when it claims the row.
      scope_start_ms: range?.startMs ?? null,
      scope_end_ms: range?.endMs ?? null,
    },
    windowMs: RUNNING_WINDOW_MS,
  });
  if (!claimed.ok) {
    if (claimed.reason === "error") return json({ error: claimed.message }, 500);
    console.log(
      claimed.via === "update"
        ? `generate-flashcards refused: ${claimed.activityId} claimed by another request`
        : "generate-flashcards refused: first-run insert lost the race",
    );
    return alreadyRunning(claimed.activityId);
  }
  const activityId = claimed.activityId;

  // The claim is won, so anything that fails from here must release it: left as
  // `processing`, it would refuse every retry for the next four minutes.
  const release = async (message: string) => {
    await db
      .from("activities")
      .update({
        status: "failed",
        error_code: "generation_failed",
        error_message: message.slice(0, 500),
        phase: null,
        phase_pages: null,
      })
      .eq("id", activityId);
  };

  const { data: runRow, error: runError } = await db
    .from("generation_runs")
    .insert({
      source_id: sourceId,
      user_id: source.user_id,
      kind: "flashcards",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
      activity_id: activityId,
    })
    .select("id")
    .single();
  if (runError || !runRow) {
    await release(runError?.message ?? "Could not record the run");
    return json({ error: "Could not start generation" }, 500);
  }

  if (!resume) {
    // The set's id is the first attempt's run id. It is written BEFORE any
    // card, because cards and sessions hang off it.
    setRunId = runRow.id;
    const { error: setError } = await db.from("flashcard_sets").insert({
      run_id: setRunId,
      activity_id: activityId,
      title: cfg.title,
      requested_count: cfg.requested_count,
      scope: cfg.scope,
      slot_count: cfg.slot_count,
    });
    if (setError) {
      await release(setError.message);
      return json({ error: "Could not start generation" }, 500);
    }
  }
  await db.from("activities").update({ run_id: runRow.id }).eq("id", activityId);

  console.log(
    `generate-flashcards start: source=${sourceId} activity=${activityId} run=${runRow.id} ` +
      `set=${setRunId} resuming=${resume} slots=${cfg.slot_count}`,
  );

  EdgeRuntime.waitUntil(
    run({
      sourceId,
      userId: source.user_id,
      activityId,
      runId: runRow.id,
      setRunId: setRunId!,
      ...(recording ? { recording: true, range } : {}),
      ...(source.has_parts ? { parts: true } : {}),
    }),
  );

  return json({ status: "processing", activityId, setRunId }, 202);
});

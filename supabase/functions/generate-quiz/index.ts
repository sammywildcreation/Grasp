/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * generate-quiz
 *
 * Writes a quiz from a document: one question owed from each equal slice of
 * the text, each carrying the page it came from and a sentence copied from it.
 *
 * This file is glue. The decisions that matter — how the document is divided,
 * what makes a question valid, when a quiz is complete — are in _shared/quiz.ts
 * and the shared loop in _shared/run-core.ts (through the thin shim
 * _shared/quiz-run.ts), where they are tested with the model and the
 * database faked. What is here is what cannot be: the request, the guards, and
 * the statements that touch Supabase.
 *
 * MIRRORED with generate-flashcards/index.ts: the one place (with the request files) where the
 * mirroring rule still applies. A fix here MUST be made in generate-flashcards/index.ts in the same
 * commit unless it is about what only the quiz does (the attempt lock, the thinking experiment). The
 * glue has NO automated coverage and cannot be merged until it has some (CLAUDE.md, "The run merge").
 *
 * Three answers are given before any model call is made, because discovering
 * them after the credit is spent is the worst place to find out:
 *   - `capacity`   how many questions this text can support
 *   - `exceeds_capacity`  asked for more than that (422)
 *   - `would_replace`     a quiz exists and `replace` was not sent (409)
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { chunkPages } from "../_shared/citations.ts";
import {
  callClaudeDetailed,
  type ThinkingMode,
  GenerationError,
  MODEL,
  selfInvoke,
} from "../_shared/generation.ts";
import { planCancel, planFailure, CANCELLED_CODE } from "../_shared/quiz-cancel.ts";
import { claimActivity, isRunning, RUNNING_WINDOW_MS } from "../_shared/claim.ts";
import { supabaseClaimStore } from "../_shared/claim-store.ts";
import {
  allocateSlots,
  inFlightPosition,
  planPositions,
  finishState,
  quizCapacity,
} from "../_shared/quiz.ts";
import {
  classifyClaimError,
  decideStart,
  parseScope,
  type QuizConfig,
  type Scope,
} from "../_shared/quiz-request.ts";
import { runQuiz, type QuizFinish, type QuizStore } from "../_shared/quiz-run.ts";
import { loadRecordingUnits, recordingDb } from "../_shared/transcript-store.ts";
import { partsDb } from "../_shared/text-store.ts";
import { isTimedMedia, sameScope, scopeFromColumns, type TimeScope } from "../_shared/transcript-units.ts";

/** Bump when the prompt changes, so rejection rates stay comparable. */
const PROMPT_VERSION = "quiz-slotted-2026-10-05";

/**
 * Chunks of text per call. **A starting point, not a tuned number.** Output
 * scales with the number of questions, not with the text, so a call can carry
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
 * so no per-question rate has been derived from them. Raise or lower this from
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
  /** The quizzes row: the quiz itself, which a resume shares across attempts. */
  quizRunId: string;
  /** The call size a truncation settled on, carried across a handover. */
  batchSize?: number | null;
  /** The thinking arm, carried across a handover so a run stays one arm. */
  thinking?: ThinkingMode;
  /** The source is a recording: see `run()` and `_shared/transcript-store.ts`. Rides the handover on the job. */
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

function supabaseQuizStore(
  db: ReturnType<typeof serviceClient>,
  job: Job,
): QuizStore {
  const { activityId, quizRunId, runId } = job;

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
        .from("quiz_questions")
        .select("slot")
        .eq("run_id", quizRunId);
      return new Set((data ?? []).map((r: { slot: number }) => r.slot));
    },

    async saveQuestions(questions) {
      // Written at an in-flight position, far above any real one, so a resume
      // can never collide with the numbering a finished run was compacted to.
      // A slot that is somehow written twice is ignored on (run_id, slot).
      // What comes back is what was really stored: an ignored row is not
      // returned, and the caller must not count it as delivered.
      const { data, error } = await db
        .from("quiz_questions")
        .upsert(
          questions.map((q) => ({
            activity_id: activityId,
            run_id: quizRunId,
            position: inFlightPosition(q.slot),
            slot: q.slot,
            kind: q.kind,
            difficulty: q.level,
            stem: q.stem,
            options: q.options,
            correct_option: q.correct_option,
            explanation: q.explanation,
            // [{text, match}, ...]: each sentence exactly as it matched.
            evidence: q.evidence,
            cite: q.cite,
          })),
          { onConflict: "run_id,slot", ignoreDuplicates: true },
        )
        .select("slot");
      if (error) throw new Error(`Could not store questions: ${error.message}`);
      return (data ?? []).map((r: { slot: number }) => r.slot);
    },

    async recordRejections(rows) {
      const { error } = await db.from("quiz_rejections").insert(
        rows.map((r) => ({
          run_id: runId,
          quiz_run_id: job.quizRunId,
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

    async finish(r: QuizFinish) {
      // A cancelled run does not finish. The cancel has already put the activity
      // back and deleted what this run wrote; a late failure from a worker that
      // was mid-call (its save hit a deleted row) must not overwrite that.
      if (!(await isLive())) {
        console.log("generate-quiz: finish skipped, the run is no longer live (cancelled)");
        return;
      }
      const { data: act } = await db
        .from("activities")
        .select("live_run_id")
        .eq("id", activityId)
        .single();
      const idle = { phase: null, phase_pages: null };

      if (r.status === "failed") {
        // The reader's older quiz, if there is one, was never touched: that is the
        // point of writing a replacement beside it. So a failed run must not leave
        // them unable to reach it (Sam's ruling, 5 Oct 2026): the activity is
        // RESTORED to what that quiz is, carrying a code that says the newest run
        // did not work, and the screen says so once. Only with nothing readable
        // behind it is this a plain failure.
        const liveRunId = (act?.live_run_id as string | null) ?? null;
        let liveSlotCount: number | null = null;
        let liveQuestionCount: number | null = null;
        if (liveRunId) {
          const { data: live } = await db
            .from("quizzes")
            .select("slot_count")
            .eq("run_id", liveRunId)
            .maybeSingle();
          if (live) {
            liveSlotCount = live.slot_count;
            const { count } = await db
              .from("quiz_questions")
              .select("id", { count: "exact", head: true })
              .eq("run_id", liveRunId);
            liveQuestionCount = count ?? 0;
          }
        }
        const plan = planFailure({
          liveRunId,
          liveQuestionCount,
          liveSlotCount,
          quizRunId,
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
          if (plan.deleteQuizRunId) {
            await db.from("quizzes").delete().eq("run_id", plan.deleteQuizRunId);
          }
          console.log(
            `generate-quiz: run failed (${r.errorCode}), restored the older quiz as ${plan.activity.status}`,
          );
          await db.from("generation_runs").update({ error_code: r.errorCode }).eq("id", runId);
          return;
        }

        // Nothing worth keeping from this run. Delete it — the cascade takes
        // anything under it — unless it is the quiz the reader can open.
        if (act?.live_run_id !== quizRunId) {
          await db.from("quizzes").delete().eq("run_id", quizRunId);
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
        // Number the questions 1..N in the order of the document: a quiz that
        // came up short should read 1, 2, 3, not 1, 2, 5. Applied one update at
        // a time, in two phases, so the unique position is never violated.
        const { data: rows } = await db
          .from("quiz_questions")
          .select("id, slot, position")
          .eq("run_id", quizRunId);
        for (const u of planPositions(rows ?? [])) {
          await db.from("quiz_questions").update({ position: u.position }).eq("id", u.id);
        }

        // The swap: this run becomes the one the reader opens, then the others
        // are pruned. Pruning is one delete and the cascade does the rest.
        // The swap is conditional, and the prune happens only if it applied. A
        // cancel that landed in this window has already restored the old quiz;
        // pruning "everything that is not this run" then would delete the quiz the
        // reader still has, and leave them with none.
        const { data: swapped } = await db
          .from("activities")
          .update({
            live_run_id: quizRunId,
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
        await db
          .from("quizzes")
          .delete()
          .eq("activity_id", activityId)
          .neq("run_id", quizRunId);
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
  // A document's run is handed the service client itself, exactly as before. A recording's is handed the same client
  // behind the unit/time translation shared with the summary (`_shared/transcript-store.ts`).
  const db = job.recording
    ? recordingDb(rawDb, await loadRecordingUnits(rawDb, job.sourceId, job.range ?? null), { keepPhasePages: true })
    : job.parts
      ? partsDb(rawDb)
      : rawDb;
  const store = supabaseQuizStore(db, job);
  const started = Date.now();

  // An unexpected failure is reported through the same finish as any other, so
  // it keeps what was written and cleans up what should not stay.
  const abort = async (code: string, message: string, cfg?: QuizConfig) => {
    console.error(`generate-quiz ${code}: ${message}`);
    const { count } = await db
      .from("quiz_questions")
      .select("id", { count: "exact", head: true })
      .eq("run_id", job.quizRunId);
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

  let cfg: QuizConfig | undefined;
  try {
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return abort("no_api_key", "ANTHROPIC_API_KEY is not set");

    const { data: row } = await db
      .from("quizzes")
      .select("title, question_type, difficulty, requested_count, scope, slot_count")
      .eq("run_id", job.quizRunId)
      .maybeSingle();
    if (!row) return abort("generation_failed", "The quiz row is missing");
    cfg = row as QuizConfig;

    const { chunks } = await loadChunks(db, job.sourceId, cfg.scope);
    if (chunks.length === 0) return abort("no_text", "Source has no extracted text", cfg);

    // Seeded by the quiz's own id, so every invocation rebuilds the identical
    // slots and the identical option order.
    const slots = allocateSlots(
      chunks,
      cfg.requested_count,
      cfg.question_type,
      cfg.difficulty,
      job.quizRunId,
    );

    await runQuiz(
      {
        slots,
        chunks,
        seed: job.quizRunId,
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
            thinking: job.thinking ?? "default",
          }),
        handover: (next) =>
          selfInvoke("generate-quiz", { ...job, batchSize: next.batchSize }),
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
    if (!job.sourceId || !job.activityId || !job.quizRunId) {
      return json({ error: "Bad continuation" }, 400);
    }
    console.log(
      `generate-quiz handover: source=${job.sourceId} activity=${job.activityId} ` +
        `quiz=${job.quizRunId} run=${job.runId} batchSize=${job.batchSize ?? "none"}`,
    );
    EdgeRuntime.waitUntil(run(job));
    return json({ status: "processing" }, 202);
  }

  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);

  // EXPERIMENT ONLY. `thinking: "disabled"` runs one quiz with the model's
  // reasoning off so it can be compared with the default. It is honoured only
  // while the function secret QUIZ_THINKING_EXPERIMENT is "1" and is refused
  // otherwise — never silently ignored, because a run must not claim an arm it
  // did not use. The product never sends it; the default path is untouched.
  let thinking: ThinkingMode = "default";
  if (body.thinking !== undefined && body.thinking !== "default") {
    if (body.thinking !== "disabled") return json({ error: "thinking is not valid" }, 400);
    if (Deno.env.get("QUIZ_THINKING_EXPERIMENT") !== "1") {
      return json({ error: "experiment_disabled" }, 400);
    }
    thinking = "disabled";
  }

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
     the worker's next `isLive` check says stop; only then is the run's own quiz
     deleted. The flip is conditional on the run still going, which is also how a
     cancel that loses a race to a finishing run is told so (409) and does nothing. */
  if (body.action === "cancel") {
    const { data: act } = await db
      .from("activities")
      .select("id, status, live_run_id")
      .eq("source_id", sourceId)
      .eq("kind", "quiz")
      .maybeSingle();
    if (!act) return json({ error: "not_running" }, 409);

    const { data: quizzes } = await db.from("quizzes").select("run_id").eq("activity_id", act.id);
    let liveSlotCount: number | null = null;
    let liveQuestionCount: number | null = null;
    if (act.live_run_id) {
      const { data: live } = await db
        .from("quizzes")
        .select("slot_count")
        .eq("run_id", act.live_run_id)
        .maybeSingle();
      if (live) {
        liveSlotCount = live.slot_count;
        const { count } = await db
          .from("quiz_questions")
          .select("id", { count: "exact", head: true })
          .eq("run_id", act.live_run_id);
        liveQuestionCount = count ?? 0;
      }
    }

    const plan = planCancel({
      status: act.status,
      liveRunId: act.live_run_id,
      quizRunIds: (quizzes ?? []).map((q: { run_id: string }) => q.run_id),
      liveQuestionCount,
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

    if (plan.deleteQuizRunIds.length > 0) {
      await db.from("quizzes").delete().in("run_id", plan.deleteQuizRunIds);
    }
    const cancelledRun = flipped[0].run_id;
    if (cancelledRun) {
      await db.from("generation_runs").update({ error_code: CANCELLED_CODE }).eq("id", cancelledRun);
    }
    console.log(
      `generate-quiz cancelled: activity=${act.id} run=${cancelledRun} ` +
        `restored=${plan.activity.status} deleted=${plan.deleteQuizRunIds.length}`,
    );
    return json({ status: plan.activity.status }, 200);
  }

  /* A retry on a partial quiz resumes the SAME run and fills only the missing
     slots, using the settings that run was made with. Anything else is a new
     quiz, which replaces the old one only when the caller says so. */
  const resume = body.resume === true;

  const recording = isTimedMedia(source.kind);
  // The part of a recording this run will be built from, read once, here. A document has none.
  const range: TimeScope | null = recording ? scopeFromColumns(source.range_start_ms, source.range_end_ms) : null;
  let scope: Scope | undefined;
  let capacity = 0;
  if (!resume) {
    const parsed = parseScope(body.scope, source.page_count);
    if (typeof parsed === "string") return json({ error: parsed }, 400);
    scope = parsed;
    // A recording is quizzed as a whole. Chapters as a scope are not ruled, and a recording has no pages or sections.
    if (recording && scope.kind !== "document") return json({ error: "scope must be document for a recording" }, 400);

    const { hasPages, chunks } = await loadChunks(
      recording ? recordingDb(db, await loadRecordingUnits(db, sourceId, range), { keepPhasePages: true }) : db,
      sourceId,
      scope,
    );
    if (!hasPages || chunks.length === 0) return json({ error: "no_text" }, 409);
    capacity = quizCapacity(chunks);

    // Free to answer — no model call — and the form needs it to offer a number
    // the text can actually support. Answered even while a quiz is running.
    if (body.action === "capacity") return json({ capacity }, 200);
  }

  const { data: prior } = await db
    .from("activities")
    .select("id, status, updated_at, live_run_id, scope_start_ms, scope_end_ms")
    .eq("source_id", sourceId)
    .eq("kind", "quiz")
    .maybeSingle();

  let liveTitle: string | null = null;
  if (prior?.live_run_id) {
    const { data: live } = await db
      .from("quizzes")
      .select("title")
      .eq("run_id", prior.live_run_id)
      .maybeSingle();
    liveTitle = live?.title ?? null;
  }

  // An attempt that has not finished. A run would delete it (a replacement) or
  // renumber it (a resume), so the run is refused and the reader told why.
  let attempt: { id: string } | null = null;
  if (prior) {
    const { data: open } = await db
      .from("quiz_attempts")
      .select("id")
      .eq("activity_id", prior.id)
      .is("finished_at", null)
      .limit(1)
      .maybeSingle();
    attempt = open ?? null;
  }

  // The order of the answers is the behaviour; see _shared/quiz-request.ts.
  const decision = decideStart({
    body,
    scope,
    capacity,
    prior,
    liveTitle,
    attempt,
    windowMs: RUNNING_WINDOW_MS,
  });
  if (decision.kind === "refuse") {
    if (decision.body.error === "already_running") {
      console.log(`generate-quiz refused: ${prior?.id} already running`);
    }
    return json(decision.body, decision.status);
  }

  const alreadyRunning = (activityId: string) =>
    json({ error: "already_running", status: "processing", activityId }, 409);

  let cfg: QuizConfig;
  let quizRunId: string | null = null;

  if (decision.kind === "resume") {
    // A resume fills the missing slots of a quiz that was cut a certain way, so it is a resume only if the source is still cut that way:
    // a range picked or changed since would put questions from two cuts in one quiz. The reader makes a new quiz instead.
    if (!sameScope(scopeFromColumns(prior?.scope_start_ms, prior?.scope_end_ms), range)) return json({ error: "range_changed" }, 409);
    const { data: live } = await db
      .from("quizzes")
      .select("title, question_type, difficulty, requested_count, scope, slot_count")
      .eq("run_id", prior!.live_run_id)
      .maybeSingle();
    if (!live) return json({ error: "nothing_to_resume" }, 409);
    cfg = live as QuizConfig;
    quizRunId = prior!.live_run_id;
  } else {
    cfg = decision.cfg;
  }

  let delivered = 0;
  if (resume && quizRunId) {
    const { count } = await db
      .from("quiz_questions")
      .select("id", { count: "exact", head: true })
      .eq("run_id", quizRunId);
    delivered = count ?? 0;
  }

  const claimed = await claimActivity({
    store: supabaseClaimStore(db, { sourceId, userId: source.user_id, kind: "quiz" }),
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
    if (claimed.reason === "error") {
      // An attempt may have begun between the check and the claim; the database
      // refuses, and that is the same answer, not a 500.
      const refusal = classifyClaimError(claimed.message);
      if (refusal) return json(refusal.body, refusal.status);
      return json({ error: claimed.message }, 500);
    }
    console.log(
      claimed.via === "update"
        ? `generate-quiz refused: ${claimed.activityId} claimed by another request`
        : "generate-quiz refused: first-run insert lost the race",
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
      kind: "quiz",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
      activity_id: activityId,
      thinking_mode: thinking,
    })
    .select("id")
    .single();
  if (runError || !runRow) {
    await release(runError?.message ?? "Could not record the run");
    return json({ error: "Could not start generation" }, 500);
  }

  if (!resume) {
    // The quiz's id is the first attempt's run id. It is written BEFORE any
    // question, because questions and attempts hang off it.
    quizRunId = runRow.id;
    const { error: quizError } = await db.from("quizzes").insert({
      run_id: quizRunId,
      activity_id: activityId,
      title: cfg.title,
      question_type: cfg.question_type,
      difficulty: cfg.difficulty,
      requested_count: cfg.requested_count,
      scope: cfg.scope,
      slot_count: cfg.slot_count,
    });
    if (quizError) {
      await release(quizError.message);
      return json({ error: "Could not start generation" }, 500);
    }
  }
  await db.from("activities").update({ run_id: runRow.id }).eq("id", activityId);

  console.log(
    `generate-quiz start: source=${sourceId} activity=${activityId} run=${runRow.id} ` +
      `quiz=${quizRunId} resuming=${resume} slots=${cfg.slot_count} ` +
      `type=${cfg.question_type} level=${cfg.difficulty}`,
  );

  EdgeRuntime.waitUntil(
    run({
      sourceId,
      userId: source.user_id,
      activityId,
      runId: runRow.id,
      quizRunId: quizRunId!,
      ...(recording ? { recording: true, range } : {}),
      ...(source.has_parts ? { parts: true } : {}),
      thinking,
    }),
  );

  return json({ status: "processing", activityId, quizRunId }, 202);
});

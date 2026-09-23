/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * generate-summary
 *
 * Summarises a document in batches across as many invocations as it takes.
 *
 * One invocation cannot do a forty-page document: generation measures about
 * four seconds a page, and a worker is killed at 150s. So each invocation
 * works until it is close to that limit, hands the cursor to a fresh
 * invocation, and returns. Sections are written as each batch validates, which
 * is what makes the chapter-by-chapter reveal real rather than a spinner with
 * a story attached.
 *
 * The citation rule survives batching intact. Chunking is deterministic, so
 * every invocation rebuilds the identical chunk list and a cursor is enough to
 * resume — ids cannot drift. Each batch is resolved against its own chunks
 * only, so a section citing a chunk the model was never shown is rejected
 * rather than silently resolved against the wider document.
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import {
  batchAt,
  chunkPages,
  pagesCovered,
  renderChunks,
  resolveCitations,
  type Chunk,
  type Section,
} from "../_shared/citations.ts";

/** Bump when the prompt changes, so rejection rates stay comparable. */
const PROMPT_VERSION = "summary-batched-2026-09-23";

/** Config, not a constant, so models can be compared on rejection rate. */
const MODEL = Deno.env.get("GENERATION_MODEL") ?? "claude-sonnet-5";

/** Chunks per model call. Roughly two to three pages. */
const BATCH_SIZE = 8;

/**
 * Start no new batch after this. A worker is killed at 150s; the check happens
 * before a batch begins, so the worst case is this plus one batch, which
 * leaves comfortable room.
 */
const BUDGET_MS = 90_000;

export class GenerationError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

function classifyAnthropicError(status: number, body: string): GenerationError {
  const lower = body.toLowerCase();
  if (lower.includes("credit balance") || lower.includes("insufficient")) {
    return new GenerationError("no_credit", body);
  }
  if (status === 401 || status === 403) {
    return new GenerationError("generation_auth_failed", body);
  }
  if (status === 429) return new GenerationError("generation_rate_limited", body);
  if (status === 529 || status === 503) {
    return new GenerationError("generation_overloaded", body);
  }
  return new GenerationError("generation_failed", `Anthropic ${status}: ${body}`);
}

async function callClaude(
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number,
): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });

  if (!res.ok) {
    throw classifyAnthropicError(res.status, (await res.text()).slice(0, 400));
  }

  const payload = await res.json();
  return (payload.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
}

function parseJsonObject(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Model returned no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}

function sectionsPrompt(maxSections: number) {
  return `You summarise study material for someone learning it alone.

You are given part of a longer document, as numbered chunks. Each chunk starts
with its id in square brackets, like [c007].

Return JSON only, matching exactly:

{"sections": [{"heading": string, "body": string, "chunk_id": string}]}

Length — this matters as much as accuracy:
- At most ${maxSections} sections from this part. Fewer is better than padding.
- Each "body": 2 to 3 sentences, about 35 words, never more than 50.
- Cover what is here. Do not summarise the document as a whole; you are only
  seeing part of it.

Citations:
- Every section MUST carry the chunk_id of the chunk it was written from.
- Use ONLY chunk ids that appear in the material given to you. Never invent one.
- Never write a page number, a chunk number, or any reference of your own.
- If you cannot attribute a section to a specific chunk, leave the section out.

Write plainly. The reader is tired and studying alone.`;
}

const OVERVIEW_PROMPT = `You are given the section headings and bodies of a
summary already written from a document.

Return JSON only: {"overview": string}

"overview" is 2 to 3 sentences, about 40 words: what the document is about and
what it is for. Not a list of its contents. Write plainly.`;

type Job = {
  sourceId: string;
  userId: string;
  activityId: string;
  runId: string | null;
  cursor: number;
};

async function selfInvoke(job: Job) {
  await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/generate-summary`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...job, internal: true }),
  });
}

async function run(job: Job) {
  const db = serviceClient();
  const started = Date.now();

  const fail = async (code: string, message: string) => {
    await db
      .from("activities")
      .update({
        status: "failed",
        error_code: code,
        error_message: message.slice(0, 500),
        resume_cursor: null,
      })
      .eq("id", job.activityId);
    if (job.runId) {
      await db.from("generation_runs").update({ error_code: code }).eq("id", job.runId);
    }
    console.error(`generate-summary ${code}: ${message}`);
  };

  try {
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return fail("no_api_key", "ANTHROPIC_API_KEY is not set");

    const { data: pages } = await db
      .from("source_pages")
      .select("page, text")
      .eq("source_id", job.sourceId)
      .order("page");

    if (!pages || pages.length === 0) {
      return fail("no_text", "Source has no extracted text");
    }

    const chunks = chunkPages(pages);
    if (chunks.length === 0) return fail("no_text", "Text produced no chunks");

    let cursor = job.cursor;

    while (cursor < chunks.length) {
      // Checked before starting a batch, never in the middle of one.
      if (cursor > job.cursor && Date.now() - started > BUDGET_MS) {
        await db
          .from("activities")
          .update({ resume_cursor: cursor })
          .eq("id", job.activityId);
        await selfInvoke({ ...job, cursor });
        return;
      }

      const batch = batchAt(chunks, cursor, BATCH_SIZE);
      const maxSections = Math.max(1, Math.min(6, Math.ceil(pagesCovered(batch) * 1.5)));

      const text = await callClaude(
        apiKey,
        sectionsPrompt(maxSections),
        renderChunks(batch),
        Math.min(3000, 300 + maxSections * 220),
      );
      const output = parseJsonObject(text);
      const returned = Array.isArray(output.sections) ? output.sections : [];

      // Resolved against this batch alone. A chunk the model was never shown
      // must not resolve just because it exists elsewhere in the document.
      const { accepted, rejected } = resolveCitations(returned, batch);

      if (rejected.length > 0) {
        console.warn(
          `generate-summary batch at ${cursor}: rejected ${rejected.length}/${returned.length} — ` +
            JSON.stringify(rejected),
        );
      }

      // Append rather than replace: earlier batches are already on screen.
      const { data: existing } = await db
        .from("summaries")
        .select("overview, sections")
        .eq("activity_id", job.activityId)
        .maybeSingle();

      const merged = [...((existing?.sections ?? []) as Section[]), ...accepted];

      await db.from("summaries").upsert(
        {
          activity_id: job.activityId,
          overview: existing?.overview ?? "",
          sections: merged,
        },
        { onConflict: "activity_id" },
      );

      cursor += batch.length;

      await db
        .from("activities")
        .update({
          progress_done: cursor,
          progress_total: chunks.length,
          resume_cursor: cursor < chunks.length ? cursor : null,
        })
        .eq("id", job.activityId);

      if (job.runId) {
        const { data: current } = await db
          .from("generation_runs")
          .select("items_returned, items_rejected")
          .eq("id", job.runId)
          .maybeSingle();
        await db
          .from("generation_runs")
          .update({
            items_returned: (current?.items_returned ?? 0) + returned.length,
            items_rejected: (current?.items_rejected ?? 0) + rejected.length,
            duration_ms: Date.now() - started,
          })
          .eq("id", job.runId);
      }
    }

    // Every batch is in. The overview describes the whole document, so it is
    // written last, from what was actually kept.
    const { data: final } = await db
      .from("summaries")
      .select("sections")
      .eq("activity_id", job.activityId)
      .maybeSingle();

    const sections = (final?.sections ?? []) as Section[];

    if (sections.length === 0) {
      return fail(
        "all_citations_rejected",
        "No section cited a chunk that was actually sent",
      );
    }

    let overview = "";
    try {
      const text = await callClaude(
        apiKey,
        OVERVIEW_PROMPT,
        sections.map((s) => `${s.heading}\n${s.body}`).join("\n\n"),
        400,
      );
      const parsed = parseJsonObject(text);
      overview = typeof parsed.overview === "string" ? parsed.overview.trim() : "";
    } catch (e) {
      // The sections are the substance. Losing the overview is not worth
      // failing a summary that is otherwise complete and cited.
      console.warn(`generate-summary overview failed: ${String(e)}`);
    }

    await db
      .from("summaries")
      .update({ overview })
      .eq("activity_id", job.activityId);

    await db
      .from("activities")
      .update({ status: "ready", resume_cursor: null })
      .eq("id", job.activityId);
  } catch (e) {
    if (e instanceof GenerationError) return fail(e.code, e.message);
    await fail("generation_failed", e instanceof Error ? e.message : String(e));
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
  // It is trusted because it never left the platform: the previous invocation
  // sent it to itself.
  const isContinuation =
    body.internal === true &&
    auth === `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`;

  if (isContinuation) {
    const job = body as unknown as Job;
    if (!job.sourceId || !job.activityId) return json({ error: "Bad continuation" }, 400);
    EdgeRuntime.waitUntil(run(job));
    return json({ status: "processing" }, 202);
  }

  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);

  // RLS is the ownership check.
  const caller = callerClient(auth);
  const { data: source } = await caller
    .from("sources")
    .select("id, user_id, status")
    .eq("id", sourceId)
    .single();

  if (!source) return json({ error: "Not found" }, 404);
  if (source.status !== "ready") {
    return json({ error: `Source is ${source.status}, not ready` }, 409);
  }

  const db = serviceClient();

  const { data: runRow } = await db
    .from("generation_runs")
    .insert({
      source_id: sourceId,
      user_id: source.user_id,
      kind: "summary",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
    })
    .select("id")
    .single();

  // unique (source_id, kind) makes regenerate an upsert.
  const { data: activity, error } = await db
    .from("activities")
    .upsert(
      {
        source_id: sourceId,
        user_id: source.user_id,
        kind: "summary",
        status: "processing",
        model: MODEL,
        prompt_version: PROMPT_VERSION,
        error_code: null,
        error_message: null,
        progress_done: 0,
        progress_total: 0,
        resume_cursor: 0,
        run_id: runRow?.id ?? null,
      },
      { onConflict: "source_id,kind" },
    )
    .select("id")
    .single();

  if (error || !activity) {
    return json({ error: error?.message ?? "Could not start generation" }, 500);
  }

  // A regenerate starts from an empty summary, not on top of the last one.
  await db.from("summaries").delete().eq("activity_id", activity.id);
  if (runRow?.id) {
    await db.from("generation_runs").update({ activity_id: activity.id }).eq("id", runRow.id);
  }

  EdgeRuntime.waitUntil(
    run({
      sourceId,
      userId: source.user_id,
      activityId: activity.id,
      runId: runRow?.id ?? null,
      cursor: 0,
    }),
  );

  return json({ status: "processing", activityId: activity.id }, 202);
});

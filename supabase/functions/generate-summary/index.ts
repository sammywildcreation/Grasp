/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * generate-summary
 *
 * Chunks a document's extracted text, asks Claude for a summary in which every
 * section names the chunk it came from, maps those chunk IDs back to page
 * numbers here, and throws away anything citing a chunk we never sent.
 *
 * The model is never asked for a page number and never sees one.
 *
 * Returns 202 and works in the background; status lands on the activity row
 * and the UI reads it over Realtime.
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { chunkPages, renderChunks, resolveCitations } from "../_shared/citations.ts";

/** Bump when the prompt changes, so rejection rates stay comparable. */
const PROMPT_VERSION = "summary-2026-09-22";

/** Config, not a constant, so models can be compared on rejection rate. */
const MODEL = Deno.env.get("GENERATION_MODEL") ?? "claude-sonnet-5";

/**
 * A summary is for orienting someone in twenty seconds, not for reading
 * instead of the document. A two-page source was coming back nearly as long as
 * itself, which makes the summary worthless — so the budget is explicit and
 * scales with the document rather than being left to the model's judgement.
 */
function lengthBudget(pageCount: number) {
  // Roughly one and a half sections per page, never fewer than three and never
  // so many that the summary becomes an outline of everything.
  const maxSections = Math.max(3, Math.min(12, Math.ceil(pageCount * 1.5)));
  return { maxSections };
}

function systemPrompt(maxSections: number) {
  return `You summarise study material for someone learning it alone.

You will be given numbered chunks of a document. Each chunk starts with its id
in square brackets, like [c007].

Return JSON only, matching exactly:

{"overview": string, "sections": [{"heading": string, "body": string, "chunk_id": string}]}

Length — this matters as much as accuracy:
- "overview": 2 to 3 sentences, about 40 words. What the document is about and
  what it is for. Not a list of its contents.
- At most ${maxSections} sections. Fewer is better than padding.
- Each "body": 2 to 3 sentences, about 35 words, and never more than 50.
- The whole summary must be much shorter than the document. Someone should be
  oriented in twenty seconds. If they wanted every detail they would read the
  source — it is on the same screen.

Citations:
- Every section MUST carry the chunk_id of the chunk it was written from.
- Use ONLY chunk ids that appear in the material given to you. Never invent one.
- Never write a page number, a chunk number, or any reference of your own.
- If you cannot attribute a section to a specific chunk, leave the section out.

Write plainly. The reader is tired and studying alone.`;
}

type ModelOutput = { overview?: unknown; sections?: unknown };

/**
 * An Anthropic failure is not one thing, and flattening them all into
 * "generation failed" costs someone an hour debugging code that works.
 *
 * The one that matters most here is an exhausted credit balance: it arrives as
 * a 400, the same shape as a genuine bad request, and it is the single most
 * likely first failure on a new account. It gets its own code so the UI can
 * say the generation service is unavailable rather than implying a bug.
 */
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
  if (status === 429) {
    return new GenerationError("generation_rate_limited", body);
  }
  if (status === 529 || status === 503) {
    return new GenerationError("generation_overloaded", body);
  }
  return new GenerationError("generation_failed", `Anthropic ${status}: ${body}`);
}

async function callClaude(
  apiKey: string,
  material: string,
  maxSections: number,
): Promise<ModelOutput> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      // Budgeted output needs far fewer tokens, which also shortens the call —
      // and a shorter call is less likely to meet the worker's wall clock.
      max_tokens: Math.min(4000, 400 + maxSections * 220),
      system: systemPrompt(maxSections),
      messages: [{ role: "user", content: material }],
    }),
  });

  if (!res.ok) {
    throw classifyAnthropicError(res.status, (await res.text()).slice(0, 400));
  }

  const payload = await res.json();
  const text = (payload.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");

  // The model may wrap JSON in prose or a fence despite being told not to.
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Model returned no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}

async function generate(sourceId: string, userId: string, activityId: string) {
  const db = serviceClient();
  const started = Date.now();

  const fail = async (code: string, message: string) => {
    await db
      .from("activities")
      .update({ status: "failed", error_code: code, error_message: message.slice(0, 500) })
      .eq("id", activityId);
    await db.from("generation_runs").insert({
      activity_id: activityId,
      source_id: sourceId,
      user_id: userId,
      kind: "summary",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
      duration_ms: Date.now() - started,
      error_code: code,
    });
    console.error(`generate-summary ${code}: ${message}`);
  };

  try {
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return fail("no_api_key", "ANTHROPIC_API_KEY is not set");

    const { data: pages } = await db
      .from("source_pages")
      .select("page, text")
      .eq("source_id", sourceId)
      .order("page");

    if (!pages || pages.length === 0) {
      return fail("no_text", "Source has no extracted text");
    }

    const chunks = chunkPages(pages);
    if (chunks.length === 0) return fail("no_text", "Text produced no chunks");

    const { maxSections } = lengthBudget(pages.length);
    const output = await callClaude(apiKey, renderChunks(chunks), maxSections);
    const sections = Array.isArray(output.sections) ? output.sections : [];

    const { accepted, rejected, rejectionRate } = resolveCitations(sections, chunks);

    await db.from("generation_runs").insert({
      activity_id: activityId,
      source_id: sourceId,
      user_id: userId,
      kind: "summary",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
      items_returned: sections.length,
      items_rejected: rejected.length,
      duration_ms: Date.now() - started,
    });

    if (rejected.length > 0) {
      console.warn(
        `generate-summary rejected ${rejected.length}/${sections.length} ` +
          `(${(rejectionRate * 100).toFixed(1)}%) — ${JSON.stringify(rejected)}`,
      );
    }

    // Every section citing a chunk we never sent means the model was not
    // reading the material. Publishing the remains would be worse than failing.
    if (accepted.length === 0) {
      return fail("all_citations_rejected", `0 of ${sections.length} sections cited a real chunk`);
    }

    const overview = typeof output.overview === "string" ? output.overview.trim() : "";

    await db.from("summaries").upsert(
      { activity_id: activityId, overview, sections: accepted },
      { onConflict: "activity_id" },
    );
    await db.from("activities").update({ status: "ready" }).eq("id", activityId);
  } catch (e) {
    if (e instanceof GenerationError) return fail(e.code, e.message);
    await fail("generation_failed", e instanceof Error ? e.message : String(e));
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Missing Authorization header" }, 401);

  let sourceId: string;
  try {
    ({ sourceId } = await req.json());
  } catch {
    return json({ error: "Expected JSON body with sourceId" }, 400);
  }
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);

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

  // unique (source_id, kind) makes regenerate an upsert. There is only ever
  // one summary per source, and this is where that is relied on rather than
  // remembered.
  const db = serviceClient();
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
      },
      { onConflict: "source_id,kind" },
    )
    .select("id")
    .single();

  if (error || !activity) {
    return json({ error: error?.message ?? "Could not start generation" }, 500);
  }

  EdgeRuntime.waitUntil(generate(sourceId, source.user_id, activity.id));

  return json({ status: "processing", activityId: activity.id }, 202);
});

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
  sectionsForBatch,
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
 * The per-reply ceiling, flat.
 *
 * This was `min(3000, 300 + maxSections * 220)` — a formula encoding an
 * assumption about how long a section would be. The truncation at chunk 12
 * proved that assumption wrong, and scaling the same formula up would have
 * kept its cause and moved only its symptom.
 *
 * `max_tokens` is a ceiling, not an allocation: billing is on tokens
 * generated, not tokens permitted, so headroom is free until it is used. The
 * trade is not headroom against waste — it is that truncation becomes rare.
 * 4000 is about 3% of the 128,000 claude-sonnet-5 allows, which leaves
 * halving as the backstop rather than the mechanism.
 */
const MAX_OUTPUT_TOKENS = 4000;

/**
 * The overview's own ceiling, and deliberately not 4000.
 *
 * The overview genuinely should be short — two or three sentences — so this
 * stays a real backstop against a runaway reply. What it is not is a number
 * derived from the specified length: that assumption is exactly the one the
 * batch truncation disproved. 1000 is roughly fifteen times the ~60 tokens the
 * prompt asks for, which leaves room for the model writing longer than it is
 * told without leaving room for a page of prose.
 */
const MAX_OVERVIEW_TOKENS = 1000;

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

/**
 * A max_tokens cut comes back as HTTP 200 with a truncated body, so `res.ok`
 * says nothing about whether the model finished. stop_reason is the model
 * telling us it was cut off, and ignoring it is how a half-written answer
 * gets treated as a whole one.
 */
async function callClaude(
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number,
): Promise<{ text: string; truncated: boolean }> {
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
  const text = (payload.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
  return { text, truncated: payload.stop_reason === "max_tokens" };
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

/**
 * The sweep asks about one page that the main pass left unrepresented.
 *
 * It is a different question from the batch prompt, which asks what is worth
 * saying about a stretch of document and lets the model consolidate. Here
 * consolidation is the thing that went wrong, so the question is narrowed to
 * a single page and the model is told it may answer that nothing is there.
 * That last permission matters: without it the only way to comply is to
 * invent something, which is the failure the citation rule exists to prevent.
 */
function sweepPrompt(page: number) {
  return `You are given the chunks that make up page ${page} of a document.
Each chunk starts with its id in square brackets, like [c007].

An earlier pass summarised the document but wrote nothing about this page.

Return JSON only, matching exactly:

{"sections": [{"heading": string, "body": string, "chunk_id": string}]}

- Write AT MOST ONE section, about what is on this page specifically.
- "body": 2 to 3 sentences, about 35 words, never more than 50.
- Every section MUST carry the chunk_id of the chunk it was written from, and
  only an id that appears in the material given to you. Never invent one.

If this page carries no distinct content worth summarising — a cover page, a
title page, a page of references — return {"sections": []}.

Use that answer only when the page really has nothing. If there is substantive
text on it, summarise it, even if it continues a sentence or an argument from
the page before. A page is not empty because it is hard to summarise on its
own, and "nothing here" about a page that has something is worse than a plain
summary of it.`;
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
  /**
   * The batch size this run has settled on. A batch that truncates halves and
   * retries, and the smaller size is carried forward rather than being
   * rediscovered — including across a handover, which is why it is on the job
   * and not a local.
   */
  batchSize?: number;
  /**
   * Set only by a user-initiated resume, never by a continuation. A resume
   * re-runs from the first page that did not work, and any section already
   * stored for that page or later would otherwise be appended to a second
   * time. A continuation is resuming work nobody has done yet, so it prunes
   * nothing.
   */
  prune?: boolean;
};

/**
 * Hands the rest of the document to a fresh worker. The response is checked:
 * a refused continuation used to resolve quietly, leaving the activity in
 * `processing` with nobody coming to finish it.
 */
async function selfInvoke(job: Job) {
  const res = await fetch(
    `${Deno.env.get("SUPABASE_URL")}/functions/v1/generate-summary`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...job, internal: true }),
    },
  );
  if (!res.ok) {
    throw new GenerationError(
      "generation_handover_failed",
      `Continuation refused: ${res.status} ${(await res.text()).slice(0, 200)}`,
    );
  }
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

    if (job.prune && job.cursor > 0 && job.cursor < chunks.length) {
      const fromPage = chunks[job.cursor].page;
      const { data: before } = await db
        .from("summaries")
        .select("sections")
        .eq("activity_id", job.activityId)
        .maybeSingle();
      const kept = ((before?.sections ?? []) as Section[]).filter(
        (s) => s.cite.page < fromPage,
      );
      await db
        .from("summaries")
        .update({ sections: kept })
        .eq("activity_id", job.activityId);
    }

    let cursor = job.cursor;
    let batchesRun = 0;
    let batchesEmpty = 0;
    let workingSize = job.batchSize ?? BATCH_SIZE;
    /** Why the loop stopped early, if it did. Null means it ran to the end. */
    let stopped: GenerationError | null = null;

    /**
     * One batch, halving until the reply fits.
     *
     * `stop_reason: "max_tokens"` means "that was too much to ask for in one
     * reply". It does not mean the document cannot be summarised, and failing
     * on it gave up on the rest of a document over one dense page.
     *
     * Raising the ceiling instead would only move the cliff — a denser page
     * finds it again — and the ceiling is per-reply, so it cannot know how
     * much this particular batch needs. Halving asks a smaller question until
     * the answer fits, which needs no number guessed in advance and tunes
     * itself per document. Only the truncated batch is redone, so the cost is
     * one wasted call per halving.
     *
     * A single chunk that still truncates is the end of the line: there is
     * nothing left to split, and only then does the run go partial.
     */
    const askForBatch = async (
      at: number,
      startSize: number,
    ): Promise<
      | { ok: true; batch: Chunk[]; text: string; size: number }
      | { ok: false; error: GenerationError }
    > => {
      let size = startSize;
      for (;;) {
        const batch = batchAt(chunks, at, size);
        // How many sections to ask for. This scales the request, not the
        // reply's ceiling — those were tied together until the ceiling went
        // flat, which is what let one wrong assumption set both.
        const maxSections = sectionsForBatch(pagesCovered(batch));

        let result: { text: string; truncated: boolean };
        try {
          result = await callClaude(
            apiKey,
            sectionsPrompt(maxSections),
            renderChunks(batch),
            MAX_OUTPUT_TOKENS,
          );
        } catch (e) {
          if (e instanceof GenerationError) return { ok: false, error: e };
          throw e;
        }

        if (!result.truncated) {
          return { ok: true, batch, text: result.text, size };
        }

        if (batch.length <= 1) {
          return {
            ok: false,
            error: new GenerationError(
              "generation_truncated",
              `A single chunk at ${at} could not be answered in one reply`,
            ),
          };
        }

        size = Math.max(1, Math.floor(batch.length / 2));
        console.warn(
          `generate-summary: batch at ${at} truncated at ${batch.length} ` +
            `chunks, retrying at ${size}`,
        );
      }
    };

    while (cursor < chunks.length) {
      // Checked before starting a batch, never in the middle of one.
      if (cursor > job.cursor && Date.now() - started > BUDGET_MS) {
        await db
          .from("activities")
          .update({ resume_cursor: cursor })
          .eq("id", job.activityId);
        try {
          await selfInvoke({ ...job, cursor, batchSize: workingSize });
        } catch (e) {
          if (e instanceof GenerationError) {
            stopped = e;
            break;
          }
          throw e;
        }
        return;
      }

      const attempt = await askForBatch(cursor, workingSize);
      if (!attempt.ok) {
        /* Either the model could not be reached, or a single chunk could not
           be answered in one reply. Neither throws away the batches that
           already worked: those pages cost real money and are already on the
           reader's screen. The run stops here, keeps them, and carries the
           reason out so the notice can say whose problem this is. */
        stopped = attempt.error;
        break;
      }

      const { batch, text } = attempt;
      // The smaller size sticks. A document dense enough to truncate once is
      // usually dense throughout, and resetting would pay for the same
      // discovery at every batch.
      workingSize = attempt.size;

      const output = parseJsonObject(text);
      const returned = Array.isArray(output.sections) ? output.sections : [];

      // Resolved against this batch alone. A chunk the model was never shown
      // must not resolve just because it exists elsewhere in the document.
      const { accepted, rejected } = resolveCitations(returned, batch);

      batchesRun += 1;
      if (accepted.length === 0) batchesEmpty += 1;

      if (rejected.length > 0 || accepted.length === 0) {
        console.warn(
          `generate-summary batch at ${cursor}: accepted ${accepted.length}, ` +
            `rejected ${rejected.length}/${returned.length} — ` +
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
          .select("items_returned, items_rejected, batches_run, batches_empty")
          .eq("id", job.runId)
          .maybeSingle();
        await db
          .from("generation_runs")
          .update({
            items_returned: (current?.items_returned ?? 0) + returned.length,
            items_rejected: (current?.items_rejected ?? 0) + rejected.length,
            batches_run: (current?.batches_run ?? 0) + 1,
            batches_empty:
              (current?.batches_empty ?? 0) + (accepted.length === 0 ? 1 : 0),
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

    // Nothing survived at all, so there is no summary to keep. If the run was
    // stopped by the API, that is the honest reason — not a citation problem.
    if (sections.length === 0) {
      return fail(
        stopped?.code ?? "all_citations_rejected",
        stopped?.message ?? "No section cited a chunk that was actually sent",
      );
    }

    /* ---------------------------------------------------------------------
       Completeness is measured, not assumed.

       The cursor reaching the end only says every chunk was SENT. It says
       nothing about whether anything came back, and the old test here was
       `sections.length === 0` — one surviving section anywhere in the
       document passed as complete. An eleven-page source covered to page two
       was indistinguishable from one covered end to end.

       Coverage is measured against the pages that produced chunks, not every
       page in the file: a blank page can never be covered and must not hold a
       whole document at "partial" forever.
    --------------------------------------------------------------------- */
    const expected = new Set(chunks.map((c) => c.page));
    const covered = new Set(sections.map((s) => s.cite.page));
    const missing = [...expected].filter((p) => !covered.has(p)).sort((a, b) => a - b);

    /* ---------------------------------------------------------------------
       The coverage sweep.

       We already know exactly which pages are unrepresented, so ask about
       them rather than hope. Each missing page gets its own small call about
       that page alone, which is the opposite of the question that lost it:
       the batch prompt invites consolidation across a stretch of document,
       and consolidation is what dropped the page.

       Only the gaps are redone, so this costs one small call per missing
       page and converges instead of re-running work that succeeded.

       A page that comes back empty from its own dedicated attempt is not a
       failure — it is an answer. "Nothing to summarise" is a real property of
       a cover page or a contents list, and the sweep prompt says so
       explicitly, because a model with no way to say "nothing" can only
       comply by inventing something.
    --------------------------------------------------------------------- */
    /**
     * A page whose own extracted text is this short can credibly have nothing
     * on it — a cover page, a title page. Above it, "nothing to summarise" is
     * a claim about the reader's document that we have no evidence for, and
     * the model saying so is not evidence: the sweep prompt offers that exit
     * and the model takes it too readily.
     *
     * Deliberately conservative. Under-claiming costs a weaker sentence;
     * over-claiming tells someone their page is empty when they can see that
     * it is not.
     */
    const EMPTY_PAGE_MAX_CHARS = 200;

    const swept = new Set<number>();
    /** Pages the model found nothing on AND whose own text agrees. */
    const evidencedEmpty = new Set<number>();
    if (!stopped && missing.length > 0) {
      for (const page of missing) {
        if (Date.now() - started > BUDGET_MS) break;

        const pageChunks = chunks.filter((c) => c.page === page);
        if (pageChunks.length === 0) continue;

        const pageText = (
          pages.find((pg) => pg.page === page)?.text ?? ""
        ).trim();

        // Logged before the call, so the evidence survives a failure. If the
        // chunk lookup ever hands a page the wrong text, the model is
        // answering a different question and this is where that shows.
        console.log(
          `generate-summary sweep: page ${page} <- ${pageChunks.length} chunk(s) ` +
            `[${pageChunks.map((c) => c.id).join(", ")}], ` +
            `${pageText.length} chars of page text — ` +
            JSON.stringify(pageText.slice(0, 200)),
        );

        let sweepText: string;
        try {
          const result = await callClaude(
            apiKey,
            sweepPrompt(page),
            renderChunks(pageChunks),
            MAX_OUTPUT_TOKENS,
          );
          if (result.truncated) {
            console.warn(`generate-summary sweep: page ${page} truncated`);
            continue;
          }
          sweepText = result.text;
        } catch (e) {
          // A sweep failure is not worth losing the whole summary over. The
          // page stays uncovered and is reported as uncovered.
          console.warn(`generate-summary sweep: page ${page} failed — ${String(e)}`);
          continue;
        }

        swept.add(page);

        let accepted: Section[] = [];
        try {
          const parsed = parseJsonObject(sweepText);
          const returned = Array.isArray(parsed.sections) ? parsed.sections : [];
          // Resolved against this page's chunks only, exactly as a batch is.
          accepted = resolveCitations(returned, pageChunks).accepted;
        } catch (e) {
          console.warn(`generate-summary sweep: page ${page} unparseable — ${String(e)}`);
          continue;
        }

        if (accepted.length === 0) {
          if (pageText.length <= EMPTY_PAGE_MAX_CHARS) {
            evidencedEmpty.add(page);
            console.log(
              `generate-summary sweep: page ${page} returned nothing, and ` +
                `${pageText.length} chars of page text agrees`,
            );
          } else {
            // The model declined; the page plainly has content. Say the true
            // thing — we could not summarise it — not the false one.
            console.warn(
              `generate-summary sweep: page ${page} returned nothing, but the ` +
                `page carries ${pageText.length} chars. Not claiming it is empty.`,
            );
          }
          continue;
        }

        const { data: before } = await db
          .from("summaries")
          .select("sections")
          .eq("activity_id", job.activityId)
          .maybeSingle();

        // Sections are kept in page order so a swept page lands where the
        // reader expects it, not appended after the end.
        const merged = [...((before?.sections ?? []) as Section[]), ...accepted].sort(
          (a, b) => a.cite.page - b.cite.page,
        );

        await db
          .from("summaries")
          .update({ sections: merged })
          .eq("activity_id", job.activityId);

        for (const section of accepted) covered.add(section.cite.page);
      }
    }

    const stillMissing = [...expected]
      .filter((p) => !covered.has(p))
      .sort((a, b) => a - b);

    // Three different claims, in descending order of what we can support:
    //   nobody asked about these pages           -> incomplete_coverage
    //   asked, and the page's own text is empty  -> pages_without_content
    //   asked, and the page plainly has content  -> pages_not_summarised
    // The last is the honest fallback: it says which side failed without
    // asserting anything about the document we cannot evidence.
    const everyGapWasAsked =
      stillMissing.length > 0 && stillMissing.every((p) => swept.has(p));
    const everyGapEvidencedEmpty =
      everyGapWasAsked && stillMissing.every((p) => evidencedEmpty.has(p));

    // Resume where the reader actually lost something, so a retry does not
    // re-spend on pages that already worked.
    const resumeAt =
      stillMissing.length && !everyGapWasAsked
        ? chunks.findIndex((c) => c.page === stillMissing[0])
        : -1;

    // Re-read: the sweep may have added sections, and the overview describes
    // what the reader will actually see.
    const { data: swept_final } = await db
      .from("summaries")
      .select("sections")
      .eq("activity_id", job.activityId)
      .maybeSingle();
    const finalSections = ((swept_final?.sections ?? sections) as Section[]);

    let overview = "";
    let overviewTruncated = false;
    try {
      const result = await callClaude(
        apiKey,
        OVERVIEW_PROMPT,
        finalSections.map((s) => `${s.heading}\n${s.body}`).join("\n\n"),
        MAX_OVERVIEW_TOKENS,
      );
      overviewTruncated = result.truncated;
      const parsed = parseJsonObject(result.text);
      overview = typeof parsed.overview === "string" ? parsed.overview.trim() : "";
      // A cut-off overview is half a sentence, which is worse than none.
      if (overviewTruncated) overview = "";
    } catch (e) {
      // The sections are the substance. Losing the overview is not worth
      // failing a summary that is otherwise complete and cited. It is still
      // recorded rather than swallowed.
      console.warn(`generate-summary overview failed: ${String(e)}`);
    }

    await db
      .from("summaries")
      .update({ overview })
      .eq("activity_id", job.activityId);

    if (overviewTruncated) {
      // Recorded, not just logged. Dropping the overview is the right call for
      // the reader and a dead end for whoever asks later why it is missing.
      console.warn(
        `generate-summary: overview hit max_tokens at ${MAX_OVERVIEW_TOKENS}, dropped`,
      );
      if (job.runId) {
        await db
          .from("generation_runs")
          .update({ overview_truncated: true })
          .eq("id", job.runId);
      }
    }

    if (stillMissing.length > 0) {
      console.warn(
        `generate-summary incomplete: covered ${covered.size}/${expected.size} pages, ` +
          `still missing ${JSON.stringify(stillMissing)} after sweeping ` +
          `${JSON.stringify([...swept])}, ` +
          `${batchesEmpty}/${batchesRun} batches produced nothing`,
      );
    }

    const incomplete = stillMissing.length > 0 || stopped !== null;

    if (stopped) {
      console.error(
        `generate-summary stopped at chunk ${cursor}/${chunks.length}: ` +
          `${stopped.code} — ${stopped.message}`,
      );
      if (job.runId) {
        await db
          .from("generation_runs")
          .update({ error_code: stopped.code })
          .eq("id", job.runId);
      }
    }

    await db
      .from("activities")
      .update({
        status: incomplete ? "partial" : "ready",
        // The reason the reader is missing pages. A failure to reach the model
        // is Grasp's problem and says so; incomplete_coverage means the model
        // was reached and had nothing usable to say.
        /* Three different facts, and they are not interchangeable:
           the model could not be reached; the pages were never asked about;
           the pages were asked about directly and had nothing in them. Only
           the middle one is worth a retry. */
        error_code: incomplete
          ? (stopped?.code ??
            (everyGapEvidencedEmpty
              ? "pages_without_content"
              : everyGapWasAsked
                ? "pages_not_summarised"
                : "incomplete_coverage"))
          : null,
        error_message: incomplete
          ? stopped
            ? stopped.message.slice(0, 500)
            : `Pages not covered: ${stillMissing.join(", ")}`
          : null,
        resume_cursor: resumeAt >= 0 ? resumeAt : stopped ? cursor : null,
      })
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

  /* A retry on a partial summary resumes; it does not start again.
     The pages already covered cost real money and real time, and the reader
     can see them on screen — wiping them to re-derive the same text would be
     charging twice for work that succeeded. Anything else is a regenerate. */
  const { data: prior } = await db
    .from("activities")
    .select("id, status, resume_cursor, progress_total")
    .eq("source_id", sourceId)
    .eq("kind", "summary")
    .maybeSingle();

  const resuming =
    prior?.status === "partial" &&
    typeof prior.resume_cursor === "number" &&
    prior.resume_cursor >= 0;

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
        progress_done: resuming ? (prior!.resume_cursor as number) : 0,
        progress_total: resuming ? (prior!.progress_total ?? 0) : 0,
        resume_cursor: resuming ? (prior!.resume_cursor as number) : 0,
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
  // A resume keeps what is already written and appends to it.
  if (!resuming) {
    await db.from("summaries").delete().eq("activity_id", activity.id);
  }
  if (runRow?.id) {
    await db.from("generation_runs").update({ activity_id: activity.id }).eq("id", runRow.id);
  }

  EdgeRuntime.waitUntil(
    run({
      sourceId,
      userId: source.user_id,
      activityId: activity.id,
      runId: runRow?.id ?? null,
      cursor: resuming ? (prior!.resume_cursor as number) : 0,
      prune: resuming,
    }),
  );

  return json({ status: "processing", activityId: activity.id }, 202);
});

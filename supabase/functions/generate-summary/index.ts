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
  groupSweepPages,
  pagesCovered,
  renderChunks,
  resolveCitations,
  resolveSweepReply,
  sectionsForBatch,
  type Chunk,
  type Section,
  type SweepOutcome,
} from "../_shared/citations.ts";
import {
  callClaude,
  GenerationError,
  MODEL,
  parseJsonObject,
} from "../_shared/generation.ts";

/** Bump when the prompt changes, so rejection rates stay comparable. */
const PROMPT_VERSION = "summary-batched-2026-10-03";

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

/**
 * A generation whose activity row was touched inside this window is alive, and
 * a second request for the same source is refused rather than started.
 *
 * It is the same number as `STALLED_AFTER_MS` in lib/stall.ts, deliberately:
 * the UI calls a run stalled and offers Try again at exactly the point the
 * server stops treating it as running. A test fails if the two drift, because
 * the failure is silent — one source was generated seven times in seventeen
 * minutes before this existed, every run succeeding and every one paid for.
 */
const RUNNING_WINDOW_MS = 4 * 60_000;

/** Uncovered pages per sweep call, and chunks, whichever limit comes first. */
const SWEEP_GROUP_PAGES = 6;
const SWEEP_GROUP_CHUNKS = 12;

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

/**
 * The sweep for several pages at once.
 *
 * The sweep exists because batches consolidate, so a prompt that hands the
 * model a stretch of pages and asks for sections invites exactly the failure
 * it is there to repair. This one cannot be answered by consolidating: it
 * demands an entry for every page named, and gives "nothing here" an explicit
 * shape. An entry that is missing is not an answer, and the caller asks about
 * that page again by itself.
 *
 * The page numbers here are keys for the reply, not citations. The cite is
 * still resolved from the chunk id, and a chunk from another page is rejected.
 */
function sweepManyPrompt(pages: number[]) {
  return `You are given the chunks that make up several pages of a document,
grouped under page headings like "=== Page 13 ===". Each chunk starts with its
id in square brackets, like [c007].

An earlier pass summarised the document but wrote nothing about these pages:
${pages.join(", ")}.

Return JSON only, matching exactly:

{"pages": [{"page": number, "section": {"heading": string, "body": string, "chunk_id": string} | null}]}

- Give EXACTLY ONE entry for EVERY page listed above, in order. Never skip a
  page and never merge two pages into one entry.
- A section is about that page specifically. "body": 2 to 3 sentences, about
  35 words, never more than 50.
- Every section MUST carry the chunk_id of a chunk that appears under THAT
  page's own heading, and only such an id. Never invent one.

Use "section": null only for a page that carries no distinct content worth
summarising — a cover page, a title page, a page of references.

Use that answer only when the page really has nothing. If there is substantive
text on it, summarise it, even if it continues a sentence or an argument from
the page before. A page is not empty because it is hard to summarise on its
own, and "nothing here" about a page that has something is worse than a plain
summary of it.`;
}

function renderSweepGroup(pages: number[], chunks: Chunk[]): string {
  return pages
    .map(
      (p) =>
        `=== Page ${p} ===\n${renderChunks(chunks.filter((c) => c.page === p))}`,
    )
    .join("\n\n");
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
        phase: null,
        phase_pages: null,
      })
      .eq("id", job.activityId);
    if (job.runId) {
      await db.from("generation_runs").update({ error_code: code }).eq("id", job.runId);
    }
    console.error(`generate-summary ${code}: ${message}`);
  };

  /**
   * Says what the run is about to do. The update also bumps updated_at, which
   * is the heartbeat: a run that is busy but writing nothing else (the sweep
   * writes to `summaries`, not here) would otherwise look stalled to the UI
   * and invite a second generation on top of it.
   */
  const setPhase = async (
    phase: "summarising" | "covering" | "finishing",
    phasePages: number[] | null,
  ) => {
    await db
      .from("activities")
      .update({ phase, phase_pages: phasePages })
      .eq("id", job.activityId);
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
    /** The API itself refused a sweep call: asking again page by page is futile. */
    let sweepRefused = false;

    const pageTextOf = (page: number) =>
      (pages.find((pg) => pg.page === page)?.text ?? "").trim();

    /** The model declined a page. Say so only as far as the page's own text agrees. */
    const noteNothing = (page: number) => {
      const length = pageTextOf(page).length;
      if (length <= EMPTY_PAGE_MAX_CHARS) {
        evidencedEmpty.add(page);
        console.log(
          `generate-summary sweep: page ${page} returned nothing, and ` +
            `${length} chars of page text agrees`,
        );
      } else {
        // The model declined; the page plainly has content. Say the true
        // thing — we could not summarise it — not the false one.
        console.warn(
          `generate-summary sweep: page ${page} returned nothing, but the ` +
            `page carries ${length} chars. Not claiming it is empty.`,
        );
      }
    };

    const mergeAccepted = async (accepted: Section[]) => {
      if (accepted.length === 0) return;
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
    };

    /** One page by itself: the original sweep, and the fallback for the grouped one. */
    const sweepOne = async (page: number) => {
      const pageChunks = chunks.filter((c) => c.page === page);
      if (pageChunks.length === 0) return;
      const pageText = pageTextOf(page);

      // Logged before the call, so the evidence survives a failure. If the
      // chunk lookup ever hands a page the wrong text, the model is
      // answering a different question and this is where that shows.
      console.log(
        `generate-summary sweep: page ${page} <- ${pageChunks.length} chunk(s) ` +
          `[${pageChunks.map((c) => c.id).join(", ")}], ` +
          `${pageText.length} chars of page text — ` +
          JSON.stringify(pageText.slice(0, 200)),
      );

      await setPhase("covering", [page]);

      const t0 = Date.now();
      let sweepText: string;
      try {
        const result = await callClaude(
          apiKey,
          sweepPrompt(page),
          renderChunks(pageChunks),
          MAX_OUTPUT_TOKENS,
        );
        console.log(`generate-summary sweep: page ${page} call took ${Date.now() - t0}ms`);
        if (result.truncated) {
          console.warn(`generate-summary sweep: page ${page} truncated`);
          return;
        }
        sweepText = result.text;
      } catch (e) {
        // A sweep failure is not worth losing the whole summary over. The
        // page stays uncovered and is reported as uncovered.
        console.warn(`generate-summary sweep: page ${page} failed — ${String(e)}`);
        return;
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
        return;
      }

      if (accepted.length === 0) {
        noteNothing(page);
        return;
      }
      await mergeAccepted(accepted);
    };

    /**
     * Several pages in one call, so the sweep stops costing a round trip per
     * page. Honesty is unchanged: every page in the group is either given a
     * section, explicitly declined, or asked about again by itself.
     */
    const sweepGroup = async (group: number[]) => {
      if (group.length === 1) return sweepOne(group[0]);

      const groupChunks = chunks.filter((c) => group.includes(c.page));
      console.log(
        `generate-summary sweep: pages ${group.join(", ")} <- ${groupChunks.length} chunk(s) in one call`,
      );
      await setPhase("covering", group);

      const t0 = Date.now();
      let outcomes: SweepOutcome[] | null = null;
      try {
        const result = await callClaude(
          apiKey,
          sweepManyPrompt(group),
          renderSweepGroup(group, groupChunks),
          MAX_OUTPUT_TOKENS,
        );
        console.log(
          `generate-summary sweep: group call took ${Date.now() - t0}ms`,
        );
        if (result.truncated) {
          console.warn(`generate-summary sweep: group ${group.join(", ")} truncated`);
        } else {
          outcomes = resolveSweepReply(parseJsonObject(result.text), group, groupChunks);
        }
      } catch (e) {
        if (e instanceof GenerationError) {
          // The API refused. The same request one page at a time would be
          // refused the same way, once per page.
          console.warn(`generate-summary sweep: group refused — ${e.code}: ${e.message}`);
          sweepRefused = true;
          return;
        }
        console.warn(`generate-summary sweep: group unparseable — ${String(e)}`);
      }

      // Truncated or unparseable: ask about each page alone, as before. The
      // grouped call can only ever have cost one wasted round trip.
      if (!outcomes) {
        for (const page of group) {
          if (Date.now() - started > BUDGET_MS || sweepRefused) break;
          await sweepOne(page);
        }
        return;
      }

      const accepted: Section[] = [];
      const unasked: number[] = [];
      for (const outcome of outcomes) {
        if (!outcome.answered) {
          unasked.push(outcome.page);
          continue;
        }
        swept.add(outcome.page);
        if (outcome.accepted.length === 0) noteNothing(outcome.page);
        else accepted.push(...outcome.accepted);
      }
      await mergeAccepted(accepted);

      // Silence is not an answer. A page the model never mentioned is asked
      // about by itself, and is not reported as empty on the strength of it.
      for (const page of unasked) {
        if (Date.now() - started > BUDGET_MS || sweepRefused) break;
        console.warn(`generate-summary sweep: page ${page} had no entry in the group reply`);
        await sweepOne(page);
      }
    };

    if (!stopped && missing.length > 0) {
      const groups = groupSweepPages(
        missing,
        chunks,
        SWEEP_GROUP_PAGES,
        SWEEP_GROUP_CHUNKS,
      );
      for (const group of groups) {
        if (Date.now() - started > BUDGET_MS || sweepRefused) break;
        await sweepGroup(group);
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

    await setPhase("finishing", null);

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
        phase: null,
        phase_pages: null,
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
    console.log(
      `generate-summary handover: source=${job.sourceId} activity=${job.activityId} ` +
        `run=${job.runId} cursor=${job.cursor}`,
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
    .select("id, status, resume_cursor, progress_total, updated_at")
    .eq("source_id", sourceId)
    .eq("kind", "summary")
    .maybeSingle();

  /* One generation per source at a time.
     A run that is alive touches its row constantly (see setPhase), so a row
     touched inside the window is somebody's work in progress. Starting another
     on top of it wiped the summary the first was still appending to and paid
     for the same pages twice — seven runs on one source in seventeen minutes,
     each healthy, each restarted by a Try again that the UI offered because the
     sweep was not touching the row. Refused here, answered 409, and the client
     attaches to the run that exists instead. */
  const alreadyRunning = (activityId: string) =>
    json({ error: "already_running", status: "processing", activityId }, 409);

  const runningNow = (row: { status: string; updated_at: string | null }) =>
    (row.status === "processing" || row.status === "pending") &&
    !!row.updated_at &&
    Date.now() - new Date(row.updated_at).getTime() < RUNNING_WINDOW_MS;

  if (prior && runningNow(prior)) {
    console.log(`generate-summary refused: ${prior.id} already running`);
    return alreadyRunning(prior.id);
  }

  const resuming =
    prior?.status === "partial" &&
    typeof prior.resume_cursor === "number" &&
    prior.resume_cursor >= 0;

  const claim = {
    status: "processing",
    model: MODEL,
    prompt_version: PROMPT_VERSION,
    error_code: null,
    error_message: null,
    progress_done: resuming ? (prior!.resume_cursor as number) : 0,
    progress_total: resuming ? (prior!.progress_total ?? 0) : 0,
    resume_cursor: resuming ? (prior!.resume_cursor as number) : 0,
    phase: "summarising",
    phase_pages: null,
  };

  /* The claim is one statement, not a read followed by a write. The check above
     is the cheap path; this is the one that holds when two requests arrive
     together, because the condition is evaluated by the database against the
     row as it is when the update runs. Whoever loses updates nothing. */
  let activityId: string;
  if (prior) {
    const cutoff = new Date(Date.now() - RUNNING_WINDOW_MS).toISOString();
    const { data: claimed, error } = await db
      .from("activities")
      .update(claim)
      .eq("id", prior.id)
      .or(`status.not.in.(processing,pending),updated_at.lt.${cutoff}`)
      .select("id");
    if (error) return json({ error: error.message }, 500);
    if (!claimed || claimed.length === 0) {
      console.log(`generate-summary refused: ${prior.id} claimed by another request`);
      return alreadyRunning(prior.id);
    }
    activityId = prior.id;
  } else {
    // unique (source_id, kind): a second first-ever request fails the insert.
    const { data: created, error } = await db
      .from("activities")
      .insert({ source_id: sourceId, user_id: source.user_id, kind: "summary", ...claim })
      .select("id")
      .single();
    if (error?.code === "23505") {
      const { data: winner } = await db
        .from("activities")
        .select("id")
        .eq("source_id", sourceId)
        .eq("kind", "summary")
        .single();
      console.log("generate-summary refused: first-run insert lost the race");
      return alreadyRunning(winner?.id ?? "");
    }
    if (error || !created) {
      return json({ error: error?.message ?? "Could not start generation" }, 500);
    }
    activityId = created.id;
  }

  // The run row is written only once the claim has been won, so a refused
  // request leaves no phantom run behind to be counted as an attempt.
  const { data: runRow } = await db
    .from("generation_runs")
    .insert({
      source_id: sourceId,
      user_id: source.user_id,
      kind: "summary",
      model: MODEL,
      prompt_version: PROMPT_VERSION,
      activity_id: activityId,
    })
    .select("id")
    .single();

  if (runRow?.id) {
    await db.from("activities").update({ run_id: runRow.id }).eq("id", activityId);
  }

  // A regenerate starts from an empty summary, not on top of the last one.
  // A resume keeps what is already written and appends to it.
  if (!resuming) {
    await db.from("summaries").delete().eq("activity_id", activityId);
  }

  console.log(
    `generate-summary start: source=${sourceId} activity=${activityId} ` +
      `run=${runRow?.id ?? "none"} resuming=${resuming}`,
  );

  EdgeRuntime.waitUntil(
    run({
      sourceId,
      userId: source.user_id,
      activityId,
      runId: runRow?.id ?? null,
      cursor: resuming ? (prior!.resume_cursor as number) : 0,
      prune: resuming,
    }),
  );

  return json({ status: "processing", activityId }, 202);
});

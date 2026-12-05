/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * extract-document
 *
 * Pulls a document out of Storage, extracts its text page by page into source_pages, and flips the source to ready, or to failed with a reason that says what went wrong.
 *
 * Returns 202 immediately and does the work in the background, ACROSS INVOCATIONS (5 Dec 2026). A worker gets 2 seconds of CPU, and a dense 454-page book is about 7 of them,
 * so the work is split the way the generators split theirs:
 *   - a BATCH reads pages for a time budget (`_shared/extract-job.ts`), stages each page's text items in `source_page_items`, advances `sources.extract_cursor`, and hands
 *     over to the next invocation (`selfInvoke`);
 *   - the batch that reads the LAST page then finishes the job: the layout pass (it needs the whole document's statistics), the outline, `source_pages`, ready.
 * Every write a batch makes is conditional on `sources.extract_run_id`, so a worker that was claimed over (or whose source was retried) writes nothing. A worker that dies
 * loses at most its own batch; the row goes quiet, the screen offers Try again, and the retry resumes from the cursor instead of starting again.
 */
import { getDocumentProxy } from "npm:unpdf@0.12.1";
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { RUNNING_WINDOW_MS } from "../_shared/claim.ts";
import { selfInvoke } from "../_shared/generation.ts";
import { flattenOutline, judgeOutline } from "../_shared/outline.ts";
import { applyLayout, type LayoutItem, type LayoutPage } from "../_shared/pdf-layout.ts";
import { BATCH_BUDGET_MS, BATCH_MAX_PAGES, WRITE_CHUNK, batchShouldStop, claimFilter, plainTextOf, planStart } from "../_shared/extract-job.ts";

const BOLD_FONT = /bold|black|heavy|demi/i;

type Job = { sourceId: string; runId: string };
type Pdf = Awaited<ReturnType<typeof getDocumentProxy>>;

/**
 * One page's items with position, height and weight, for the layout pass. Weight needs the page's operator list (that is when pdf.js resolves a font's real name), which costs
 * time on a big PDF, so a page where that fails is read by size alone and counted. The page is released after it is read: its operator list is otherwise kept alive and the
 * heap grew ~0.7 MB a page (a 454-page book was killed for memory, 5 Dec 2026).
 */
async function readPage(pdf: Pdf, n: number): Promise<{ items: LayoutItem[]; view: [number, number, number, number]; weightless: boolean }> {
  const page = await pdf.getPage(n);
  const tc = await page.getTextContent();
  let boldOf = (_font: string): boolean => false;
  let weightless = false;
  try {
    await page.getOperatorList();
    const cache = new Map<string, boolean>();
    boldOf = (font: string) => {
      if (!cache.has(font)) {
        let bold = false;
        try {
          const f = page.commonObjs.get(font) as { name?: string; bold?: boolean } | undefined;
          bold = f?.bold === true || BOLD_FONT.test(f?.name ?? "");
        } catch { /* a font that cannot be read is not bold */ }
        cache.set(font, bold);
      }
      return cache.get(font)!;
    };
  } catch {
    weightless = true;
  }
  const items = (tc.items as { str?: string; transform?: number[]; height?: number; hasEOL?: boolean; fontName?: string }[])
    .filter((i) => typeof i.str === "string")
    .map((i) => ({ str: i.str as string, y: i.transform?.[5] ?? 0, height: i.height ?? 0, hasEOL: !!i.hasEOL, bold: i.fontName ? boldOf(i.fontName) : false }));
  const view = page.view as [number, number, number, number];
  page.cleanup();
  return { items, view, weightless };
}

/** The budget and the cap, overridable by function secrets so they can be tuned from the log's numbers without a deploy (and so the tests can force many small batches). Unset means the defaults. */
const budgetMs = () => Number(Deno.env.get("EXTRACT_BATCH_BUDGET_MS")) || BATCH_BUDGET_MS;
const maxPages = () => Number(Deno.env.get("EXTRACT_BATCH_MAX_PAGES")) || BATCH_MAX_PAGES;

const short = (id: string) => id.slice(0, 8);

/** A failure is written to the row AND logged, only for the run that owns the row, and what was staged goes with it (a retry after a failure starts again). The page count read for the progress bar goes too: a document that was not accepted claims none. */
async function failRun(job: Job, code: string, message: string) {
  const db = serviceClient();
  console.error(`extract-document: failed (${code}): ${message}`);
  const { error } = await db
    .from("sources")
    .update({ status: "failed", error_code: code, error_message: message, page_count: null, extract_run_id: null, extract_cursor: null })
    .eq("id", job.sourceId)
    .eq("extract_run_id", job.runId);
  if (error) console.error(`extract-document: COULD NOT RECORD THE FAILURE, the source will stay processing (${error.code ?? "error"}: ${error.message})`);
  const { error: stageError } = await db.from("source_page_items").delete().eq("source_id", job.sourceId);
  if (stageError) console.error(`extract-document: could not clear the staged pages (${stageError.code ?? "error"}: ${stageError.message})`);
}

/** One invocation: read pages for the budget, stage them, move the cursor, and either hand over or finish. */
async function runBatch(job: Job) {
  const db = serviceClient();
  try {
    const { data: row } = await db.from("sources").select("storage_path, extract_run_id, extract_cursor").eq("id", job.sourceId).maybeSingle();
    if (!row) return console.log(`extract-document: run ${short(job.runId)} stopped, the source is gone`);
    if (row.extract_run_id !== job.runId) return console.log(`extract-document: run ${short(job.runId)} stopped, another run owns this source`);
    const from = (row.extract_cursor as number | null) ?? 1;

    const dl0 = performance.now();
    const { data: file, error: dlError } = await db.storage.from("sources").download(row.storage_path as string);
    if (dlError || !file) return await failRun(job, "download_failed", dlError?.message ?? "File not found in storage.");
    const buffer = new Uint8Array(await file.arrayBuffer());
    const fileBytes = buffer.length; // read BEFORE the parser takes the buffer: pdf.js transfers it to its worker, which leaves this one empty
    const downloadMs = performance.now() - dl0;

    // The budget starts here: the file is in hand, and from now on nothing waits on the network until the staging write.
    const t0 = performance.now();
    const pdf = await getDocumentProxy(buffer);
    const total = pdf.numPages;
    const openMs = performance.now() - t0;

    const staged: { source_id: string; page: number; items: LayoutItem[]; view: number[]; weightless: boolean }[] = [];
    let n = from;
    for (; n <= total; n++) {
      if (batchShouldStop(performance.now() - t0, staged.length, budgetMs(), maxPages())) break;
      const p = await readPage(pdf, n);
      staged.push({ source_id: job.sourceId, page: n, items: p.items, view: p.view, weightless: p.weightless });
    }
    const readMs = performance.now() - t0 - openMs;

    const w0 = performance.now();
    if (staged.length) {
      const { error } = await db.from("source_page_items").upsert(staged, { onConflict: "source_id,page" });
      if (error) return await failRun(job, "extract_failed", `Could not stage pages ${from}-${n - 1}: ${error.message}`);
    }
    // The cursor moves only now, after the pages are safe, and only for the run that owns the row. It also bumps `updated_at`, which is the heartbeat the screen reads.
    const { data: moved, error: moveError } = await db
      .from("sources")
      .update({ extract_cursor: n, page_count: total })
      .eq("id", job.sourceId)
      .eq("extract_run_id", job.runId)
      .select("id");
    if (moveError) return await failRun(job, "extract_failed", `Could not record progress: ${moveError.message}`);
    if (!moved || moved.length === 0) return console.log(`extract-document: run ${short(job.runId)} stopped, it no longer owns this source`);
    const stageMs = performance.now() - w0;
    const more = n <= total;
    console.log(
      `extract-document: batch run=${short(job.runId)} pages ${from}-${n - 1} of ${total} (${staged.length}), download ${Math.round(downloadMs)} ms (${(fileBytes / 1e6).toFixed(2)} MB), ` +
        `open ${Math.round(openMs)} ms, read ${Math.round(readMs)} ms of a ${budgetMs()} ms budget (cap ${maxPages()}), stage ${Math.round(stageMs)} ms, ${more ? "handing over" : "finishing"}`,
    );

    if (more) {
      try {
        await selfInvoke("extract-document", { sourceId: job.sourceId, runId: job.runId });
      } catch (e) {
        await failRun(job, "extract_failed", `Could not continue extracting: ${e instanceof Error ? e.message : String(e)}`);
      }
      return;
    }
    await finish(job, db, pdf, total);
  } catch (e) {
    if (e instanceof Error) console.error(`extract-document: threw ${e.name}`);
    await failRun(job, "extract_failed", e instanceof Error ? e.message : String(e));
  }
}

/** The last step, in the invocation that read the last page: everything that needs the whole document. */
async function finish(job: Job, db: ReturnType<typeof serviceClient>, pdf: Pdf, totalPages: number) {
  const f0 = performance.now();
  const pages: LayoutPage[] = [];
  let weightlessPages = 0;
  for (let from = 1; from <= totalPages; from += WRITE_CHUNK) {
    const { data, error } = await db
      .from("source_page_items")
      .select("page, items, view, weightless")
      .eq("source_id", job.sourceId)
      .gte("page", from)
      .lt("page", from + WRITE_CHUNK)
      .order("page");
    if (error) return await failRun(job, "extract_failed", `Could not read the staged pages: ${error.message}`);
    for (const r of data ?? []) {
      pages[(r.page as number) - 1] = { items: r.items as LayoutItem[], view: r.view as [number, number, number, number] };
      if (r.weightless) weightlessPages++;
    }
  }
  for (let i = 0; i < totalPages; i++) if (!pages[i]) return await failRun(job, "extract_failed", `Staged page ${i + 1} is missing.`);

  // The text exactly as unpdf's extractText wrote it, built from the same items (the separate extractText pass is gone).
  const plain = pages.map((p) => plainTextOf(p.items).trim());

  // A PDF that is pure scanned images parses fine and yields nothing. That is not a success with an empty document: it is its own failure, and it must never reach generation.
  if (!plain.some((t) => t.length > 0)) {
    return await failRun(job, "no_text_layer", "This PDF has no text to read — it looks like scanned images. Grasp does not read text from images.");
  }

  // The layout pass must never cost the document: if it fails, the plain text goes in as it always did and the log says so.
  const laid = await applyLayout(plain, async () => ({ pages, weightlessPages }));
  const rows = laid.texts
    .map((t, i) => ({ source_id: job.sourceId, page: i + 1, text: t, headings: laid.headings[i] }))
    .filter((r) => r.text.length > 0);

  // Replace rather than append, so a retry after a partial run cannot leave two copies of a page behind.
  const { error: clearError } = await db.from("source_pages").delete().eq("source_id", job.sourceId);
  if (clearError) console.error(`extract-document: could not clear the old pages before writing the new ones (${clearError.code ?? "error"}: ${clearError.message})`);
  for (let i = 0; i < rows.length; i += WRITE_CHUNK) {
    const { error } = await db.from("source_pages").insert(rows.slice(i, i + WRITE_CHUNK));
    if (error) return await failRun(job, "extract_failed", error.message);
  }

  // The document's own contents page, if it has one. Read here rather than in the browser because the Text view never loads the PDF. [] is a real answer meaning "this
  // PDF has no outline"; it is not the same as null.
  let outline: Awaited<ReturnType<typeof flattenOutline>> = [];
  let outlineNote = "none";
  try {
    const raw = await pdf.getOutline();
    outline = await flattenOutline(raw, async (dest) => {
      if (!dest) return null;
      const explicit = typeof dest === "string" ? await pdf.getDestination(dest) : dest;
      if (!Array.isArray(explicit) || explicit.length === 0) return null;
      const ref = explicit[0];
      // A page can be referenced by object or by index, depending on how the document was written.
      if (ref && typeof ref === "object" && "num" in ref) {
        return (await pdf.getPageIndex(ref as never)) + 1;
      }
      return typeof ref === "number" ? ref + 1 : null;
    });
    // What was found, not just what was kept: a PDF with bookmarks that all fail to resolve is a different thing from one with none, and the log is where it shows.
    outlineNote = Array.isArray(raw) && raw.length > 0 ? `${outline.length} entries kept of ${raw.length} top-level bookmarks` : "the PDF has no bookmarks";
    // A degenerate outline (every bookmark on one page, or most on pages with no text) is rejected, not stored: an Index that opens nothing looks like a working feature until it is tapped.
    const verdict = judgeOutline(outline, rows.map((r) => r.page), totalPages);
    if (!verdict.ok) {
      outlineNote = `REJECTED (${verdict.reason}: ${verdict.detail}; ${outline.length} entries resolved of ${Array.isArray(raw) ? raw.length : 0} top-level bookmarks), stored none`;
      console.warn(`extract-document: the outline was rejected: ${verdict.detail}`);
      outline = [];
    }
  } catch (e) {
    // A malformed outline is not a failed extraction. The pages are already written and the index falls back to headings. BUT IT IS LOGGED (a stale outline step was
    // invisible for two months, 1 Dec 2026).
    outline = [];
    outlineNote = `UNREADABLE (${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}), stored none`;
    console.error(`extract-document: the outline could not be read: ${outlineNote}`);
  }

  // The write that makes the source READY: conditional on this run still owning the row, and its result is read. A failure here ends as a visible failure.
  const { data: ready, error: readyError } = await db
    .from("sources")
    .update({ status: "ready", page_count: totalPages, outline, error_code: null, error_message: null, extract_run_id: null, extract_cursor: null })
    .eq("id", job.sourceId)
    .eq("extract_run_id", job.runId)
    .select("id");
  if (readyError) return await failRun(job, "extract_failed", `Could not save the document: ${readyError.message}`);
  if (!ready || ready.length === 0) return console.log(`extract-document: run ${short(job.runId)} stopped at the end, it no longer owns this source`);
  const { error: stageError } = await db.from("source_page_items").delete().eq("source_id", job.sourceId);
  if (stageError) console.error(`extract-document: could not clear the staged pages (${stageError.code ?? "error"}: ${stageError.message})`);
  // One line a person can read in the dashboard to know WHICH extractor ran and what it found.
  console.log(`extract-document: ready (${rows.length} pages with text of ${totalPages}, outline: ${outlineNote}; ${laid.note}; finish ${Math.round(performance.now() - f0)} ms)`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Missing Authorization header" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Expected JSON body with sourceId" }, 400);
  }

  // A continuation carries the service role key, which only this project has. It is trusted because it never left the platform: the previous invocation sent it to itself.
  if (body.internal === true && auth === `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) {
    const { sourceId, runId } = body as { sourceId?: string; runId?: string };
    if (!sourceId || !runId) return json({ error: "Bad continuation" }, 400);
    EdgeRuntime.waitUntil(runBatch({ sourceId, runId }));
    return json({ status: "processing" }, 202);
  }

  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);

  // RLS is the ownership check: if this select returns nothing, the caller does not own the source and there is nothing more to say.
  const caller = callerClient(auth);
  const { data: source } = await caller
    .from("sources")
    .select("id, storage_path, kind, status, updated_at, extract_run_id, extract_cursor")
    .eq("id", sourceId)
    .single();

  if (!source) return json({ error: "Not found" }, 404);
  if (source.kind !== "document") {
    return json({ error: `extract-document does not handle ${source.kind}` }, 400);
  }
  if (!source.storage_path) return json({ error: "Source has no file" }, 400);

  const plan = planStart(source);
  // A run that is going is somebody's work: say so and start nothing (the screen watches the row either way).
  if (plan.action === "refuse") return json({ status: "processing", already_running: true }, 202);

  // The claim is ONE conditional statement, not a read then a write: of two requests arriving together, one wins.
  const db = serviceClient();
  const runId = crypto.randomUUID();
  const cutoff = new Date(Date.now() - RUNNING_WINDOW_MS).toISOString();
  const { data: claimed, error: startError } = await db
    .from("sources")
    .update({ status: "processing", error_code: null, error_message: null, extract_run_id: runId, extract_cursor: plan.startAt })
    .eq("id", sourceId)
    .or(claimFilter(cutoff))
    .select("id");
  if (startError) {
    console.error(`extract-document: could not mark the source as processing (${startError.code ?? "error"}: ${startError.message})`);
    return json({ error: "Could not start extraction" }, 500);
  }
  if (!claimed || claimed.length === 0) return json({ status: "processing", already_running: true }, 202);

  // Only the winner clears what an earlier run staged (a resume keeps it: those pages are the point of resuming).
  if (!plan.resume) {
    const { error: clearError } = await db.from("source_page_items").delete().eq("source_id", sourceId);
    if (clearError) console.error(`extract-document: could not clear the staged pages (${clearError.code ?? "error"}: ${clearError.message})`);
  }

  console.log(`extract-document: run ${short(runId)} ${plan.resume ? `resumes at page ${plan.startAt}` : "starts"}`);
  // Hand the work to the runtime and answer now.
  EdgeRuntime.waitUntil(runBatch({ sourceId, runId }));

  return json({ status: "processing" }, 202);
});

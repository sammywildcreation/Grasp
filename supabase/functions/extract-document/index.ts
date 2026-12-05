/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * extract-document
 *
 * Pulls a document out of Storage, extracts its text page by page into
 * source_pages, and flips the source to ready — or to failed with a reason
 * that says what went wrong.
 *
 * Returns 202 immediately and does the work in the background. A 192-page PDF
 * is minutes, and the caller is a request handler that has seconds. Status
 * lands in the database; the UI reads it over Realtime.
 */
import { extractText, getDocumentProxy } from "npm:unpdf@0.12.1";
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { flattenOutline } from "../_shared/outline.ts";
import { applyLayout, type LayoutPage } from "../_shared/pdf-layout.ts";

const BOLD_FONT = /bold|black|heavy|demi/i;

/**
 * Each page's items with position, height and weight, for the layout pass. Weight needs the page's operator list (that is when pdf.js
 * resolves a font's real name), which costs time on a big PDF, so a page where that fails is read by size alone and counted.
 */
async function readLayout(pdf: Awaited<ReturnType<typeof getDocumentProxy>>): Promise<{ pages: LayoutPage[]; weightlessPages: number }> {
  const pages: LayoutPage[] = [];
  let weightlessPages = 0;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    let boldOf = (_font: string): boolean => false;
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
      weightlessPages++;
    }
    const items = (tc.items as { str?: string; transform?: number[]; height?: number; hasEOL?: boolean; fontName?: string }[])
      .filter((i) => typeof i.str === "string")
      .map((i) => ({ str: i.str as string, y: i.transform?.[5] ?? 0, height: i.height ?? 0, hasEOL: !!i.hasEOL, bold: i.fontName ? boldOf(i.fontName) : false }));
    pages.push({ items, view: page.view as [number, number, number, number] });
    // RELEASE THE PAGE. getOperatorList keeps every page's operator list (and its decoded resources) alive until cleanup, and nothing else lets go of them: on a 454-page book
    // the heap reached ~330 MB and the worker was killed for memory, leaving the source "processing" for ever (5 Dec 2026). With this the heap stays flat (~100 MB). Everything
    // read from the page is already copied into `items`/`view` above, and `boldOf` is not used after this point.
    page.cleanup();
  }
  return { pages, weightlessPages };
}

async function extract(sourceId: string, storagePath: string) {
  const db = serviceClient();

  // A failure is written to the row AND logged. The write's own result is read: if it cannot be made, the source stays "processing" for ever and the screen waits, so that is said in the log
  // (the one place anyone can look) rather than dropped. The reason is logged too: the row's message is for the screen, the log is for whoever has to find out why.
  const fail = async (code: string, message: string) => {
    console.error(`extract-document: failed (${code}): ${message}`);
    const { error } = await db
      .from("sources")
      .update({ status: "failed", error_code: code, error_message: message })
      .eq("id", sourceId);
    if (error) console.error(`extract-document: COULD NOT RECORD THE FAILURE, the source will stay processing (${error.code ?? "error"}: ${error.message})`);
  };

  try {
    const { data: file, error: dlError } = await db.storage
      .from("sources")
      .download(storagePath);

    if (dlError || !file) {
      return fail("download_failed", dlError?.message ?? "File not found in storage.");
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocumentProxy(buffer);
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const pages = text as string[];

    // A PDF that is pure scanned images parses fine and yields nothing. That
    // is not a success with an empty document — it is its own failure, and it
    // must never reach generation, which would otherwise summarise nothing and
    // cite pages that contain no text.
    const hasText = pages.some((p) => (p ?? "").trim().length > 0);
    if (!hasText) {
      return fail(
        "no_text_layer",
        "This PDF has no text to read — it looks like scanned images. Grasp does not read text from images.",
      );
    }

    // The layout pass: paragraph breaks, headings and page-number furniture, read from position and font. It must never cost the document: if it fails, the plain text goes in as it always did and the log says so.
    const laid = await applyLayout(pages.map((t) => (t ?? "").trim()), () => readLayout(pdf));
    const texts = laid.texts;
    const headings = laid.headings;
    const layoutNote = laid.note;

    const rows = texts
      .map((t, i) => ({ source_id: sourceId, page: i + 1, text: t, headings: headings[i] }))
      .filter((r) => r.text.length > 0);

    // Replace rather than append, so a retry after a partial run cannot leave
    // two copies of a page behind.
    const { error: clearError } = await db.from("source_pages").delete().eq("source_id", sourceId);
    if (clearError) console.error(`extract-document: could not clear the old pages before writing the new ones (${clearError.code ?? "error"}: ${clearError.message})`);

    const { error: insertError } = await db.from("source_pages").insert(rows);
    if (insertError) return fail("extract_failed", insertError.message);

    // The document's own contents page, if it has one.
    //
    // Read here rather than in the browser because the Text view never loads
    // the PDF — reading it there would give a real index in Document view and
    // a guessed one in Text view, for the same document. [] is a real answer
    // meaning "this PDF has no outline"; it is not the same as null.
    let outline: Awaited<ReturnType<typeof flattenOutline>> = [];
    let outlineNote = "none";
    try {
      const raw = await pdf.getOutline();
      outline = await flattenOutline(raw, async (dest) => {
        if (!dest) return null;
        const explicit = typeof dest === "string" ? await pdf.getDestination(dest) : dest;
        if (!Array.isArray(explicit) || explicit.length === 0) return null;
        const ref = explicit[0];
        // A page can be referenced by object or by index, depending on how the
        // document was written.
        if (ref && typeof ref === "object" && "num" in ref) {
          return (await pdf.getPageIndex(ref as never)) + 1;
        }
        return typeof ref === "number" ? ref + 1 : null;
      });
      // What was found, not just what was kept: a PDF with bookmarks that all fail to resolve is a different thing from one with none, and the log is where it shows.
      outlineNote = Array.isArray(raw) && raw.length > 0 ? `${outline.length} entries kept of ${raw.length} top-level bookmarks` : "the PDF has no bookmarks";
    } catch (e) {
      // A malformed outline is not a failed extraction. The pages are already
      // written and the index falls back to headings, which is the same place
      // a document with no outline at all ends up. BUT IT IS LOGGED: this catch used to say nothing,
      // and a stale or failing outline step was invisible for two months (1 Dec 2026).
      outline = [];
      outlineNote = `UNREADABLE (${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}), stored none`;
      console.error(`extract-document: the outline could not be read: ${outlineNote}`);
    }

    // The write that makes the source READY. Its result is read: if it fails (a column the deployed schema lacks, a dropped connection) the source would stay "processing" for ever with the
    // pages already written and nothing said, so it ends as a visible failure and the log says why.
    const { error: readyError } = await db
      .from("sources")
      .update({
        status: "ready",
        page_count: totalPages,
        outline,
        error_code: null,
        error_message: null,
      })
      .eq("id", sourceId);
    if (readyError) return fail("extract_failed", `Could not save the document: ${readyError.message}`);
    // One line a person can read in the dashboard to know WHICH extractor ran and what it found. (A function two months stale would have printed no such line.)
    console.log(`extract-document: ready (${rows.length} pages with text of ${totalPages}, outline: ${outlineNote}; ${layoutNote})`);
  } catch (e) {
    if (e instanceof Error) console.error(`extract-document: threw ${e.name}`);
    await fail("extract_failed", e instanceof Error ? e.message : String(e));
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

  // RLS is the ownership check: if this select returns nothing, the caller
  // does not own the source and there is nothing more to say.
  const caller = callerClient(auth);
  const { data: source } = await caller
    .from("sources")
    .select("id, storage_path, kind, status")
    .eq("id", sourceId)
    .single();

  if (!source) return json({ error: "Not found" }, 404);
  if (source.kind !== "document") {
    return json({ error: `extract-document does not handle ${source.kind}` }, 400);
  }
  if (!source.storage_path) return json({ error: "Source has no file" }, 400);

  const { error: startError } = await serviceClient()
    .from("sources")
    .update({ status: "processing", error_code: null, error_message: null })
    .eq("id", sourceId);
  if (startError) console.error(`extract-document: could not mark the source as processing (${startError.code ?? "error"}: ${startError.message})`);

  // Hand the work to the runtime and answer now.
  EdgeRuntime.waitUntil(extract(sourceId, source.storage_path));

  return json({ status: "processing" }, 202);
});

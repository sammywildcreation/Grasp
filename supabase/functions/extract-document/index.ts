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

async function extract(sourceId: string, storagePath: string) {
  const db = serviceClient();

  const fail = async (code: string, message: string) => {
    await db
      .from("sources")
      .update({ status: "failed", error_code: code, error_message: message })
      .eq("id", sourceId);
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

    const rows = pages
      .map((t, i) => ({ source_id: sourceId, page: i + 1, text: (t ?? "").trim() }))
      .filter((r) => r.text.length > 0);

    // Replace rather than append, so a retry after a partial run cannot leave
    // two copies of a page behind.
    await db.from("source_pages").delete().eq("source_id", sourceId);

    const { error: insertError } = await db.from("source_pages").insert(rows);
    if (insertError) return fail("extract_failed", insertError.message);

    // The document's own contents page, if it has one.
    //
    // Read here rather than in the browser because the Text view never loads
    // the PDF — reading it there would give a real index in Document view and
    // a guessed one in Text view, for the same document. [] is a real answer
    // meaning "this PDF has no outline"; it is not the same as null.
    let outline: Awaited<ReturnType<typeof flattenOutline>> = [];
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
    } catch {
      // A malformed outline is not a failed extraction. The pages are already
      // written and the index falls back to headings, which is the same place
      // a document with no outline at all ends up.
      outline = [];
    }

    await db
      .from("sources")
      .update({
        status: "ready",
        page_count: totalPages,
        outline,
        error_code: null,
        error_message: null,
      })
      .eq("id", sourceId);
  } catch (e) {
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

  await serviceClient()
    .from("sources")
    .update({ status: "processing", error_code: null, error_message: null })
    .eq("id", sourceId);

  // Hand the work to the runtime and answer now.
  EdgeRuntime.waitUntil(extract(sourceId, source.storage_path));

  return json({ status: "processing" }, 202);
});

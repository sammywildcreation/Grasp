/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * ingest-text (12 Nov 2026)
 *
 * The Document tab's "Paste text": reads the text the browser stored, cuts it into numbered PARTS (runs of whole paragraphs, see
 * `_shared/text-parts.ts`), writes them as `source_pages` rows so everything downstream reads them as it reads a document's pages, has
 * Grasp write the title, and flips the source to ready, or to failed with a reason that says what went wrong.
 *
 * The same shape as extract-document: 202 at once, the work in the background, status in the database. The source stays `processing`
 * until the parts are written AND the title step has run, so the reader lands with the title in place; a title that cannot be written is
 * never a failure (the honest fallback stays).
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { callClaude } from "../_shared/generation.ts";
import { MAX_TITLE_TOKENS } from "../_shared/transcription.ts";
import { checkText, cutParts, refusalFor } from "../_shared/text-parts.ts";
import { cleanTitle, textTitleSystemPrompt, titleInput, worthTitling } from "../_shared/text-source.ts";

async function ingest(sourceId: string, storagePath: string, fileTitle: string) {
  const db = serviceClient();

  const fail = async (code: string, message: string) => {
    await db.from("sources").update({ status: "failed", error_code: code, error_message: message }).eq("id", sourceId);
  };

  try {
    const { data: file, error: dlError } = await db.storage.from("sources").download(storagePath);
    if (dlError || !file) return fail("download_failed", dlError?.message ?? "The text was not found in storage.");

    const checked = checkText(await file.text());
    if (!checked.ok) {
      return fail(`text_${checked.reason}`, refusalFor(checked.reason));
    }

    const parts = cutParts(checked.text);
    const rows = parts.map((p) => ({ source_id: sourceId, page: p.part, text: p.text }));

    // Replace rather than append, so a retry cannot leave two copies of a part behind.
    await db.from("source_pages").delete().eq("source_id", sourceId);
    const { error: insertError } = await db.from("source_pages").insert(rows);
    if (insertError) return fail("extract_failed", insertError.message);

    await title(db, sourceId, fileTitle, checked.text);

    await db
      .from("sources")
      .update({ status: "ready", page_count: parts.length, outline: [], error_code: null, error_message: null })
      .eq("id", sourceId);
  } catch (e) {
    await fail("extract_failed", e instanceof Error ? e.message : String(e));
  }
}

/** Grasp names it from what it says. Every way this can go wrong ends with the fallback title staying and the text untouched. */
async function title(db: ReturnType<typeof serviceClient>, sourceId: string, fallback: string, text: string) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) {
    console.log("ingest-text: no ANTHROPIC_API_KEY; the fallback title stays");
    return;
  }
  if (!worthTitling(text)) return; // a handful of words has no subject
  try {
    const reply = await callClaude(key, textTitleSystemPrompt(), titleInput(text), MAX_TITLE_TOKENS);
    const name = reply.truncated ? null : cleanTitle(reply.text);
    if (!name) {
      console.log("ingest-text: no usable title; the fallback stays");
      return;
    }
    // Conditional on the title still being the fallback: one someone has set since is theirs.
    await db.from("sources").update({ title: name }).eq("id", sourceId).eq("title", fallback);
  } catch (e) {
    console.error(`ingest-text: title step failed, fallback kept: ${e instanceof Error ? e.message : String(e)}`);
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

  // RLS is the ownership check.
  const caller = callerClient(auth);
  const { data: source } = await caller
    .from("sources")
    .select("id, kind, pasted, storage_path, title")
    .eq("id", sourceId)
    .single();

  if (!source) return json({ error: "Not found" }, 404);
  if (source.kind !== "document" || !source.pasted) {
    return json({ error: "ingest-text only handles pasted text" }, 400);
  }
  if (!source.storage_path) return json({ error: "Source has no text" }, 400);

  await serviceClient()
    .from("sources")
    .update({ status: "processing", error_code: null, error_message: null })
    .eq("id", sourceId);

  EdgeRuntime.waitUntil(ingest(sourceId, source.storage_path, source.title));
  return json({ status: "processing" }, 202);
});

/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * ingest-link (14 Nov 2026): the fourth source type. A link is a web page read as TEXT: fetched here, the article taken out of it, and cut into numbered PARTS (a web page
 * has no pages), so everything downstream works unchanged.
 *
 * TWO ACTIONS, one function:
 *  - `{ action: "preview", url }`: fetch it, read it, and say whether there is enough to be worth adding. Answers at once with the title, host, kind, picture and word count,
 *    or with a REASON it cannot be added. Writes nothing: nothing dead lands in the Library (Sam's ruling 1). A refusal is a normal outcome and is a 200, not an error.
 *  - `{ sourceId }`: the source row exists (`createLinkSource`); fetch the page again, the same checks, write the parts, name the source from the page's own title, mark it
 *    ready. If the page has changed since the preview and no longer passes, it fails with the reason, honestly.
 *
 * NO SPECIAL CASES: no YouTube logic, no captions (their API serves only a video's owner; the libraries that seem to work scrape an undocumented endpoint against their
 * terms), no paywall rule. A page with a title and no readable article fails the same check as any other.
 * SAFETY: every address and every redirect is checked in `link-guard.ts` and `link-fetch.ts`; the resolver is the runtime's own.
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { fetchPage, type FetchDeps } from "../_shared/link-fetch.ts";
import { extractPage } from "../_shared/link-extract.ts";
import { linkTextVerdict } from "../_shared/link-text.ts";
import { LINK_REASON_COPY, reasonForFetch, type LinkReason } from "../_shared/link-copy.ts";
import { cutParts, normaliseText } from "../_shared/text-parts.ts";

async function resolveName(host: string): Promise<string[]> {
  const out: string[] = [];
  for (const type of ["A", "AAAA"] as const) {
    try {
      out.push(...(await Deno.resolveDns(host, type)));
    } catch { /* no records of this type */ }
  }
  return out;
}

const deps = (): FetchDeps => ({ fetch: (u, i) => fetch(u, i), resolve: resolveName });

type Read =
  | { ok: true; title: string; host: string; kind: "article" | "web page"; image: string | null; text: string; words: number; finalUrl: string }
  | { ok: false; reason: LinkReason; detail: string };

/** Fetch, read, and decide. The same for a preview and for an add. */
async function readLink(url: string): Promise<Read> {
  const page = await fetchPage(url, deps());
  if (!page.ok) return { ok: false, reason: reasonForFetch(page.why), detail: page.detail };
  const read = extractPage(page.html, page.finalUrl);
  const text = normaliseText(read.text);
  const verdict = linkTextVerdict(text);
  if (!verdict.enough) return { ok: false, reason: "too_little", detail: `${verdict.chunks} askable chunks, ${verdict.words} words` };
  return { ok: true, title: read.title, host: read.host, kind: read.kind, image: read.image, text, words: verdict.words, finalUrl: page.finalUrl };
}

async function ingest(sourceId: string, url: string) {
  const db = serviceClient();
  const fail = async (code: string, message: string) => {
    await db.from("sources").update({ status: "failed", error_code: code, error_message: message }).eq("id", sourceId);
  };
  try {
    const read = await readLink(url);
    if (!read.ok) {
      console.log(`ingest-link: refused ${read.reason} (${read.detail})`);
      return fail(`link_${read.reason}`, LINK_REASON_COPY[read.reason].body);
    }
    const parts = cutParts(read.text);
    // Replace rather than append, so a retry cannot leave two copies of a part behind.
    await db.from("source_pages").delete().eq("source_id", sourceId);
    const { error: insertError } = await db.from("source_pages").insert(parts.map((p) => ({ source_id: sourceId, page: p.part, text: p.text })));
    if (insertError) return fail("extract_failed", insertError.message);
    await db
      .from("sources")
      .update({
        status: "ready",
        title: read.title,
        page_count: parts.length,
        size_bytes: new TextEncoder().encode(read.text).length,
        original_name: read.host,
        source_url: read.finalUrl,
        outline: [],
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

  let body: { action?: string; url?: string; sourceId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Expected a JSON body" }, 400);
  }
  const caller = callerClient(auth);

  if (body.action === "preview") {
    if (typeof body.url !== "string" || !body.url) return json({ error: "Missing url" }, 400);
    // A SIGNED-IN USER, not just any valid token: the anon key is a valid token too, and without this the function would be a page-fetcher for the open internet. RLS shows a
    // profile only to its owner, so a row coming back means a user is signed in.
    const { data: me } = await caller.from("profiles").select("id").limit(1);
    if (!me || me.length === 0) return json({ error: "Not signed in" }, 401);
    const read = await readLink(body.url);
    if (!read.ok) {
      console.log(`ingest-link preview: ${read.reason} (${read.detail})`);
      return json({ ok: false, reason: read.reason }, 200);
    }
    return json({ ok: true, preview: { url: read.finalUrl, title: read.title, host: read.host, kind: read.kind, image: read.image, words: read.words } }, 200);
  }

  const sourceId = body.sourceId;
  if (!sourceId) return json({ error: "Missing sourceId" }, 400);
  // RLS is the ownership check.
  const { data: source } = await caller.from("sources").select("id, kind, has_parts, source_url").eq("id", sourceId).single();
  if (!source) return json({ error: "Not found" }, 404);
  if (source.kind !== "link" || !source.has_parts || !source.source_url) return json({ error: "ingest-link only handles links" }, 400);

  await serviceClient().from("sources").update({ status: "processing", error_code: null, error_message: null }).eq("id", sourceId);
  EdgeRuntime.waitUntil(ingest(sourceId, source.source_url));
  return json({ status: "processing" }, 202);
});

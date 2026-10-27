/**
 * extract-document under test: the REAL `extract-document/index.ts`, unmodified, through the same harness, parsing REAL
 * (tiny, hand-built) PDFs with the real `npm:unpdf@0.12.1` (pdf.ts). Nothing about the parser is faked, because a PDF
 * extractor's faults live in parsing (Sam, 27 Oct 2026).
 *
 * THESE TESTS DEPEND ON unpdf's BEHAVIOUR. The import in index.ts is pinned to an exact version, so this can only change
 * when someone bumps it on purpose; but when they do, a red here may be unpdf (or pdf.js under it) reading a page
 * differently, not a regression of ours. Read the failing assertion before suspecting index.ts. It is an early warning, and
 * that is a feature, but it must be recognised for what it is (CLAUDE.md, "extract-document under test").
 */
import assert from "node:assert/strict";
import { bootDb, call, callRaw, seedDocument, seedSource, settle, until, userToken, USER_A, USER_B, seedUser } from "./harness.ts";
import { buildPdf, type OutlineNode } from "./pdf.ts";
import { support } from "./support.ts";

const db = await bootDb();
const { scenario, one, n } = support(db);
const FN = "extract-document" as const;
const PATH = `${USER_A}/doc.pdf`;

const source = (sid: string) =>
  one<{ status: string; error_code: string | null; error_message: string | null; page_count: number | null; outline: unknown }>(
    `select status, error_code, error_message, page_count, outline from public.sources where id = $1`, [sid]);
const pages = async (sid: string) =>
  (await db.query<{ page: number; text: string }>(`select page, text from public.source_pages where source_id = $1 order by page`, [sid])).rows;

/** A document source with this PDF in Storage, extracted to the end. */
async function extracted(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], pdf: Uint8Array | null, over = {}) {
  const sid = await seedDocument(db, USER_A, over);
  if (pdf) w.files.set(`sources/${PATH}`, pdf);
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return sid;
}

/* -------------------------------------------------------------------------------------------- the request */

scenario("extract: a missing Authorization header is 401 and nothing is touched", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  const r = await call(w, FN, { sourceId: sid }, null);
  assert.equal(r.status, 401);
  assert.equal((await source(sid)).status, "pending");
});

scenario("extract: a body that is not JSON is 400, a missing sourceId is 400, a preflight is answered", async ({ w }) => {
  const bad = await callRaw(w, FN, "not json", { Authorization: `Bearer ${userToken(USER_A)}` });
  assert.equal(bad.status, 400);
  assert.equal((await call(w, FN, {})).json.error, "Missing sourceId");
  const o = await callRaw(w, FN, "", {}, "OPTIONS");
  assert.equal(o.status, 200);
});

scenario("extract: someone else's source is 404 through row-level security and is left alone", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  await seedUser(db, USER_B);
  const r = await call(w, FN, { sourceId: sid }, USER_B);
  assert.equal(r.status, 404);
  assert.equal((await source(sid)).status, "pending", "not flipped to processing by a stranger");
});

scenario("extract: only documents are extracted, and only ones that have a file", async ({ w }) => {
  const audio = await seedDocument(db, USER_A, { kind: "audio" });
  const a = await call(w, FN, { sourceId: audio });
  assert.equal(a.status, 400);
  assert.equal(a.json.error, "extract-document does not handle audio");
  const none = await seedDocument(db, USER_A, { storagePath: null });
  const b = await call(w, FN, { sourceId: none });
  assert.equal(b.status, 400);
  assert.equal(b.json.error, "Source has no file");
  assert.equal((await source(audio)).status, "pending");
  assert.equal((await source(none)).status, "pending");
});

/* ----------------------------------------------------------------------------------------- the happy path */

scenario("extract: a text PDF becomes ready, with every page's text, in order, and the page count", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: ["First page text", "Second page text", "Third page text"] }));
  const s = await source(sid);
  assert.equal(s.status, "ready");
  assert.equal(s.page_count, 3);
  assert.equal(s.error_code, null);
  assert.equal(s.error_message, null);
  assert.deepEqual(await pages(sid), [
    { page: 1, text: "First page text" },
    { page: 2, text: "Second page text" },
    { page: 3, text: "Third page text" },
  ]);
});

scenario("extract: the source is `processing` the moment the request is answered, before the file is read", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: ["x text"] }));
  let release!: () => void;
  w.downloadGate = new Promise<void>((r) => (release = r));
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202);
  assert.equal(r.json.status, "processing");
  await until(async () => (await source(sid)).status === "processing", "processing");
  assert.equal(await n(`select 1 from public.source_pages`), 0, "nothing is written until the file has been read");
  release();
  await settle();
  assert.equal((await source(sid)).status, "ready");
});

/* ------------------------------------------------------------------------------------ pages with no text */

scenario("extract: a page with no text layer is skipped but still counted, and the others keep their own page numbers", async ({ w }) => {
  // Page 2 is what a scanned image page looks like to a text-layer extractor: nothing to read. The product does not read
  // words inside images (Sam, 27 Oct 2026: honestly empty beats unreliably filled), so the page simply has no row.
  const sid = await extracted(w, buildPdf({ pages: ["Cover words", "", "Closing words"] }));
  const s = await source(sid);
  assert.equal(s.status, "ready");
  assert.equal(s.page_count, 3, "the document still has three pages");
  assert.deepEqual(await pages(sid), [{ page: 1, text: "Cover words" }, { page: 3, text: "Closing words" }], "page 3 is page 3, not page 2");
});

scenario("extract: page text is trimmed, and a page holding only whitespace counts as having no text", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: ["   padded words   ", "      ", "end words"] }));
  assert.deepEqual(await pages(sid), [{ page: 1, text: "padded words" }, { page: 3, text: "end words" }]);
});

scenario("extract: a PDF with no text anywhere fails as no_text_layer and never reaches generation", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: ["", "", ""] }));
  const s = await source(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "no_text_layer");
  assert.match(String(s.error_message), /Grasp does not read text from images/);
  assert.equal(await n(`select 1 from public.source_pages`), 0);
  assert.equal(s.page_count, null, "no page count is claimed for a document that was not accepted");
});

/* ---------------------------------------------------------------------------------------------- the outline */

const OUTLINE: OutlineNode[] = [
  { title: "Introduction", page: 1 },
  { title: "Method", page: 2, items: [{ title: "Sampling", page: 3 }, { title: "Analysis", page: 4, items: [{ title: "Too deep", page: 4 }, ] }] },
  { title: "Results", page: 5 },
];
const FIVE = ["one text", "two text", "three text", "four text", "five text"];

scenario("extract: the PDF's own bookmarks become the outline, with page numbers and depth", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: FIVE, outline: OUTLINE }));
  assert.deepEqual((await source(sid)).outline, [
    { title: "Introduction", page: 1, level: 0 },
    { title: "Method", page: 2, level: 0 },
    { title: "Sampling", page: 3, level: 1 },
    { title: "Analysis", page: 4, level: 1 },
    { title: "Too deep", page: 4, level: 2 },
    { title: "Results", page: 5, level: 0 },
  ]);
});

scenario("extract: a PDF with no bookmarks has an EMPTY outline (we looked), which is not null (nobody looked)", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: FIVE }));
  const s = await source(sid);
  assert.equal(s.status, "ready");
  assert.deepEqual(s.outline, []);
});

scenario("extract: a bookmark may name its page by object, by bare index, or by a named destination, and all three resolve to the same page", async ({ w }) => {
  const sid = await extracted(w, buildPdf({
    pages: FIVE,
    outline: [{ title: "By object", page: 2 }, { title: "By index", page: 3, how: "index" }, { title: "By name", page: 4, how: "named" }],
  }));
  assert.deepEqual((await source(sid)).outline, [
    { title: "By object", page: 2, level: 0 },
    { title: "By index", page: 3, level: 0 },
    { title: "By name", page: 4, level: 0 },
  ]);
});

scenario("extract: a malformed outline does not fail the extraction: the pages are kept and the outline falls back to empty", async ({ w }) => {
  // The second bookmark points at an object that is not a page, which the page lookup throws on. The extraction must still
  // succeed (the pages are already written). Today the WHOLE outline is dropped, the good first entry with it: pinned.
  const sid = await extracted(w, buildPdf({ pages: FIVE, outline: [{ title: "Fine", page: 1 }, { title: "Broken", page: 2, how: "notapage" }] }));
  const s = await source(sid);
  assert.equal(s.status, "ready", "a bad bookmark is not a failed document");
  assert.equal(s.page_count, 5);
  assert.deepEqual(s.outline, []);
  assert.equal((await pages(sid)).length, 5, "the pages were written");
});

scenario("extract: a bookmark whose destination cannot be resolved is dropped, never guessed at; the rest are kept", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: FIVE, outline: [{ title: "Real", page: 2 }, { title: "Dangling", page: "none" }, { title: "Also real", page: 4 }] }));
  assert.deepEqual((await source(sid)).outline, [{ title: "Real", page: 2, level: 0 }, { title: "Also real", page: 4, level: 0 }]);
});

/* ------------------------------------------------------------------------------------------------ failures */

scenario("extract: a file that is not in Storage fails as download_failed", async ({ w }) => {
  const sid = await extracted(w, null);
  const s = await source(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "download_failed");
  assert.match(String(s.error_message), /not found/i);
});

scenario("extract: a file that is not a PDF fails as extract_failed with the parser's own reason", async ({ w }) => {
  const sid = await extracted(w, new TextEncoder().encode("this is not a pdf at all, just some words"));
  const s = await source(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "extract_failed");
  assert.ok(String(s.error_message).length > 0, "a reason is recorded");
  assert.equal(await n(`select 1 from public.source_pages`), 0);
});

scenario("extract: a failure writing the pages is reported as extract_failed with the database's message", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: ["some text"] }));
  w.failNext = { method: "POST", table: "source_pages", code: "XX000", message: "scripted insert failure" };
  await call(w, FN, { sourceId: sid });
  await settle();
  const s = await source(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "extract_failed");
  assert.match(String(s.error_message), /scripted insert failure/);
});

/* ------------------------------------------------------------------------------------------------ retries */

scenario("extract: a retry REPLACES the pages rather than appending, so a page is never stored twice", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  await db.query(`insert into public.source_pages (source_id, page, text) values ($1, 1, 'stale one'), ($1, 9, 'stale nine')`, [sid]);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: ["fresh one", "fresh two"] }));
  await call(w, FN, { sourceId: sid });
  await settle();
  assert.deepEqual(await pages(sid), [{ page: 1, text: "fresh one" }, { page: 2, text: "fresh two" }], "the stale pages are gone, and nothing is doubled");
  await call(w, FN, { sourceId: sid });
  await settle();
  assert.equal(await n(`select 1 from public.source_pages where source_id = $1`, [sid]), 2, "running it again does not add a second copy");
  assert.equal((await source(sid)).status, "ready");
});

scenario("extract: a retry after a failure clears the failure", async ({ w }) => {
  const sid = await extracted(w, null);
  assert.equal((await source(sid)).error_code, "download_failed");
  w.files.set(`sources/${PATH}`, buildPdf({ pages: ["now it exists"] }));
  await call(w, FN, { sourceId: sid });
  await settle();
  const s = await source(sid);
  assert.equal(s.status, "ready");
  assert.equal(s.error_code, null);
  assert.equal(s.error_message, null);
});

// Today's behaviour, pinned so a change is a decision and not a surprise: the old pages are deleted BEFORE the new ones are
// inserted, in two requests. If the insert fails, a source that had pages loses them. The source says `failed`, so it is not
// silent, and extraction is run on a fresh upload, not on a source someone is reading. Reported to Sam, not changed.
scenario("extract: [pinned] a failed insert after the delete leaves the source without its earlier pages", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 3);
  await db.query(`update public.sources set storage_path = $2, status = 'ready' where id = $1`, [sid, PATH]);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: ["replacement"] }));
  w.failNext = { method: "POST", table: "source_pages", code: "XX000", message: "scripted insert failure" };
  await call(w, FN, { sourceId: sid });
  await settle();
  assert.equal((await source(sid)).status, "failed");
  assert.equal(await n(`select 1 from public.source_pages where source_id = $1`, [sid]), 0);
});

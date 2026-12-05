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
import { buildPdf, type DrawnLine, type OutlineNode } from "./pdf.ts";
import { chunkPages } from "../_shared/citations.ts";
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

/* ------------------------------------------------------------------------------------------------ NOTHING IS SWALLOWED (1 Dec 2026)
 * The outline step caught every error and stored [] with no log line, and a function two months stale was invisible for exactly that reason. Every error in this path now leaves a line in the
 * function's log (the one place anyone can look), and every write that makes the source READY or FAILED has its result read. */

/** Runs `fn` and returns every line the function logged meanwhile. */
async function logged(fn: () => Promise<void>): Promise<string[]> {
  const lines: string[] = [];
  const { log, warn, error } = console;
  console.log = (...a) => void lines.push(a.join(" "));
  console.warn = (...a) => void lines.push(a.join(" "));
  console.error = (...a) => void lines.push(a.join(" "));
  try {
    await fn();
  } finally {
    Object.assign(console, { log, warn, error });
  }
  return lines;
}
const mine = (lines: string[]) => lines.filter((l) => l.startsWith("extract-document:"));
async function runOn(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], pdf: Uint8Array | null) {
  const sid = await seedDocument(db, USER_A);
  if (pdf) w.files.set(`sources/${PATH}`, pdf);
  let out: string[] = [];
  out = await logged(async () => {
    await call(w, FN, { sourceId: sid });
    await settle();
  });
  return { sid, lines: mine(out) };
}

scenario("extract: a malformed outline is LOGGED (it used to say nothing), with what went wrong, and the extraction still succeeds", async ({ w }) => {
  const { sid, lines } = await runOn(w, buildPdf({ pages: FIVE, outline: [{ title: "Fine", page: 1 }, { title: "Broken", page: 2, how: "notapage" }] }));
  assert.equal((await source(sid)).status, "ready");
  const warning = lines.find((l) => /the outline could not be read/.test(l));
  assert.ok(warning, lines.join(" | "));
  assert.match(warning, /UNREADABLE \(/);
  assert.match(warning, /stored none/);
  assert.ok(lines.some((l) => /ready \(5 pages with text of 5, outline: UNREADABLE/.test(l)), "and the closing line says so too");
});

scenario("extract: a document that works says WHICH extractor ran and what it found: pages, and the outline kept of the bookmarks present", async ({ w }) => {
  const a = await runOn(w, buildPdf({ pages: FIVE, outline: [{ title: "One", page: 1 }, { title: "Two", page: 3 }, { title: "Dangling", page: "none" }] }));
  assert.ok(a.lines.some((l) => l.startsWith("extract-document: ready (5 pages with text of 5, outline: 2 entries kept of 3 top-level bookmarks;")), a.lines.join(" | "));
  assert.ok(!a.lines.some((l) => /could not|failed|UNREADABLE/.test(l)));
  const b = await runOn(w, buildPdf({ pages: FIVE }));
  assert.ok(b.lines.some((l) => l.startsWith("extract-document: ready (5 pages with text of 5, outline: the PDF has no bookmarks;")), b.lines.join(" | "));
});

scenario("extract: a page with no text is counted: 'pages with text of N' names what was skipped", async ({ w }) => {
  const { lines } = await runOn(w, buildPdf({ pages: ["has words here", "", "more words"] }));
  assert.ok(lines.some((l) => /ready \(2 pages with text of 3,/.test(l)), lines.join(" | "));
});

scenario("extract: EVERY failure is logged with its code and reason, and the row says the same", async ({ w }) => {
  const a = await runOn(w, null);
  assert.ok(a.lines.some((l) => /failed \(download_failed\): .*not found/i.test(l)), a.lines.join(" | "));
  const b = await runOn(w, new TextEncoder().encode("this is not a pdf at all"));
  assert.ok(b.lines.some((l) => /threw /.test(l)) && b.lines.some((l) => /failed \(extract_failed\)/.test(l)), b.lines.join(" | "));
  const c = await runOn(w, buildPdf({ pages: ["", ""] }));
  assert.ok(c.lines.some((l) => /failed \(no_text_layer\)/.test(l)), c.lines.join(" | "));
});

scenario("extract: if the write that makes the source READY fails, it ends as a visible FAILURE (not an eternal 'processing'), and both the cause and the failure are logged", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: FIVE }));
  w.beforeRequest = ({ method, table, body }) => {
    if (method === "PATCH" && table === "sources" && body.includes('"status":"ready"')) {
      w.failNext = { method: "PATCH", table: "sources", code: "42703", message: 'column "outline" of relation "sources" does not exist' };
    }
  };
  const out = mine(await logged(async () => {
    await call(w, FN, { sourceId: sid });
    await settle();
  }));
  const s = await source(sid);
  assert.equal(s.status, "failed", "never left processing for ever");
  assert.equal(s.error_code, "extract_failed");
  assert.match(String(s.error_message), /Could not save the document: column "outline"/);
  assert.ok(out.some((l) => /failed \(extract_failed\): Could not save the document/.test(l)), out.join(" | "));
  assert.ok(!out.some((l) => /ready \(/.test(l)), "no 'ready' line for a document that was not made ready");
});

scenario("extract: if even the FAILURE cannot be written, the log says the source will stay processing (it is the one place left to say it)", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  w.beforeRequest = ({ method, table, body }) => {
    if (method === "PATCH" && table === "sources" && body.includes('"status":"failed"')) {
      w.failNext = { method: "PATCH", table: "sources", code: "08006", message: "connection failure" };
    }
  };
  const out = mine(await logged(async () => {
    await call(w, FN, { sourceId: sid }); // no file in storage: a download failure, whose record then fails
    await settle();
  }));
  assert.ok(out.some((l) => /COULD NOT RECORD THE FAILURE, the source will stay processing \(08006: connection failure\)/.test(l)), out.join(" | "));
});

scenario("extract: failing to clear the old pages first is logged (a retry's duplicate pages are then explained by it)", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: FIVE }));
  w.failNext = { method: "DELETE", table: "source_pages", code: "XX000", message: "scripted delete failure" };
  const out = mine(await logged(async () => {
    await call(w, FN, { sourceId: sid });
    await settle();
  }));
  assert.ok(out.some((l) => /could not clear the old pages .*scripted delete failure/.test(l)), out.join(" | "));
});

scenario("extract: the very first write (marking it processing) is checked and logged too", async ({ w }) => {
  const sid = await seedDocument(db, USER_A);
  w.files.set(`sources/${PATH}`, buildPdf({ pages: FIVE }));
  w.failNext = { method: "PATCH", table: "sources", code: "XX000", message: "scripted start failure" };
  const out = mine(await logged(async () => {
    await call(w, FN, { sourceId: sid });
    await settle();
  }));
  assert.ok(out.some((l) => /could not mark the source as processing .*scripted start failure/.test(l)), out.join(" | "));
});

scenario("extract: no log line carries a page's text, a title or a file name (a document can be private)", async ({ w }) => {
  const { lines } = await runOn(w, buildPdf({ pages: ["Confidential words about Project Falcon", "more secret text"], outline: [{ title: "Falcon plan", page: 1 }, { title: "Broken", page: 2, how: "notapage" }] }));
  const text = lines.join("\n");
  assert.ok(lines.length > 0);
  assert.doesNotMatch(text, /Falcon|Confidential|secret|doc\.pdf/);
});


/* ------------------------------------------------------------------------- the position-aware layout (2 Dec 2026) */

const LONG = "This sentence carries real words about measuring impact and it keeps going so a page holds enough text to chunk.";
/** A page the way a word processor lays one out: a bold 16pt heading, two paragraphs a line-and-a-half apart, and the page number alone in the bottom margin. */
const drawn = (n: number, opts: { numbered?: boolean; heading?: boolean } = {}) => {
  const lines: DrawnLine[] = [];
  if (opts.heading !== false) lines.push({ text: n === 1 ? "Introduction" : `Section ${n}`, size: 16, y: 740, bold: true });
  for (let i = 0; i < 4; i++) lines.push({ text: `${LONG} ${n}.${i}`, size: 10, y: 700 - i * 14 });
  for (let i = 0; i < 4; i++) lines.push({ text: `${LONG} ${n}.${i + 4}`, size: 10, y: 700 - 3 * 14 - 30 - i * 14 });
  if (opts.numbered !== false) lines.push({ text: String(n), size: 8, y: 40 });
  return { lines };
};

scenario("extract: layout: a laid-out PDF gets paragraph breaks, headings recorded as line numbers, and its page numbers dropped (counted in the log)", async ({ w }) => {
  const { sid, lines } = await runOn(w, buildPdf({ pages: [1, 2, 3, 4].map((n) => drawn(n)) }));
  assert.equal((await source(sid)).status, "ready");
  const rows = (await db.query<{ page: number; text: string; headings: number[] | null }>(`select page, text, headings from public.source_pages where source_id = $1 order by page`, [sid])).rows;
  assert.equal(rows.length, 4);
  for (const r of rows) {
    const l = r.text.split("\n");
    assert.deepEqual(r.headings, [0], "the heading is line 0, recorded where it was judged");
    assert.equal(l[1], "", "a blank line isolates the heading");
    assert.ok(l.filter((x) => x === "").length >= 2, "and the paragraph gap is a blank line too");
    assert.ok(!new RegExp(`(^|\\n)${r.page}\\s*$`).test(r.text), "the page number is gone");
  }
  assert.ok(rows[0].text.startsWith("Introduction\n\n"), "one-word heading");
  const ready = lines.find((l) => l.includes("ready ("))!;
  assert.match(ready, /page numbers: 4 lines dropped \(page number = page \+ 0\)/);
  assert.match(ready, /headings: 4 on 4 pages/);
  assert.match(ready, /blank lines added/);
});

scenario("extract: layout: a PDF where nothing stands out is NOT JUDGED: headings stay null, and the log says why", async ({ w }) => {
  const { sid, lines } = await runOn(w, buildPdf({ pages: [1, 2, 3].map((n) => drawn(n, { numbered: false, heading: false })) }));
  const rows = (await db.query<{ headings: number[] | null }>(`select headings from public.source_pages where source_id = $1`, [sid])).rows;
  assert.ok(rows.every((r) => r.headings === null));
  const ready = lines.find((l) => l.includes("ready ("))!;
  assert.match(ready, /headings: not judged \(no line stood out/);
  assert.match(ready, /page numbers: none found/);
});

scenario("extract: layout: every other source writes no marker: the old stand-in pages (one line each) have headings null", async ({ w }) => {
  const sid = await extracted(w, buildPdf({ pages: FIVE }));
  const rows = (await db.query<{ headings: number[] | null }>(`select headings from public.source_pages where source_id = $1`, [sid])).rows;
  assert.equal(rows.length, 5);
  assert.ok(rows.every((r) => r.headings === null));
});

scenario("extract: layout: CITATIONS DO NOT MOVE: same pages, same words minus the page numbers, and each chunk lands on the same page as before", async ({ w }) => {
  const pdf = buildPdf({ pages: [1, 2, 3, 4].map((n) => drawn(n)) });
  const sid = await extracted(w, pdf);
  const now = await pages(sid);
  // The OLD extraction of the same file, by the same parser, exactly as the function used to write it.
  const { extractText, getDocumentProxy } = await import("npm:unpdf@0.12.1");
  const { text } = await extractText(await getDocumentProxy(pdf), { mergePages: false });
  const old = (text as string[]).map((t, i) => ({ page: i + 1, text: t.trim() }));
  assert.deepEqual(now.map((r) => r.page), old.map((r) => r.page), "the same pages have rows");
  const words = (t: string) => t.split(/\s+/).filter(Boolean);
  for (let i = 0; i < old.length; i++) {
    const ow = words(old[i].text), nw = words(now[i].text);
    assert.equal(ow[ow.length - 1], String(i + 1), "the old text ended with the printed number");
    assert.deepEqual(ow.slice(0, -1), nw, `page ${i + 1}: the same words, in the same order, minus the printed page number`);
  }
  const co = chunkPages(old), cn = chunkPages(now);
  assert.deepEqual(cn.map((c) => c.page), co.map((c) => c.page), "every chunk is on the same page, in the same order");
  assert.equal(cn.length, co.length);
});

scenario("extract: layout: a heading can be told by WEIGHT alone, read through the real pdf.js from the font's own name", async ({ w }) => {
  const plain = (n: number): DrawnLine[] => Array.from({ length: 4 }, (_, i) => ({ text: `${LONG} ${n}.${i}`, size: 10, y: 700 - i * 14 }));
  const page = (n: number) => ({ lines: [{ text: "Scope", size: 10, y: 740, bold: true }, ...plain(n), { text: "Other matters", size: 10, y: 700 - 3 * 14 - 34, bold: true }, ...plain(n).map((l, i) => ({ ...l, y: 700 - 3 * 14 - 34 - 34 + 14 - i * 14 }))] });
  const { sid, lines } = await runOn(w, buildPdf({ pages: [page(1), page(2)] }));
  const rows = (await db.query<{ text: string; headings: number[] | null }>(`select text, headings from public.source_pages where source_id = $1 order by page`, [sid])).rows;
  assert.ok(rows[0].headings && rows[0].headings.length >= 1, `weight alone should have found a heading: ${lines.join(" | ")}`);
  assert.equal(rows[0].text.split("\n")[rows[0].headings![0]], "Scope");
});

/* ---------------------------------------------------------------------------------------------- a degenerate outline (5 Dec 2026) */

scenario("extract: bookmarks that ALL point at one page are rejected, stored as none, and the reason and counts are logged (no titles)", async ({ w }) => {
  const { sid, lines } = await runOn(w, buildPdf({ pages: FIVE, outline: [{ title: "Secret chapter one", page: 2 }, { title: "Secret chapter two", page: 2 }, { title: "Secret chapter three", page: 2 }] }));
  const s = await source(sid);
  assert.equal(s.status, "ready", "the document is fine, only its outline was useless");
  assert.deepEqual(s.outline, [], "stored as none: we looked, and there is nothing worth showing");
  assert.ok(lines.some((l) => /the outline was rejected: all 3 entries point at page 2, in a 5-page document/.test(l)), lines.join(" | "));
  assert.ok(lines.some((l) => /ready \(5 pages with text of 5, outline: REJECTED \(one_page: .*3 entries resolved of 3 top-level bookmarks\), stored none/.test(l)), lines.join(" | "));
  assert.ok(!lines.some((l) => l.includes("Secret chapter")), "no bookmark title reaches a log");
});

scenario("extract: bookmarks onto pages with no text are rejected when most are dead; a small concentrated outline is kept", async ({ w }) => {
  const SPARSE = ["one text", "", "", "", "five text"];
  const a = await runOn(w, buildPdf({ pages: SPARSE, outline: [{ title: "A", page: 2 }, { title: "B", page: 3 }, { title: "C", page: 4 }, { title: "D", page: 5 }] }));
  assert.deepEqual((await source(a.sid)).outline, []);
  assert.ok(a.lines.some((l) => /REJECTED \(no_row: 3 of 4 entries point at pages with no text/.test(l)), a.lines.join(" | "));
  const b = await runOn(w, buildPdf({ pages: FIVE, outline: [{ title: "A", page: 1 }, { title: "B", page: 1 }, { title: "C", page: 2 }] }));
  assert.equal(((await source(b.sid)).outline as unknown[]).length, 3, "three entries on two pages is a legitimate outline");
});

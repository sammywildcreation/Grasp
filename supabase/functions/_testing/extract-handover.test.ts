/**
 * extract-document across invocations (5 Dec 2026): the REAL index.ts through the harness, parsing real tiny PDFs with the real unpdf. The batch budget is forced small through
 * the function's own secrets (EXTRACT_BATCH_MAX_PAGES), so a 12-page document takes several invocations the way a 454-page book does in production.
 * What is pinned: the batches hand over and the result is the SAME document a single invocation writes; progress is visible between batches; a second request while a run is
 * alive starts nothing; a run that died resumes from its cursor and a worker it was claimed over writes nothing; a refused hand-over is a visible failure; nothing is left staged.
 */
import assert from "node:assert/strict";
import { extractText, getDocumentProxy } from "npm:unpdf@0.12.1";
import { SERVICE_KEY, bootDb, call, seedDocument, settle, USER_A } from "./harness.ts";
import { buildPdf } from "./pdf.ts";
import { plainTextOf } from "../_shared/extract-job.ts";
import { support } from "./support.ts";

const db = await bootDb();
const { scenario, one, n } = support(db);
const FN = "extract-document" as const;
const BY5 = { EXTRACT_BATCH_MAX_PAGES: "5" };
const PAGES = Array.from({ length: 12 }, (_, i) => `Page ${i + 1} has some words in it about measurement.`);
const PDF = () => buildPdf({ pages: PAGES });

type Src = { status: string; page_count: number | null; extract_run_id: string | null; extract_cursor: number | null; error_code: string | null };
const src = (sid: string) => one<Src>(`select status, page_count, extract_run_id, extract_cursor, error_code from public.sources where id = $1`, [sid]);
const pageRows = async (sid: string) => (await db.query<{ page: number; text: string; headings: unknown }>(`select page, text, headings from public.source_pages where source_id = $1 order by page`, [sid])).rows;
const staged = (sid: string) => n(`select 1 from public.source_page_items where source_id = $1`, [sid]);
const downloads = (w: { events: string[] }) => w.events.filter((e) => e.startsWith("storage-download:")).length;
async function backdate(sid: string, minutes: number) {
  await db.exec(`set session_replication_role = replica; update public.sources set updated_at = now() - interval '${minutes} minutes' where id = '${sid}'; set session_replication_role = origin;`);
}
async function start(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], sid: string) {
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return r;
}
const seed = async (w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], over = {}) => {
  const sid = await seedDocument(db, USER_A, over);
  w.files.set(`sources/${USER_A}/doc.pdf`, PDF());
  return sid;
};

scenario("handover: a 12-page document in batches of 5 is three invocations and the same document one invocation writes", async ({ w }) => {
  const many = await seed(w);
  await start(w, many);
  assert.equal(w.handovers.length, 2, "two hand-overs: batches of 5, 5 and 2");
  assert.equal(downloads(w), 3, "each invocation downloads the file");
  const s = await src(many);
  assert.equal(s.status, "ready");
  assert.equal(s.page_count, 12);
  assert.equal(s.extract_run_id, null, "no run owns a finished source");
  assert.equal(s.extract_cursor, null);
  assert.equal(await staged(many), 0, "nothing is left staged");
  const batched = await pageRows(many);
  assert.equal(batched.length, 12);
  assert.ok(batched.every((p, i) => p.page === i + 1 && p.text.includes(`Page ${i + 1} `)));
}, BY5);

scenario("handover: the result does not depend on how the pages were batched", async ({ w }) => {
  const sid = await seed(w);
  await start(w, sid);
  const one = await pageRows(sid);
  assert.equal(w.handovers.length, 0, "with the default budget a small document is one invocation");
  w.handovers.length = 0;
  // The same document again, in batches of 3.
  Deno.env.set("EXTRACT_BATCH_MAX_PAGES", "3");
  try {
    const again = await seed(w);
    await start(w, again);
    assert.ok(w.handovers.length >= 3);
    assert.deepEqual((await pageRows(again)).map((p) => [p.page, p.text, p.headings]), one.map((p) => [p.page, p.text, p.headings]));
  } finally {
    Deno.env.delete("EXTRACT_BATCH_MAX_PAGES");
  }
});

scenario("handover: between batches the row carries the progress the screen reads, and the total is known from the first", async ({ w }) => {
  const sid = await seed(w);
  const seen: Src[] = [];
  w.onHandover = async () => { seen.push(await src(sid)); };
  await start(w, sid);
  assert.deepEqual(seen.map((s) => [s.status, s.extract_cursor, s.page_count]), [["processing", 6, 12], ["processing", 11, 12]]);
}, BY5);

scenario("handover: a request while a run is alive starts nothing, clears nothing and does not change the owner", async ({ w }) => {
  const sid = await seed(w);
  let during: { status: number; json: Record<string, unknown> } | null = null;
  let owner = "";
  w.onHandover = async () => {
    if (during) return;
    owner = (await src(sid)).extract_run_id ?? "";
    const writes: string[] = [];
    w.beforeRequest = ({ method, table }) => { if (method !== "GET") writes.push(`${method} ${table}`); };
    const r = await call(w, FN, { sourceId: sid });
    w.beforeRequest = null;
    assert.deepEqual(writes, [], "the refused request tried to write nothing: it was turned away before the claim, not by it");
    during = { status: r.status, json: r.json as Record<string, unknown> };
    assert.equal(await staged(sid), 5, "the live run's staged pages are untouched by the refused request");
  };
  await start(w, sid);
  assert.equal(during!.status, 202);
  assert.equal(during!.json.already_running, true);
  assert.equal(w.handovers.length, 2, "the refused request started no run of its own");
  assert.equal((await src(sid)).status, "ready");
  assert.ok(owner);
}, BY5);

scenario("handover: a run that died resumes from its cursor and does not read the pages again", async ({ w }) => {
  const sid = await seed(w);
  w.dropHandovers = true;
  await start(w, sid);
  const dead = await src(sid);
  assert.deepEqual([dead.status, dead.extract_cursor, dead.page_count], ["processing", 6, 12], "died after the first batch");
  assert.equal(await staged(sid), 5);
  // Inside the window a retry is refused; past it the run is dead.
  const early = await call(w, FN, { sourceId: sid });
  assert.equal(early.json.already_running, true);
  await backdate(sid, 10);
  w.dropHandovers = false;
  const reads: number[][] = [];
  w.beforeRequest = ({ method, table, body }) => { if (method === "POST" && table === "source_page_items") reads.push((JSON.parse(body) as { page: number }[]).map((r) => r.page)); };
  await start(w, sid);
  assert.deepEqual(reads.flat().sort((a, b) => a - b), [6, 7, 8, 9, 10, 11, 12], "pages 1-5 were not read or staged again");
  const s = await src(sid);
  assert.equal(s.status, "ready");
  assert.equal((await pageRows(sid)).length, 12);
  assert.notEqual(s.extract_run_id, dead.extract_run_id);
}, BY5);

scenario("handover: a worker that was claimed over writes nothing", async ({ w }) => {
  const sid = await seed(w);
  w.dropHandovers = true;
  await start(w, sid);
  const stale = w.handovers[0].body; // run A's continuation, held by a worker that was slow
  await backdate(sid, 10);
  w.dropHandovers = false;
  await start(w, sid); // run B claims it and finishes
  const done = await pageRows(sid);
  assert.equal((await src(sid)).status, "ready");
  const writes: string[] = [];
  w.beforeRequest = ({ method, table }) => { if (method !== "GET") writes.push(`${method} ${table}`); };
  const r = await call(w, FN, { ...stale, internal: true }, `Bearer ${SERVICE_KEY}`);
  assert.equal(r.status, 202);
  await settle();
  assert.deepEqual(writes, [], "the stale continuation wrote nothing at all");
  assert.deepEqual((await pageRows(sid)).map((p) => p.text), done.map((p) => p.text));
}, BY5);

scenario("handover: a hand-over that is refused is a visible failure, with nothing left staged", async ({ w }) => {
  const sid = await seed(w);
  w.onHandover = () => { throw new Error("connection reset"); };
  await start(w, sid);
  const s = await src(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "extract_failed");
  assert.equal(s.extract_run_id, null);
  assert.equal(s.page_count, null);
  assert.equal(await staged(sid), 0);
}, BY5);

scenario("handover: a retry after a failure starts again from page 1 and clears what was staged", async ({ w }) => {
  const sid = await seed(w, { status: "failed" });
  await db.query(`insert into public.source_page_items (source_id, page, items, view) values ($1, 99, '[]', '[0,0,612,792]')`, [sid]);
  let leftAtFirstStage = -1;
  w.beforeRequest = async ({ method, table }) => { if (leftAtFirstStage < 0 && method === "POST" && table === "source_page_items") leftAtFirstStage = await n(`select 1 from public.source_page_items where page = 99`); };
  await start(w, sid);
  assert.equal(leftAtFirstStage, 0, "the failed run's leftover was gone before the new run staged anything (not only swept up at the end)");
  assert.equal((await src(sid)).status, "ready");
  assert.equal(await n(`select 1 from public.source_page_items`), 0, "the leftover from the failed run is gone");
  assert.equal((await pageRows(sid)).length, 12);
});

scenario("handover: a processing source with no run id (from before this existed) starts again from page 1", async ({ w }) => {
  const sid = await seed(w, { status: "processing" });
  await backdate(sid, 10);
  await start(w, sid);
  assert.equal((await src(sid)).status, "ready");
  assert.equal((await pageRows(sid)).length, 12);
});

scenario("handover: a source deleted mid-run stops quietly", async ({ w }) => {
  const sid = await seed(w);
  const after: string[] = [];
  w.onHandover = async () => {
    await db.query(`delete from public.sources where id = $1`, [sid]);
    w.beforeRequest = ({ method, table }) => { if (method !== "GET") after.push(`${method} ${table}`); };
  };
  await start(w, sid);
  assert.deepEqual(after, [], "nothing is written for a source that is gone, not even a failure");
  assert.equal(await n(`select 1 from public.sources where id = '${sid}'`), 0);
  assert.equal(await n(`select 1 from public.source_page_items`), 0, "staging went with the source (cascade)");
  assert.equal(await n(`select 1 from public.source_pages`), 0);
}, BY5);

scenario("handover: nobody but the service role can read or write the staged pages", async ({ w }) => {
  const sid = await seed(w);
  await db.query(`insert into public.source_page_items (source_id, page, items, view) values ($1, 1, '[]', '[0,0,612,792]')`, [sid]);
  await db.exec(`select set_config('request.jwt.claim.sub', '${USER_A}', false); set role authenticated;`);
  try {
    const seen = (await db.query(`select 1 from public.source_page_items`)).rows.length;
    assert.equal(seen, 0, "RLS is on and has no policy: the owner reads nothing");
    await assert.rejects(db.query(`insert into public.source_page_items (source_id, page, items, view) values ('${sid}', 2, '[]', '[]')`));
  } finally {
    await db.exec(`reset role;`);
  }
});

Deno.test("the plain text built from the layout pass's items is exactly unpdf's extractText, page by page", async () => {
  const docs: Uint8Array[] = [
    PDF(),
    buildPdf({ pages: ["", "one line", "two\nlines here\nand a third"] }),
    buildPdf({ pages: [{ lines: [{ text: "Heading", size: 20, y: 700, bold: true }, { text: "Body text line one", size: 11, y: 660 }, { text: "Body text line two", size: 11, y: 646 }, { text: "7", size: 9, y: 30 }] }] }),
  ];
  const real = "../../public/sample/measuring-social-impact.pdf";
  try { docs.push(await Deno.readFile(new URL(real, import.meta.url))); } catch { /* the sample is optional here */ }
  for (const bytes of docs) {
    const pdf = await getDocumentProxy(bytes.slice());
    const old = (await extractText(pdf, { mergePages: false })).text as string[];
    for (let i = 1; i <= pdf.numPages; i++) {
      const tc = await (await pdf.getPage(i)).getTextContent();
      const items = tc.items.filter((x) => typeof (x as { str?: unknown }).str === "string").map((x) => ({ str: (x as { str: string }).str, hasEOL: !!(x as { hasEOL?: boolean }).hasEOL }));
      assert.equal(plainTextOf(items), old[i - 1], `page ${i}`);
    }
  }
});

scenario("handover: a run whose ownership is lost between reading pages and moving the cursor hands nothing over", async ({ w }) => {
  const sid = await seed(w);
  let flipped = false;
  w.beforeRequest = async ({ method, table, body }) => {
    if (!flipped && method === "PATCH" && table === "sources" && body.includes("page_count") && body.includes("extract_cursor")) {
      flipped = true;
      await db.query(`update public.sources set extract_run_id = gen_random_uuid() where id = $1`, [sid]); // another run claimed it
    }
  };
  await start(w, sid);
  assert.equal(flipped, true);
  assert.equal(w.handovers.length, 0, "the stale run did not hand over");
  assert.equal((await src(sid)).status, "processing", "and did not fail or finish the source it no longer owns");
  assert.equal((await pageRows(sid)).length, 0);
}, BY5);

scenario("handover: a run that loses the source at the very end does not mark it ready", async ({ w }) => {
  const sid = await seed(w);
  let flipped = false;
  w.beforeRequest = async ({ method, table, body }) => {
    if (!flipped && method === "PATCH" && table === "sources" && body.includes('"status":"ready"')) {
      flipped = true;
      await db.query(`update public.sources set extract_run_id = gen_random_uuid() where id = $1`, [sid]);
    }
  };
  await start(w, sid);
  assert.equal(flipped, true);
  assert.equal((await src(sid)).status, "processing", "not ready: it no longer owned the row");
  assert.equal(await staged(sid), 12, "and it left the staged pages alone: they belong to the run that owns the row now");
});

scenario("handover: two requests arriving together: the one that loses the claim starts nothing", async ({ w }) => {
  const sid = await seed(w);
  let rival = "";
  w.beforeRequest = async ({ method, table, body }) => {
    if (!rival && method === "PATCH" && table === "sources" && body.includes('"status":"processing"')) {
      // The other request got there between this one's read and its write.
      rival = (await db.query<{ id: string }>(`update public.sources set status = 'processing', extract_run_id = gen_random_uuid(), extract_cursor = 1 where id = $1 returning extract_run_id as id`, [sid])).rows[0].id;
    }
  };
  const r = await call(w, FN, { sourceId: sid });
  await settle();
  assert.equal(r.status, 202);
  assert.equal(r.json.already_running, true, "the loser says so");
  assert.equal(downloads(w), 0, "and reads nothing");
  assert.equal((await src(sid)).extract_run_id, rival, "the winner still owns it");
});

scenario("handover: a user token that says it is internal is an ordinary request, not a continuation", async ({ w }) => {
  const sid = await seed(w);
  const r = await call(w, FN, { sourceId: sid, internal: true, runId: "whatever" });
  assert.equal(r.status, 202);
  await settle();
  assert.equal((await src(sid)).status, "ready", "started normally under its own claim");
});

scenario("handover: a batch that staged its pages and died before the cursor moved is repeated harmlessly", async ({ w }) => {
  const sid = await seed(w);
  w.dropHandovers = true;
  await start(w, sid);
  // The dead run staged pages 1-5. Put the cursor back to 1 as if it had died before the cursor write, then retry.
  await db.exec(`set session_replication_role = replica; update public.sources set extract_cursor = 1, updated_at = now() - interval '10 minutes' where id = '${sid}'; set session_replication_role = origin;`);
  w.dropHandovers = false;
  await start(w, sid);
  assert.equal((await src(sid)).status, "ready", "the repeated pages did not collide with the staged ones");
  assert.equal((await pageRows(sid)).length, 12);
}, BY5);

scenario("handover: a run that no longer owns the source cannot fail it", async ({ w }) => {
  const sid = await seed(w);
  let flipped = false;
  w.beforeRequest = async ({ method, table }) => {
    if (!flipped && method === "POST" && table === "source_page_items") {
      flipped = true;
      await db.query(`update public.sources set extract_run_id = gen_random_uuid() where id = $1`, [sid]);
      w.failNext = { method: "POST", table: "source_page_items", code: "XX000", message: "scripted staging failure" };
    }
  };
  await start(w, sid);
  assert.equal(flipped, true);
  assert.equal((await src(sid)).status, "processing", "the rival's run is not failed by the old one");
}, BY5);

scenario("handover: a staged page that has gone missing by the end is a visible failure, never a document with a hole", async ({ w }) => {
  const sid = await seed(w);
  w.onHandover = async () => { await db.query(`delete from public.source_page_items where source_id = $1 and page = 3`, [sid]); };
  await start(w, sid);
  const s = await src(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "extract_failed");
  assert.equal((await pageRows(sid)).length, 0);
}, BY5);

/**
 * The summary's Edge Function glue under test: the REAL `generate-summary/index.ts`, unmodified, through the same
 * harness as the quiz and flashcards (see harness.ts for what is real and what is not).
 *
 * The summary is a different animal from the other two, and the differences decide what is tested here:
 *   - it has no cancel, no liveness check and no swap: a regenerate DELETES the summary first and writes sections
 *     as batches arrive, so what matters is the claim, the resume, the sweep and the finish;
 *   - the "heartbeat" lives here and nowhere else: `setPhase` writes `covering` before every sweep call and
 *     `finishing` before the overview, because the sweep writes to `summaries`, not to `activities`, and a run
 *     that wrote nothing to its own row for four minutes would be called stalled and restarted on top of itself
 *     (seven paid runs in seventeen minutes, CLAUDE.md "One generation per source");
 *   - what the reader is told about missing pages is decided here, from what was asked: `pages_without_content`
 *     (asked, and the page's own text agrees it is empty), `pages_not_summarised` (asked, and the page has
 *     content), `incomplete_coverage` (never asked).
 *
 * Proof that these would notice a broken index.ts: `npm run mutate:glue`.
 */
import assert from "node:assert/strict";
import {
  bootDb, call, callRaw, goodReply, seedSource, settle, summaryResponder, until, userToken, SERVICE_KEY, USER_A, USER_B, seedUser,
  type SummaryPlan,
} from "./harness.ts";
import { support } from "./support.ts";

const db = await bootDb();
const { scenario, one, n, activity, backdate } = support(db);
const FN = "generate-summary" as const;
const start = (sourceId: string) => ({ sourceId });

type Sections = Array<{ heading: string; body: string; cite: { page: number } }>;
const summary = async (sid: string) => {
  const a = await activity(sid, "summary");
  const row = await one<{ overview: string; sections: Sections }>(`select overview, sections from public.summaries where activity_id = $1`, [a.id]);
  return { a, overview: row?.overview, sections: row?.sections ?? [] };
};
const pagesOf = (sections: Sections) => sections.map((s) => s.cite.page);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Runs a start to the end and returns the result. */
async function run(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], sid: string) {
  const r = await call(w, FN, start(sid));
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return summary(sid);
}

/* --------------------------------------------------------------------------------------------- the request */

scenario("summary: a missing Authorization header is 401, and nothing is read or written", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  const r = await call(w, FN, start(sid), null);
  assert.equal(r.status, 401);
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await n(`select 1 from public.activities`), 0);
});

scenario("summary: a body that is not JSON is 400, a missing sourceId is 400, a preflight is answered", async ({ w }) => {
  const bad = await callRaw(w, FN, "not json {", { Authorization: `Bearer ${userToken(USER_A)}` });
  assert.equal(bad.status, 400);
  assert.equal((await call(w, FN, {})).json.error, "Missing sourceId");
  const o = await callRaw(w, FN, "", {}, "OPTIONS");
  assert.equal(o.status, 200);
  assert.equal(o.headers.get("Access-Control-Allow-Origin"), "*");
});

scenario("summary: someone else's source is 404 through row-level security; a source not ready is 409", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  await seedUser(db, USER_B);
  const other = await call(w, FN, start(sid), USER_B);
  assert.equal(other.status, 404);
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await n(`select 1 from public.activities`), 0);
  const pending = await seedSource(db, USER_A, 12, "processing");
  const r = await call(w, FN, start(pending));
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "Source is processing, not ready");
});

/* ------------------------------------------------------------------------------------ the happy path */

scenario("summary: the happy path writes every page's section, an overview, a run record, and clears the phase", async ({ w }) => {
  w.claude = summaryResponder();
  const sid = await seedSource(db, USER_A, 12);
  const { a, overview, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.equal(a.error_code, null);
  assert.equal(a.phase, null, "the heartbeat phase is cleared at the end");
  assert.equal(a.resume_cursor, null);
  assert.equal(a.progress_done, 12);
  assert.equal(a.progress_total, 12);
  assert.deepEqual(pagesOf(sections), range(1, 12), "one section per page, cited to its own page");
  assert.equal(overview, "A plain overview of the whole document.");
  const run1 = await one<{ kind: string; batches_run: number; items_returned: number; items_rejected: number }>(`select * from public.generation_runs where id = $1`, [a.run_id]);
  assert.equal(run1.kind, "summary");
  assert.equal(run1.batches_run, 2, "twelve chunks at a batch of eight");
  assert.equal(run1.items_returned, 12);
  assert.equal(run1.items_rejected, 0);
  assert.equal(w.claudeCalls.length, 3, "two batches and the overview, no sweep");
});

scenario("summary: the claim names the phase `summarising` and links the run id to the activity", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A);
  const g = hold();
  w.claude = async (c) => { await g.opened; return summaryResponder()(c); };
  await call(w, FN, start(sid));
  await until(() => w.claudeCalls.length >= 1, "the first batch, held");
  const a = await activity(sid, "summary");
  assert.equal(a.status, "processing");
  assert.equal(a.phase, "summarising");
  assert.ok(a.run_id, "the activity points at its run");
  g.open();
});

/* ------------------------------------------------------------------------- one generation at a time */

scenario("summary: a second start while a run is going is 409 already_running: no run row, no model call", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A);
  const g = hold();
  w.claude = async (c) => { await g.opened; return summaryResponder()(c); };
  const first = await call(w, FN, start(sid));
  await until(() => w.claudeCalls.length >= 1, "held");
  const second = await call(w, FN, start(sid));
  assert.equal(second.status, 409);
  assert.equal(second.json.error, "already_running");
  assert.equal(second.json.activityId, first.json.activityId);
  assert.equal(await n(`select 1 from public.generation_runs`), 1);
  assert.equal(w.claudeCalls.length, 1);
  g.open();
});

scenario("summary: the window — three silent minutes is still alive, five is stalled and can be claimed over", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A);
  const g = hold();
  w.claude = async (c) => { await g.opened; return summaryResponder()(c); };
  await call(w, FN, start(sid));
  await until(() => w.claudeCalls.length >= 1, "held");
  const a = await activity(sid, "summary");
  await backdate(a.id, 3);
  assert.equal((await call(w, FN, start(sid))).status, 409);
  await backdate(a.id, 5);
  assert.equal((await call(w, FN, start(sid))).status, 202);
  g.open();
});

scenario("summary: the loser of a first-claim race is told 409 already_running, with no run row and no model call", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  w.beforeRequest = async (r) => {
    if (r.method === "POST" && r.table === "activities") {
      w.beforeRequest = null;
      await db.query(`insert into public.activities (source_id, user_id, kind, status) values ($1,$2,'summary','processing')`, [sid, USER_A]);
    }
  };
  const r = await call(w, FN, start(sid));
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "already_running");
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await n(`select 1 from public.generation_runs`), 0);
});

scenario("summary: a regenerate starts from an empty summary and does not append to the last one", async ({ w }) => {
  w.claude = summaryResponder();
  const sid = await seedSource(db, USER_A, 12);
  await run(w, sid);
  const again = await run(w, sid);
  assert.equal(again.a.status, "ready");
  assert.deepEqual(pagesOf(again.sections), range(1, 12), "twelve sections, not twenty-four");
  assert.equal(await n(`select 1 from public.summaries`), 1);
  assert.equal(await n(`select 1 from public.generation_runs`), 2);
});

/* ---------------------------------------------------------------------------- batches, halving, stopping */

scenario("summary: a batch that truncates halves and retries, and the smaller size sticks for the rest of the run", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  const real = summaryResponder();
  w.claude = (c) => {
    // Only the very first call is cut off: eight chunks are too many for one reply.
    if (c.n === 1) return { text: "{", stop: "max_tokens" };
    return real(c);
  };
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12));
  const sizes = w.claudeCalls
    .filter((c) => c.system.includes("You summarise study material"))
    .map((c) => (c.user.match(/\[c\d+\]/g) ?? []).length);
  assert.deepEqual(sizes, [8, 4, 4, 4], "eight was too many; four stuck, and was not reset to eight for the next batch");
});

scenario("summary: the model failing on the second batch keeps the first, reports why, and records where to resume", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  const real = summaryResponder();
  w.claude = (c) => (c.n === 2 ? { status: 429, body: "scripted" } : real(c));
  const { a, sections, overview } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "generation_rate_limited", "Grasp's problem says so, not incomplete_coverage");
  assert.deepEqual(pagesOf(sections), range(1, 8), "what was written stays on screen");
  assert.equal(a.resume_cursor, 8, "the retry resumes at the first chunk nobody did");
  assert.equal((await one<{ error_code: string }>(`select error_code from public.generation_runs where id = $1`, [a.run_id])).error_code, "generation_rate_limited");
  assert.equal(overview, "A plain overview of the whole document.", "the overview is still written from what exists");
  assert.equal(w.claudeCalls.filter((c) => /chunks that make up page|grouped under page headings/.test(c.system)).length, 0, "no sweep after the model could not be reached");
});

scenario("summary: a resume prunes from the cursor, keeps what worked, and does not append a second set", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  const real = summaryResponder();
  w.claude = (c) => (c.n === 2 ? { status: 429, body: "scripted" } : real(c));
  await run(w, sid);
  w.claude = real;
  const callsBefore = w.claudeCalls.length;
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12), "twelve sections, none twice");
  const asked = w.claudeCalls.slice(callsBefore).filter((c) => c.system.includes("You summarise study material"));
  assert.equal(asked.length, 1, "one batch: only the four chunks nobody had done");
  assert.equal((asked[0].user.match(/\[c\d+\]/g) ?? []).length, 4);
  // A resume that wiped the first batch would be repaired by the coverage sweep and pass everything above: the sweep
  // hides the damage. So nothing may have been swept.
  assert.equal(
    w.claudeCalls.slice(callsBefore).filter((c) => /chunks that make up page|grouped under page headings/.test(c.system)).length,
    0,
    "the first eight pages were kept, not wiped and re-swept",
  );
  assert.equal(await n(`select 1 from public.generation_runs`), 2, "a resume is a new run record");
});

scenario("summary: a resume re-runs from the first gap and prunes what it will write again, so later pages are not stored twice", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  // Page 10 is dropped by the main pass and its sweep fails, so the run ends partial with pages 11 and 12 ALREADY stored.
  w.claude = summaryResponder({ skipInBatch: (p) => p === 10, sweepOne: () => 500 });
  const first = await run(w, sid);
  assert.equal(first.a.error_code, "incomplete_coverage");
  assert.equal(first.a.resume_cursor, 9, "the first chunk of page 10");
  assert.deepEqual(pagesOf(first.sections), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12]);
  w.claude = summaryResponder();
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12), "11 and 12 are written again by the resume, so they were pruned first");
});

scenario("summary: every section citing a chunk it was never shown fails the run with all_citations_rejected", async ({ w }) => {
  w.claude = summaryResponder({ invalidCitations: true });
  const sid = await seedSource(db, USER_A, 4);
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "failed");
  assert.equal(a.error_code, "all_citations_rejected");
  assert.equal(sections.length, 0);
  const r = await one<{ items_returned: number; items_rejected: number; batches_empty: number }>(`select * from public.generation_runs where id = $1`, [a.run_id]);
  assert.equal(r.items_returned, r.items_rejected, "the rejections are counted");
  assert.ok(r.batches_empty >= 1);
});

/* --------------------------------------------------------------------------------- the coverage sweep */

scenario("summary: one page the main pass dropped is swept ALONE, and the phase names it before the call", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A, 12);
  const g = hold();
  const real = summaryResponder({ skipInBatch: (p) => p === 5 });
  w.claude = async (c) => {
    if (c.system.includes("chunks that make up page")) await g.opened;
    return real(c);
  };
  await call(w, FN, start(sid));
  await until(() => w.claudeCalls.some((c) => c.system.includes("chunks that make up page 5")), "the sweep call, held");
  const mid = await activity(sid, "summary");
  assert.equal(mid.phase, "covering", "the heartbeat names what the run is doing");
  assert.deepEqual(mid.phase_pages, [5]);
  const beat = w.writes.find((x) => x.method === "PATCH" && x.table === "activities" && x.body.includes('"covering"'));
  assert.ok(beat, "a covering write exists");
  assert.equal(beat.modelCallsSoFar, 2, "and it landed BEFORE the sweep call (after the two batches)");
  g.open();
  await settle();
  const { a, sections } = await summary(sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12), "inserted in page order");
});

scenario("summary: several dropped pages are swept in ONE grouped call, in page order", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  w.claude = summaryResponder({ skipInBatch: (p) => [3, 4, 9].includes(p) });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12));
  const grouped = w.claudeCalls.filter((c) => c.system.includes("grouped under page headings"));
  assert.equal(grouped.length, 1, "one call for the three pages");
  assert.ok(grouped[0].system.includes("3, 4, 9."));
  assert.equal(w.claudeCalls.filter((c) => /chunks that make up page \d+ of a document/.test(c.system)).length, 0, "and none page by page");
  assert.deepEqual(a.phase, null);
  assert.ok(w.writes.some((x) => x.table === "activities" && x.body.includes('"phase_pages":[3,4,9]')), "the heartbeat named the group");
});

scenario("summary: a page missing from a group reply is not an answer: it is asked again by itself", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  w.claude = summaryResponder({ skipInBatch: (p) => [3, 4].includes(p), sweepMany: (p) => (p === 4 ? "omit" : "answer") });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12));
  const single = w.claudeCalls.filter((c) => /chunks that make up page 4 of a document/.test(c.system));
  assert.equal(single.length, 1, "page 4 was asked about alone");
});

scenario("summary: a group reply that cannot be read falls back to asking page by page", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  w.claude = summaryResponder({ skipInBatch: (p) => [3, 4].includes(p), groupReply: "garbage" });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12));
  assert.equal(w.claudeCalls.filter((c) => /chunks that make up page \d+ of a document/.test(c.system)).length, 2);
});

scenario("summary: a group the API refuses stops the sweep: the identical question page by page would be refused too", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  // Seven dropped pages make TWO groups (six pages, then one). The refusal of the first must stop the second.
  w.claude = summaryResponder({ skipInBatch: (p) => p >= 3 && p <= 9, groupReply: 401 });
  const { a } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "incomplete_coverage", "never asked, so it cannot claim the pages were empty");
  const sweeps = w.claudeCalls.filter((c) => /chunks that make up page|grouped under page headings/.test(c.system));
  assert.equal(sweeps.length, 1, "the refused group, and nothing after it: no fallback page by page, no second group");
});

scenario("summary: a page asked about directly that really is empty is pages_without_content, with no retry offered", async ({ w }) => {
  // Page 1 is a cover: 12 characters of text. The batch writes nothing about it and the sweep says nothing is there.
  const sid = await seedSource(db, USER_A, 6, "ready", { 1: "Cover page." });
  w.claude = summaryResponder({ sweepOne: () => "nothing" });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "pages_without_content");
  assert.deepEqual(pagesOf(sections), range(2, 6));
  assert.equal(a.resume_cursor, null, "a retry cannot change this, so none is offered");
  assert.equal(a.error_message, "Pages not covered: 1");
});

scenario("summary: a page with content that the model says is empty is NOT called empty: pages_not_summarised, with a resume point", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 6);
  w.claude = summaryResponder({ skipInBatch: (p) => p === 3, sweepOne: () => "nothing" });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "pages_not_summarised", "the model's word is not evidence that the page is empty");
  assert.deepEqual(pagesOf(sections), [1, 2, 4, 5, 6]);
  assert.equal(a.resume_cursor, null, "the gap was asked about; asking again at the cursor would re-spend on pages that worked");
});

scenario("summary: a sweep call that fails is never asked about, so the gap stays incomplete_coverage and resumes at the first gap", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 6);
  w.claude = summaryResponder({ skipInBatch: (p) => p === 3, sweepOne: () => 500 });
  const { a } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "incomplete_coverage");
  assert.equal(a.resume_cursor, 2, "the first chunk of page 3");
});

scenario("summary: a truncated one-page sweep leaves the gap unasked (incomplete_coverage); an unreadable one counts as asked (pages_not_summarised)", async ({ w }) => {
  // Truncation returns before the page is counted as asked. An unparseable reply is counted: the model WAS asked, it
  // just gave nothing usable, which is a claim about Grasp ("couldn't be summarised"), not about the page.
  for (const [how, code] of [["truncated", "incomplete_coverage"], ["garbage", "pages_not_summarised"]] as const) {
    await db.exec(`truncate table public.sources restart identity cascade`);
    const sid = await seedSource(db, USER_A, 6);
    w.claude = summaryResponder({ skipInBatch: (p) => p === 3, sweepOne: () => how });
    const { a } = await run(w, sid);
    assert.equal(a.status, "partial", how);
    assert.equal(a.error_code, code, how);
  }
});

/* ----------------------------------------------------------------------------------------- the overview */

scenario("summary: a failing overview call does not fail an otherwise complete summary", async ({ w }) => {
  w.claude = summaryResponder({ overview: 500 });
  const sid = await seedSource(db, USER_A, 6);
  const { a, overview } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.equal(overview, "");
});

scenario("summary: a truncated overview is dropped and the drop is RECORDED on the run", async ({ w }) => {
  w.claude = summaryResponder({ overview: "truncated" });
  const sid = await seedSource(db, USER_A, 6);
  const { a, overview } = await run(w, sid);
  assert.equal(a.status, "ready");
  assert.equal(overview, "", "half a sentence is worse than none");
  assert.equal((await one<{ overview_truncated: boolean }>(`select overview_truncated from public.generation_runs where id = $1`, [a.run_id])).overview_truncated, true);
});

scenario("summary: the `finishing` phase is written before the overview call", async ({ w }) => {
  w.claude = summaryResponder();
  const sid = await seedSource(db, USER_A, 6);
  await run(w, sid);
  const idx = w.claudeCalls.findIndex((c) => c.system.includes('"overview" is 2 to 3 sentences'));
  const fin = w.writes.find((x) => x.table === "activities" && x.body.includes('"finishing"'));
  assert.ok(fin, "a finishing write exists");
  assert.equal(fin.modelCallsSoFar, idx, "and it landed before the overview call");
});

/* ---------------------------------------------------------------------------------------------- failure */

scenario("summary: no API key fails the run with a code and releases it for a retry", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  const r = await call(w, FN, start(sid));
  assert.equal(r.status, 202);
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "failed");
  assert.equal(a.error_code, "no_api_key");
  assert.equal(a.phase, null);
  assert.equal((await one<{ error_code: string }>(`select error_code from public.generation_runs where id = $1`, [a.run_id])).error_code, "no_api_key");
}, { ANTHROPIC_API_KEY: undefined });

scenario("summary: a source with no extracted pages fails with no_text", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 0);
  await call(w, FN, start(sid));
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "failed");
  assert.equal(a.error_code, "no_text");
  assert.equal(w.claudeCalls.length, 0);
});

for (const [status, code] of [[401, "generation_auth_failed"], [429, "generation_rate_limited"], [529, "generation_overloaded"]] as const) {
  scenario(`summary: Claude answering ${status} on the first batch fails the run as ${code}, with nothing kept`, async ({ w }) => {
    w.claude = () => ({ status, body: "scripted" });
    const sid = await seedSource(db, USER_A, 6);
    const { a, sections } = await run(w, sid);
    assert.equal(a.status, "failed");
    assert.equal(a.error_code, code);
    assert.equal(sections.length, 0);
    assert.equal(a.phase, null);
  });
}

scenario("summary: a run row that cannot be written fails the start with a code and a 500: no model call, the claim released", async ({ w }) => {
  // Changed on purpose (Sam, 27 Oct 2026). It used to be pinned the other way: the insert's error was not read and the
  // summary completed with no run record, silently. A run nobody can track must not run.
  w.claude = summaryResponder();
  w.failNext = { method: "POST", table: "generation_runs", code: "XX000", message: "scripted insert failure" };
  const sid = await seedSource(db, USER_A, 6);
  const r = await call(w, FN, start(sid));
  assert.equal(r.status, 500);
  assert.equal(r.json.error, "Could not start generation");
  const a = await activity(sid, "summary");
  assert.equal(a.status, "failed");
  assert.equal(a.error_code, "generation_failed");
  assert.match(String(a.error_message), /scripted insert failure/);
  assert.equal(a.phase, null);
  assert.equal(w.claudeCalls.length, 0, "no model call was made for a run that could not be recorded");
  assert.equal(await n(`select 1 from public.generation_runs`), 0);
  // The released claim lets the retry through, and that run IS recorded.
  const retry = await call(w, FN, start(sid));
  assert.equal(retry.status, 202);
  await settle();
  const done = await activity(sid, "summary");
  assert.equal(done.status, "ready");
  assert.ok(done.run_id, "and this one has its run record");
  assert.equal(await n(`select 1 from public.generation_runs`), 1);
});

/* ---------------------------------------------------------------------------------------- handover */

scenario("summary: a run that outlives its budget records its cursor, hands over, and the same run finishes", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  const real = Date.now;
  let skew = 0;
  Date.now = () => real() + skew;
  const plan = summaryResponder();
  w.claude = (c) => { if (c.n === 1) skew = 120_000; return plan(c); };
  let cursorAtHandover: number | null | undefined;
  w.onHandover = async () => { cursorAtHandover = (await activity(sid, "summary")).resume_cursor; };
  await call(w, FN, start(sid));
  await settle();
  assert.equal(cursorAtHandover, 8, "when the fresh worker is started, the row already says where it must begin");
  assert.equal(w.handovers.length, 1);
  assert.equal(w.handovers[0].fn, FN);
  assert.equal(w.handovers[0].authorization, `Bearer ${SERVICE_KEY}`);
  assert.equal(w.handovers[0].body.internal, true);
  assert.equal(w.handovers[0].body.cursor, 8);
  assert.ok(w.writes.some((x) => x.table === "activities" && x.body.includes('"resume_cursor":8')), "the cursor was written before the handover");
  const { a, sections } = await summary(sid);
  assert.equal(a.status, "ready");
  assert.deepEqual(pagesOf(sections), range(1, 12), "no page twice: a continuation prunes nothing");
  assert.equal(await n(`select 1 from public.generation_runs`), 1, "one run record across both workers");
});

scenario("summary: a user token claiming to be a continuation is not one: the request takes the ordinary start path", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  w.claude = summaryResponder();
  // internal:true with a USER token. Trusted as a continuation it would run a job against ids it invented and create
  // nothing; treated as what it is, it starts a summary for the source it names, and the claim and run row exist.
  const claimed = await call(w, FN, { sourceId: sid, activityId: "not-a-real-activity", runId: "r", cursor: 0, internal: true });
  assert.equal(claimed.status, 202);
  assert.ok(claimed.json.activityId, "an ordinary start returns the activity it claimed");
  await settle();
  assert.equal(await n(`select 1 from public.activities where source_id = $1`, [sid]), 1);
  assert.equal(await n(`select 1 from public.generation_runs`), 1);
  const bad = await call(w, FN, { internal: true, sourceId: "x" }, `Bearer ${SERVICE_KEY}`);
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, "Bad continuation");
});

/* ------------------------------------------------------------------------------------- KNOWN DEFECT */

// FIXED 27 Oct 2026 (Sam's ruling). Found by this harness, which measured it: a stalled summary run that was claimed over
// left its OLD worker alive, and when its model call returned it kept writing into the same `summaries` row (12 sections
// became 24, and it made further model calls of its own). The quiz and flashcards workers ask `isLive` around every model call;
// the summary now asks the same question in the same shape. This test was written first, ignored, and failed on the doubling.
scenario("summary: a worker whose run was claimed over stops and writes nothing more", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A, 12);
  const g1 = hold();
  const real = summaryResponder();
  w.claude = async (c) => { if (c.n === 1) await g1.opened; return real(c); };
  await call(w, FN, start(sid));
  await until(() => w.claudeCalls.length >= 1, "the first worker's call, held");
  const stuck = await activity(sid, "summary");
  await backdate(stuck.id, 5);
  assert.equal((await call(w, FN, start(sid))).status, 202);
  await until(async () => (await activity(sid, "summary")).status === "ready", "the second run to finish");
  const callsThen = w.claudeCalls.length;
  g1.open();
  await new Promise((r) => setTimeout(r, 800));
  const { sections } = await summary(sid);
  assert.deepEqual(pagesOf(sections), range(1, 12), "no section was written twice");
  assert.equal(w.claudeCalls.length, callsThen, "and the old worker asked for nothing more");
}, undefined);

/* ----------------------------------------------------------- the liveness check, one guard at a time
   Each test below makes the run stop being the live one at a DIFFERENT moment, so each guard is reached on its own. A test
   that supersedes the run only while a model call is held reaches the check after that call and never the one before the
   next, which is how a guard behind a guard goes untested. */

/** The activity now points at some other run, as it does when a stalled one is claimed over. */
async function supersede(sid: string) {
  const a = await activity(sid, "summary");
  const other = await one<{ id: string }>(
    `insert into public.generation_runs (source_id, user_id, kind, model, prompt_version, activity_id)
     values ($1, $2, 'summary', 'm', 'p', $3) returning id`, [sid, USER_A, a.id]);
  await db.query(`update public.activities set run_id = $1 where id = $2`, [other.id, a.id]);
}

scenario("summary: a run superseded BETWEEN batches makes no further model call (the check before a call)", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  w.claude = summaryResponder();
  // After the first batch's bookkeeping and before the second batch is asked for.
  w.beforeRequest = async (r) => {
    if (r.method === "PATCH" && r.table === "generation_runs") {
      w.beforeRequest = null;
      await supersede(sid);
    }
  };
  await call(w, FN, start(sid));
  await settle();
  assert.equal(w.claudeCalls.length, 1, "the second batch was never asked for: one call, not two");
  const { a, sections } = await summary(sid);
  assert.equal(a.status, "processing", "and the old worker left the row to the run that owns it");
  assert.deepEqual(pagesOf(sections), range(1, 8), "it wrote what its one reply held and nothing after");
});

scenario("summary: a reply that arrives for a superseded run is thrown away unread (the check after a call)", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A, 12);
  const g = hold();
  const real = summaryResponder();
  w.claude = async (c) => { if (c.n === 1) await g.opened; return real(c); };
  await call(w, FN, start(sid));
  await until(() => w.claudeCalls.length >= 1, "the first call, held");
  await supersede(sid);
  g.open();
  await settle();
  const { a, sections } = await summary(sid);
  assert.equal(sections.length, 0, "the late reply wrote nothing");
  assert.equal(a.status, "processing");
  assert.equal(w.claudeCalls.length, 1);
});

scenario("summary: a run whose activity is no longer processing stops (the status half of the check)", async ({ w, hold }) => {
  const sid = await seedSource(db, USER_A, 12);
  const g = hold();
  const real = summaryResponder();
  w.claude = async (c) => { if (c.n === 1) await g.opened; return real(c); };
  await call(w, FN, start(sid));
  await until(() => w.claudeCalls.length >= 1, "held");
  await db.query(`update public.activities set status = 'failed', error_code = 'by_hand' where source_id = $1`, [sid]);
  g.open();
  await settle();
  const { a, sections } = await summary(sid);
  assert.equal(sections.length, 0);
  assert.equal(a.error_code, "by_hand", "and its own result did not overwrite the row");
});

scenario("summary: a run superseded at the moment it would hand over does not hand over, and does not write a cursor", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  const real = Date.now;
  let skew = 0;
  Date.now = () => real() + skew;
  const plan = summaryResponder();
  w.claude = (c) => { if (c.n === 1) skew = 120_000; return plan(c); };
  w.beforeRequest = async (r) => {
    if (r.method === "PATCH" && r.table === "generation_runs") {
      w.beforeRequest = null;
      await supersede(sid);
    }
  };
  await call(w, FN, start(sid));
  await settle();
  assert.equal(w.handovers.length, 0, "no fresh worker was started for a run that is no longer the live one");
  assert.ok(!w.writes.some((x) => x.table === "activities" && x.body.includes('"resume_cursor":8') && x.body.length < 40), "and no cursor was written over the new run's row");
});

scenario("summary: a worker superseded just before it finishes does not write its result over the new run's row", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 6);
  w.claude = summaryResponder();
  w.beforeRequest = async (r) => {
    if (r.method === "PATCH" && r.table === "activities" && r.body.includes('"status":"ready"')) {
      w.beforeRequest = null;
      await supersede(sid);
    }
  };
  await call(w, FN, start(sid));
  await settle();
  assert.equal((await activity(sid, "summary")).status, "processing", "compare-and-set: the new run's row is not overwritten with ready");
});

scenario("summary: a superseded worker's FAILURE does not mark the new run failed", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 6);
  w.claude = () => ({ status: 401, body: "scripted" });
  w.beforeRequest = async (r) => {
    if (r.method === "PATCH" && r.table === "activities" && r.body.includes('"status":"failed"')) {
      w.beforeRequest = null;
      await supersede(sid);
    }
  };
  await call(w, FN, start(sid));
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "processing", "the new run is still going");
  assert.equal(a.error_code, null);
});

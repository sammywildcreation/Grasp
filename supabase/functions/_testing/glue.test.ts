/**
 * The Edge Function glue under test: the REAL `generate-quiz/index.ts` and `generate-flashcards/index.ts`,
 * unmodified, driven through their HTTP handlers with the world replaced at the HTTP boundary
 * (see harness.ts for what is real and what is not).
 *
 * One scenario table, run for both functions, so a rule that holds for one and not the other fails by name.
 * What exists for only one tool (the quiz's attempt lock, the flashcards' session delete) is in its own block.
 *
 * Every scenario ends by asserting the harness refused nothing (no unsupported syntax, no stray outbound
 * request): a silent refusal would otherwise read as "the glue handled it".
 *
 * Run: `npm run test:glue` (deno). Proof that these tests would notice a broken index.ts:
 * `npm run mutate:glue`, which breaks a copy of each function in ~30 ways and requires a red result.
 */
import assert from "node:assert/strict";
import {
  bootDb, call, callRaw, gate, goodReply, jwt, resetDb, seedSource, seedUser, settle, until, userToken, World,
  SERVICE_KEY, USER_A, USER_B, type ClaudeCall, type FnName,
} from "./harness.ts";

const db = await bootDb();

/* ------------------------------------------------------------------------------------------------ tools */

type Tool = {
  name: "quiz" | "flashcards";
  fn: FnName;
  setTable: string;
  itemTable: string;
  live: string;
  start: (sourceId: string, over?: Record<string, unknown>) => Record<string, unknown>;
  noValid: string;
  insertTable: string;
};

const TOOLS: Tool[] = [
  {
    name: "quiz",
    fn: "generate-quiz",
    setTable: "quizzes",
    itemTable: "quiz_questions",
    live: "live_run_id",
    start: (sourceId, over = {}) => ({ sourceId, title: "Quiz", count: 5, questionType: "mixed", difficulty: "mixed", ...over }),
    noValid: "no_valid_questions",
    insertTable: "quizzes",
  },
  {
    name: "flashcards",
    fn: "generate-flashcards",
    setTable: "flashcard_sets",
    itemTable: "flashcards",
    live: "live_set_run_id",
    start: (sourceId, over = {}) => ({ sourceId, title: "Deck", count: 5, ...over }),
    noValid: "no_valid_cards",
    insertTable: "flashcard_sets",
  },
];

/* --------------------------------------------------------------------------------------------- scenario */

type Ctx = { w: World; hold: () => ReturnType<typeof gate> };

function scenario(name: string, fn: (c: Ctx) => Promise<void>, env?: Record<string, string | undefined>) {
  Deno.test(name, async () => {
    await resetDb(db);
    const w = new World(db);
    const un = w.install(env);
    const realNow = Date.now;
    const gates: ReturnType<typeof gate>[] = [];
    try {
      await fn({ w, hold: () => { const g = gate(); gates.push(g); return g; } });
      for (const g of gates) g.open();
      await settle();
      assert.deepEqual(w.violations, [], "the harness refused something");
    } finally {
      for (const g of gates) g.open();
      Date.now = realNow;
      try { await settle(); } finally { un(); }
    }
  });
}

const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> =>
  (await db.query(sql, params)).rows[0] as T;
const n = async (sql: string, params: unknown[] = []): Promise<number> =>
  (await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0].n;
const activity = (sid: string, kind: string) =>
  one<{ id: string; status: string; error_code: string | null; run_id: string | null; progress_done: number; progress_total: number; phase: string | null; updated_at: Date } & Record<string, unknown>>(
    `select * from public.activities where source_id = $1 and kind = $2`, [sid, kind]);

/** Starts a run for the tool and waits for it to finish. Returns the start response. */
async function runToEnd(t: Tool, w: World, sid: string, over: Record<string, unknown> = {}) {
  const r = await call(w, t.fn, t.start(sid, over));
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return r;
}

/** Backdates a row's updated_at the way time would, past the trigger that keeps it honest. */
async function backdate(activityId: string, minutes: number) {
  await db.exec(`set session_replication_role = replica;
    update public.activities set updated_at = now() - interval '${minutes} minutes' where id = '${activityId}';
    set session_replication_role = origin;`);
}

/* ----------------------------------------------------------------------------- requests that start a run */

for (const t of TOOLS) {
  const T = (s: string) => `${t.name}: ${s}`;

  scenario(T("a missing Authorization header is 401, and nothing is read or written"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    const r = await call(w, t.fn, t.start(sid), null);
    assert.equal(r.status, 401);
    assert.equal(w.claudeCalls.length, 0);
    assert.equal(await n(`select 1 from public.activities`), 0);
  });

  scenario(T("a body that is not JSON is 400"), async ({ w }) => {
    const r = await callRaw(w, t.fn, "not json {", { Authorization: `Bearer ${userToken(USER_A)}` });
    assert.equal(r.status, 400);
    assert.match(r.text, /Expected a JSON body/);
  });

  scenario(T("a missing sourceId is 400, and an OPTIONS preflight is answered"), async ({ w }) => {
    const r = await call(w, t.fn, { title: "x" });
    assert.equal(r.status, 400);
    assert.equal(r.json.error, "Missing sourceId");
    const o = await callRaw(w, t.fn, "", {}, "OPTIONS");
    assert.equal(o.status, 200);
    assert.equal(o.headers.get("Access-Control-Allow-Origin"), "*");
  });

  scenario(T("someone else's source is 404 through row-level security, with no model call and no row"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    await seedUser(db, USER_B);
    const r = await call(w, t.fn, t.start(sid), USER_B);
    assert.equal(r.status, 404);
    assert.equal(r.json.error, "Not found");
    assert.equal(w.claudeCalls.length, 0);
    assert.equal(await n(`select 1 from public.activities`), 0);
    assert.equal(await n(`select 1 from public.generation_runs`), 0);
  });

  scenario(T("a source that is not ready is 409 and says which state it is in"), async ({ w }) => {
    const sid = await seedSource(db, USER_A, 12, "processing");
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 409);
    assert.equal(r.json.error, "Source is processing, not ready");
    assert.equal(w.claudeCalls.length, 0);
  });

  scenario(T("capacity answers a number with ZERO model calls and writes nothing"), async ({ w }) => {
    const sid = await seedSource(db, USER_A, 12);
    const r = await call(w, t.fn, { sourceId: sid, action: "capacity" });
    assert.equal(r.status, 200);
    assert.equal(r.json.capacity, 12);
    assert.equal(w.claudeCalls.length, 0);
    assert.equal(await n(`select 1 from public.activities`), 0);
  });

  scenario(T("capacity is scoped: a section holds fewer than the document"), async ({ w }) => {
    const sid = await seedSource(db, USER_A, 12);
    const r = await call(w, t.fn, { sourceId: sid, action: "capacity", scope: { kind: "section", title: "s", from_page: 3, to_page: 5 } });
    assert.equal(r.json.capacity, 3);
  });

  scenario(T("asking for more than the text supports is 422 with the number, BEFORE any model call"), async ({ w }) => {
    const sid = await seedSource(db, USER_A, 4);
    const r = await call(w, t.fn, t.start(sid, { count: 5 }));
    assert.equal(r.status, 422);
    assert.equal(r.json.error, "exceeds_capacity");
    assert.equal(r.json.capacity, 4);
    assert.equal(w.claudeCalls.length, 0);
    assert.equal(await n(`select 1 from public.activities`), 0, "no claim was taken");
  });

  scenario(T("a source with no extracted pages is 409 no_text"), async ({ w }) => {
    const sid = await seedSource(db, USER_A, 0);
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 409);
    assert.equal(r.json.error, "no_text");
  });

  scenario(T("the happy path: 202, a claim, a run row, items at their final positions, the live pointer on the new run"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 202);
    assert.equal(r.json.status, "processing");
    // Straight after the 202 the claim exists and says processing, with the heartbeat phase.
    const mid = await activity(sid, t.name);
    assert.ok(["processing", "ready"].includes(mid.status));
    await settle();
    const a = await activity(sid, t.name);
    assert.equal(a.status, "ready");
    assert.equal(a.progress_done, 5);
    assert.equal(a.progress_total, 5);
    assert.equal(a.phase, null, "the heartbeat phase is cleared when the run ends");
    assert.equal(a.error_code, null);
    assert.equal(a[t.live], a.run_id, "the live pointer is the run that finished");
    const positions = (await db.query<{ position: number }>(`select position from public.${t.itemTable} where run_id = $1 order by position`, [a.run_id])).rows.map((x) => x.position);
    assert.deepEqual(positions, [1, 2, 3, 4, 5], "renumbered from the in-flight positions to 1..N");
    const run = await one<{ kind: string; thinking_mode: string; items_returned: number; batches_run: number; input_tokens: string | number }>(
      `select * from public.generation_runs where id = $1`, [a.run_id]);
    assert.equal(run.kind, t.name);
    assert.equal(run.thinking_mode, "default");
    assert.equal(run.items_returned, 5);
    assert.ok(run.batches_run >= 1);
    assert.ok(Number(run.input_tokens) > 0, "tokens were recorded");
    assert.ok(w.claudeCalls.every((c) => !("thinking" in c.body)), "the default path sends no thinking field");
  });

  scenario(T("a quiz or deck that already exists is 409 would_replace with no model call, until replace is sent"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    await runToEnd(t, w, sid);
    const callsBefore = w.claudeCalls.length;
    const blocked = await call(w, t.fn, t.start(sid));
    assert.equal(blocked.status, 409);
    assert.equal(blocked.json.error, "would_replace");
    assert.equal(w.claudeCalls.length, callsBefore, "refusing cost nothing");
    assert.equal(await n(`select 1 from public.generation_runs`), 1, "a refused request writes no run row");
  });

  scenario(T("a replacement swaps on success: the old set and its items are pruned, the pointer moves"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    await runToEnd(t, w, sid);
    const first = await activity(sid, t.name);
    await runToEnd(t, w, sid, { replace: true });
    const second = await activity(sid, t.name);
    assert.equal(second.status, "ready");
    assert.notEqual(second.run_id, first.run_id);
    assert.equal(second[t.live], second.run_id);
    assert.equal(await n(`select 1 from public.${t.setTable} where run_id = $1`, [first.run_id]), 0, "the old one is gone");
    assert.equal(await n(`select 1 from public.${t.itemTable} where run_id = $1`, [first.run_id]), 0, "with its items");
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 5);
    assert.equal(await n(`select 1 from public.${t.setTable}`), 1);
  });

  scenario(T("a second start while a run is going is 409 already_running: no run row, no model call"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    const first = await call(w, t.fn, t.start(sid));
    assert.equal(first.status, 202);
    await until(() => w.claudeCalls.length >= 1, "the worker's first model call");
    const second = await call(w, t.fn, t.start(sid, { replace: true }));
    assert.equal(second.status, 409);
    assert.equal(second.json.error, "already_running");
    assert.equal(second.json.activityId, first.json.activityId);
    assert.equal(await n(`select 1 from public.generation_runs`), 1, "the refused request wrote no run row");
    assert.equal(w.claudeCalls.length, 1, "and made no model call");
    g.open();
  });

  scenario(T("the heartbeat: the claim names a phase, and a write during the run bumps updated_at"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const first = hold();
    const second = hold();
    // Hold the first model call, so the activity is exactly as the claim left it; then hold the second, so the run is mid-way.
    w.claude = async (c) => { await (c.n === 1 ? first : second).opened; return goodReply(c); };
    await call(w, t.fn, t.start(sid, { count: 5 }));
    await until(() => w.claudeCalls.length >= 1, "the first call, held");
    const claimed = await activity(sid, t.name);
    assert.equal(claimed.status, "processing");
    assert.ok(claimed.phase, "the claim sets a phase");
    first.open();
    await until(() => w.claudeCalls.length >= 2, "the second call, held");
    const mid = await activity(sid, t.name);
    assert.equal(mid.status, "processing");
    assert.ok(mid.updated_at.getTime() > claimed.updated_at.getTime(), "a write during the run bumped updated_at: the heartbeat that keeps a busy run from reading as stalled");
    assert.ok(mid.progress_done >= 1, "and the first batch's items are counted");
    second.open();
  });

  scenario(T("the heartbeat: a phase write lands BEFORE the first model call, so a long call never starts on a stale updated_at"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    await call(w, t.fn, t.start(sid));
    await until(() => w.claudeCalls.length >= 1, "the first call, held");
    // The claim of a first run is an INSERT. A PATCH carrying a phase before any model call is the heartbeat.
    const beat = w.writes.filter((x) => x.method === "PATCH" && x.table === "activities" && x.modelCallsSoFar === 0 && x.body.includes('"phase"'));
    assert.ok(beat.length >= 1, "no phase write before the first model call");
    g.open();
  });

  scenario(T("a stalled run (silent past the window) can be claimed over, and the old worker cannot clobber the new run"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const g1 = hold();
    const g2 = hold();
    w.claude = async (c) => { if (c.n === 1) await g1.opened; else if (c.n === 2) await g2.opened; return goodReply(c); };
    const first = await call(w, t.fn, t.start(sid));
    await until(() => w.claudeCalls.length >= 1, "the first worker's call, held");
    const stuck = await activity(sid, t.name);
    assert.equal((await call(w, t.fn, t.start(sid, { replace: true }))).status, 409, "fresh: refused");
    await backdate(stuck.id, 5);
    const second = await call(w, t.fn, t.start(sid, { replace: true }));
    assert.equal(second.status, 202, JSON.stringify(second.json));
    assert.equal(second.json.activityId, first.json.activityId, "the same activity, claimed over by a new run");
    await until(() => w.claudeCalls.length >= 2, "the second run's call, held");
    // The first worker's reply arrives while the second run is STILL going. It must find it is no longer the
    // run the activity points at and stop: no further model call, nothing written.
    g1.open();
    // 100 ms of real time: the worker under test must NOT act, so there is no event to wait for. If this flakes on a slow
    // machine, WIDEN it. Never remove it: without it the assertion below can pass before the worker has had its chance.
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(w.claudeCalls.length, 2, "the old worker asked for nothing more");
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 0, "and wrote no items");
    g2.open();
    await settle();
    const after = await activity(sid, t.name);
    assert.equal(after.status, "ready");
    assert.notEqual(after.run_id, stuck.run_id);
    assert.equal(after[t.live], after.run_id);
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 5);
  });

  scenario(T("the loser of a first-claim race is told 409 already_running: no run row, no model call"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    // Between this request's read of the activity and its insert, another request wins the insert.
    w.beforeRequest = async (r) => {
      if (r.method === "POST" && r.table === "activities") {
        w.beforeRequest = null;
        await db.query(`insert into public.activities (source_id, user_id, kind, status) values ($1,$2,$3,'processing')`, [sid, USER_A, t.name]);
      }
    };
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 409);
    assert.equal(r.json.error, "already_running");
    assert.equal(w.claudeCalls.length, 0);
    assert.equal(await n(`select 1 from public.generation_runs`), 0);
    assert.equal(await n(`select 1 from public.activities`), 1, "exactly one activity: the winner's");
  });

  scenario(T("the claim's conditional update is atomic: a run touched inside the window is not taken, one past it is"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    await call(w, t.fn, t.start(sid));
    await until(() => w.claudeCalls.length >= 1, "first call");
    const a = await activity(sid, t.name);
    await backdate(a.id, 3);
    assert.equal((await call(w, t.fn, t.start(sid, { replace: true }))).status, 409, "3 minutes of silence is still alive");
    await backdate(a.id, 5);
    assert.equal((await call(w, t.fn, t.start(sid, { replace: true }))).status, 202, "5 minutes is not");
    g.open();
  });

  /* ------------------------------------------------------------------------------------------ cancel */

  scenario(T("cancel with nothing running is 409 not_running and changes nothing"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    assert.equal((await call(w, t.fn, { sourceId: sid, action: "cancel" })).json.error, "not_running", "no activity at all");
    await runToEnd(t, w, sid);
    const before = await activity(sid, t.name);
    const r = await call(w, t.fn, { sourceId: sid, action: "cancel" });
    assert.equal(r.status, 409);
    assert.equal(r.json.error, "not_running");
    const after = await activity(sid, t.name);
    assert.equal(after.status, "ready");
    assert.equal(after.run_id, before.run_id);
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 5, "a cancel that lost to the finish deleted nothing");
  });

  scenario(T("cancelling a FIRST run: the activity is failed/cancelled, nothing is live, the run's rows are gone, its late reply is discarded"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    await call(w, t.fn, t.start(sid));
    await until(() => w.claudeCalls.length >= 1, "the model call in flight");
    const running = await activity(sid, t.name);
    const r = await call(w, t.fn, { sourceId: sid, action: "cancel" });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, "failed");
    const cancelled = await activity(sid, t.name);
    assert.equal(cancelled.status, "failed");
    assert.equal(cancelled.error_code, "cancelled");
    assert.equal(cancelled[t.live], null, "nothing is live");
    assert.equal(await n(`select 1 from public.${t.setTable}`), 0, "the run's own set is deleted");
    assert.equal((await one<{ error_code: string }>(`select error_code from public.generation_runs where id = $1`, [running.run_id])).error_code, "cancelled");
    // The reply the worker was waiting on arrives now. A cancel costs at most the call already in flight.
    g.open();
    await settle();
    const after = await activity(sid, t.name);
    assert.equal(after.status, "failed", "the late reply did not resurrect or overwrite the run");
    assert.equal(after.error_code, "cancelled");
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 0, "and wrote no items");
    assert.equal(w.claudeCalls.length, 1, "no further model call after the cancel");
  });

  scenario(T("cancelling a REPLACEMENT: the older one survives whole and the activity is restored from it"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    await runToEnd(t, w, sid);
    const older = await activity(sid, t.name);
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    const callsBefore = w.claudeCalls.length;
    await call(w, t.fn, t.start(sid, { replace: true }));
    await until(() => w.claudeCalls.length > callsBefore, "the replacement's model call");
    const r = await call(w, t.fn, { sourceId: sid, action: "cancel" });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, "ready", "restored, not left failed over something readable");
    const restored = await activity(sid, t.name);
    assert.equal(restored.status, "ready");
    assert.equal(restored[t.live], older.run_id);
    assert.equal(restored.progress_done, 5);
    assert.equal(await n(`select 1 from public.${t.setTable}`), 1, "only the older set remains");
    assert.equal(await n(`select 1 from public.${t.itemTable} where run_id = $1`, [older.run_id]), 5, "its items untouched");
    g.open();
    await settle();
    const after = await activity(sid, t.name);
    assert.equal(after.status, "ready");
    assert.equal(after[t.live], older.run_id, "the late reply neither swapped nor pruned");
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 5);
    assert.equal(await n(`select 1 from public.${t.setTable}`), 1);
  });


  /* ----------------------------------- a cancel that lands inside a window the code has already checked */

  scenario(T("a cancel that loses a race to the finish is 409 and deletes nothing"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    await call(w, t.fn, t.start(sid));
    await until(() => w.claudeCalls.length >= 1, "the run, held");
    const running = await activity(sid, t.name);
    // Between the cancel's read and its flip, the run finishes: the activity is no longer going.
    w.beforeRequest = async (r) => {
      if (r.method === "PATCH" && r.table === "activities") {
        w.beforeRequest = null;
        await db.query(`update public.activities set status = 'ready', ${t.live} = run_id where id = $1`, [running.id]);
      }
    };
    const r = await call(w, t.fn, { sourceId: sid, action: "cancel" });
    assert.equal(r.status, 409);
    assert.equal(r.json.error, "not_running");
    assert.equal(await n(`select 1 from public.${t.setTable}`), 1, "the run's own set was NOT deleted by a cancel that did not apply");
    assert.equal((await activity(sid, t.name)).status, "ready");
    g.open();
  });

  scenario(T("a cancel that lands before the swap leaves the OLDER one live: the swap is conditional and the prune follows it"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    await runToEnd(t, w, sid);
    const older = await activity(sid, t.name);
    // After the run has checked it is still live and before it swaps, the cancel restores the older one.
    w.beforeRequest = async (r) => {
      if (r.method === "PATCH" && r.table === "activities" && r.body.includes(`"${t.live}"`)) {
        w.beforeRequest = null;
        await db.query(`update public.activities set status = 'ready' where id = $1`, [older.id]);
      }
    };
    await call(w, t.fn, t.start(sid, { replace: true }));
    await settle();
    const after = await activity(sid, t.name);
    assert.equal(after[t.live], older.run_id, "the swap did not apply");
    assert.equal(await n(`select 1 from public.${t.itemTable} where run_id = $1`, [older.run_id]), 5, "and the prune did not run: the older one still has its items");
    assert.equal(await n(`select 1 from public.${t.setTable} where run_id = $1`, [older.run_id]), 1);
  });

  scenario(T("a cancel that lands before a failed replacement's restore is not overwritten by it"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    await runToEnd(t, w, sid);
    const older = await activity(sid, t.name);
    w.claude = () => ({ status: 401, body: "scripted" });
    w.beforeRequest = async (r) => {
      if (r.method === "PATCH" && r.table === "activities" && r.body.includes("run_failed")) {
        w.beforeRequest = null;
        await db.query(`update public.activities set status = 'ready' where id = $1`, [older.id]);
      }
    };
    await call(w, t.fn, t.start(sid, { replace: true }));
    await settle();
    const after = await activity(sid, t.name);
    assert.equal(after.error_code, null, "the restore did not write over what the cancel left");
    assert.equal(after[t.live], older.run_id);
  });


  scenario(T("cancelling a RESUME stops its worker: the shared run is left alone and gets no late items"), async ({ w, hold }) => {
    const sid = await seedSource(db, USER_A);
    w.claude = (c) => {
      const r = goodReply(c);
      if (!("text" in r)) return r;
      const parsed = JSON.parse(r.text);
      const key = Object.keys(parsed)[0];
      parsed[key] = parsed[key].filter((x: { slot: number }) => x.slot !== 3);
      return { text: JSON.stringify(parsed) };
    };
    await call(w, t.fn, t.start(sid));
    await settle();
    assert.equal((await activity(sid, t.name)).status, "partial");
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 4);
    // The resume shares the run (and its set row) with the partial result, so a cancel deletes nothing of it.
    const g = hold();
    w.claude = async (c) => { await g.opened; return goodReply(c); };
    const callsBefore = w.claudeCalls.length;
    const resumed = await call(w, t.fn, { sourceId: sid, resume: true });
    assert.equal(resumed.status, 202, JSON.stringify(resumed.json));
    await until(() => w.claudeCalls.length > callsBefore, "the resume's model call, held");
    const r = await call(w, t.fn, { sourceId: sid, action: "cancel" });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, "partial", "restored to what it was");
    g.open();
    // 100 ms of real time, for the same reason as the wait in the stalled-run scenario: widen on flake, never remove.
    await new Promise((res) => setTimeout(res, 100));
    await settle();
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 4, "the late reply wrote nothing into the shared run");
    assert.equal(w.claudeCalls.length, callsBefore + 1, "and nothing more was asked");
    assert.equal((await activity(sid, t.name)).status, "partial");
  });

  scenario(T("a cancel that lands before a first run's plain failure is not overwritten by it"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    w.claude = () => ({ status: 401, body: "scripted" });
    w.beforeRequest = async (r) => {
      if (r.method === "PATCH" && r.table === "activities" && r.body.includes("generation_auth_failed")) {
        w.beforeRequest = null;
        await db.query(`update public.activities set status = 'failed', error_code = 'cancelled' where source_id = $1`, [sid]);
      }
    };
    await call(w, t.fn, t.start(sid));
    await settle();
    const a = await activity(sid, t.name);
    assert.equal(a.error_code, "cancelled", "the failure did not write over the cancel");
  });

  /* ----------------------------------------------------------------------------------------- failure */

  scenario(T("no API key: the run fails with a code, and the claim is released so a retry can start"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 202);
    await settle();
    const a = await activity(sid, t.name);
    assert.equal(a.status, "failed");
    assert.equal(a.error_code, "no_api_key");
    assert.equal(w.claudeCalls.length, 0);
    Deno.env.set("ANTHROPIC_API_KEY", "sk-test");
    const retry = await call(w, t.fn, t.start(sid));
    assert.equal(retry.status, 202, "a failed run does not block the next one");
    await settle();
    assert.equal((await activity(sid, t.name)).status, "ready");
  }, { ANTHROPIC_API_KEY: undefined });

  for (const [status, code] of [[401, "generation_auth_failed"], [429, "generation_rate_limited"], [529, "generation_overloaded"], [500, "generation_failed"]] as const) {
    scenario(T(`Claude answers ${status} on a first run: failed with ${code}, nothing live, rows cleaned up`), async ({ w }) => {
      const sid = await seedSource(db, USER_A);
      w.claude = () => ({ status, body: "scripted" });
      await call(w, t.fn, t.start(sid));
      await settle();
      const a = await activity(sid, t.name);
      assert.equal(a.status, "failed");
      assert.equal(a.error_code, code);
      assert.equal(a[t.live], null);
      assert.equal(await n(`select 1 from public.${t.setTable}`), 0, "the failed run deleted its own set");
      assert.equal((await one<{ error_code: string }>(`select error_code from public.generation_runs where id = $1`, [a.run_id])).error_code, code, "the real reason is on the run record");
    });
  }

  scenario(T("a reply that is not usable fails the run with the tool's own code"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    w.claude = () => ({ text: "I am sorry, I cannot help with that." });
    await call(w, t.fn, t.start(sid));
    await settle();
    const a = await activity(sid, t.name);
    assert.equal(a.status, "failed");
    assert.equal(a.error_code, t.noValid);
  });

  scenario(T("a FAILED REPLACEMENT restores the older one: ready, marked run_failed, the older untouched"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    await runToEnd(t, w, sid);
    const older = await activity(sid, t.name);
    w.claude = () => ({ status: 401, body: "scripted" });
    await call(w, t.fn, t.start(sid, { replace: true }));
    await settle();
    const a = await activity(sid, t.name);
    assert.equal(a.status, "ready", "the reader is not stranded behind a failure");
    assert.equal(a.error_code, "run_failed");
    assert.equal(a[t.live], older.run_id);
    assert.equal(a.progress_done, 5);
    assert.equal(await n(`select 1 from public.${t.setTable}`), 1);
    assert.equal(await n(`select 1 from public.${t.itemTable} where run_id = $1`, [older.run_id]), 5);
  });

  scenario(T("a PARTIAL result: a slot the model never fills is reported partial, with the tool's code"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    // Slot 3 is never answered, on the first attempt or the retry.
    w.claude = (c: ClaudeCall) => {
      const r = goodReply(c);
      if (!("text" in r)) return r;
      const parsed = JSON.parse(r.text);
      const key = Object.keys(parsed)[0];
      parsed[key] = parsed[key].filter((x: { slot: number }) => x.slot !== 3);
      return { text: JSON.stringify(parsed) };
    };
    await call(w, t.fn, t.start(sid));
    await settle();
    const a = await activity(sid, t.name);
    assert.equal(a.status, "partial");
    assert.equal(a.error_code, t.name === "quiz" ? "questions_not_written" : "cards_not_written");
    assert.equal(a.progress_done, 4);
    assert.equal(a.progress_total, 5);
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 4);
    assert.equal(a[t.live], a.run_id, "a partial result is live and readable");
  });

  scenario(T("a failure while starting releases the claim: failing the run-row insert leaves the activity failed, not processing"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    w.failNext = { method: "POST", table: "generation_runs", code: "XX000", message: "scripted insert failure" };
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 500);
    assert.equal(r.json.error, "Could not start generation");
    const a = await activity(sid, t.name);
    assert.equal(a.status, "failed");
    assert.equal(a.error_code, "generation_failed");
    assert.equal(a.phase, null);
    assert.equal(w.claudeCalls.length, 0);
    const retry = await call(w, t.fn, t.start(sid));
    assert.equal(retry.status, 202, "the released claim lets the retry through");
  });

  scenario(T("a failure writing the set row releases the claim too"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    w.failNext = { method: "POST", table: t.insertTable, code: "XX000", message: "scripted insert failure" };
    const r = await call(w, t.fn, t.start(sid));
    assert.equal(r.status, 500);
    assert.equal((await activity(sid, t.name)).status, "failed");
    assert.equal(w.claudeCalls.length, 0);
  });

  /* ----------------------------------------------------------------------------- handover and continuation */

  scenario(T("a run that outlives its time budget hands over to a fresh worker, which finishes the same run"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    const real = Date.now;
    let skew = 0;
    Date.now = () => real() + skew;
    // The first model call "takes" two minutes: the budget is gone before the next batch.
    w.claude = (c) => { if (c.n === 1) skew = 120_000; return goodReply(c); };
    await call(w, t.fn, t.start(sid));
    await settle();
    assert.equal(w.handovers.length, 1, "exactly one handover");
    const h = w.handovers[0];
    assert.equal(h.fn, t.fn);
    assert.equal(h.authorization, `Bearer ${SERVICE_KEY}`, "the continuation proves itself with the service key");
    assert.equal(h.body.internal, true);
    const a = await activity(sid, t.name);
    assert.equal(a.status, "ready");
    assert.equal(a.progress_done, 5);
    assert.equal(await n(`select 1 from public.generation_runs`), 1, "one run record across both workers");
    assert.equal(await n(`select 1 from public.${t.itemTable}`), 5);
    assert.equal(w.claudeCalls.length, 2, "no slot was asked twice");
  });

  scenario(T("a continuation request needs the service key AND its ids: a user token claiming internal is not one"), async ({ w }) => {
    const sid = await seedSource(db, USER_A);
    const ids = { sourceId: sid, activityId: "a", quizRunId: "q", setRunId: "q", runId: "r" };
    const claimed = await call(w, t.fn, { ...ids, internal: true });
    assert.notEqual(claimed.status, 202, "a user-token request is treated as an ordinary start");
    assert.equal(w.claudeCalls.length, 0);
    const bad = await call(w, t.fn, { internal: true, sourceId: sid }, `Bearer ${SERVICE_KEY}`);
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error, "Bad continuation");
  });
}

/* ----------------------------------------------------------------------------------- quiz only */

scenario("quiz: an unfinished attempt refuses a new run with 409 and the attempt's id, before any model call", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  await runToEnd(TOOLS[0], w, sid);
  const a = await activity(sid, "quiz");
  const att = await one<{ id: string }>(`insert into public.quiz_attempts (activity_id, run_id, user_id) values ($1,$2,$3) returning id`, [a.id, a.live_run_id, USER_A]);
  const callsBefore = w.claudeCalls.length;
  const r = await call(w, "generate-quiz", TOOLS[0].start(sid, { replace: true }));
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "attempt_in_progress");
  assert.equal(r.json.attemptId, att.id);
  assert.equal(w.claudeCalls.length, callsBefore);
  assert.equal(await n(`select 1 from public.generation_runs`), 1);
  // Finishing the attempt lifts the lock.
  await db.query(`update public.quiz_attempts set finished_at = now() where id = $1`, [att.id]);
  assert.equal((await call(w, "generate-quiz", TOOLS[0].start(sid, { replace: true }))).status, 202);
});

scenario("quiz: an attempt that begins between the check and the claim is refused by the database and answered 409, not 500", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  await runToEnd(TOOLS[0], w, sid);
  const a = await activity(sid, "quiz");
  // The reader starts an attempt after the function looked and before it claims the activity.
  w.beforeRequest = async (r) => {
    if (r.method === "PATCH" && r.table === "activities") {
      w.beforeRequest = null;
      await db.query(`insert into public.quiz_attempts (activity_id, run_id, user_id) values ($1,$2,$3)`, [a.id, a.live_run_id, USER_A]);
    }
  };
  const callsBefore = w.claudeCalls.length;
  const r = await call(w, "generate-quiz", TOOLS[0].start(sid, { replace: true }));
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "attempt_in_progress");
  assert.equal(w.claudeCalls.length, callsBefore);
});

scenario("quiz: resume fills only the missing slots of a partial quiz and keeps the same quiz row", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  const drop3 = (c: ClaudeCall) => {
    const r = goodReply(c);
    if (!("text" in r)) return r;
    const parsed = JSON.parse(r.text);
    parsed.questions = parsed.questions.filter((x: { slot: number }) => x.slot !== 3);
    return { text: JSON.stringify(parsed) };
  };
  w.claude = drop3;
  await call(w, "generate-quiz", TOOLS[0].start(sid));
  await settle();
  const partial = await activity(sid, "quiz");
  assert.equal(partial.status, "partial");
  w.claude = goodReply;
  const callsBefore = w.claudeCalls.length;
  const r = await call(w, "generate-quiz", { sourceId: sid, resume: true });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const done = await activity(sid, "quiz");
  assert.equal(done.status, "ready");
  assert.equal(done.live_run_id, partial.live_run_id, "the same quiz, resumed");
  assert.equal(await n(`select 1 from public.quizzes`), 1);
  assert.equal(await n(`select 1 from public.quiz_questions`), 5);
  const asked = w.claudeCalls.slice(callsBefore);
  assert.equal(asked.length, 1, "one call, for the one missing slot");
  const positions = (await db.query<{ position: number }>(`select position from public.quiz_questions order by position`)).rows.map((x) => x.position);
  assert.deepEqual(positions, [1, 2, 3, 4, 5], "renumbered by slot order, the late slot in its place");
});

scenario("quiz: the thinking experiment is refused unless its secret is set, never silently ignored", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  const off = await call(w, "generate-quiz", TOOLS[0].start(sid, { thinking: "disabled" }));
  assert.equal(off.status, 400);
  assert.equal(off.json.error, "experiment_disabled");
  const junk = await call(w, "generate-quiz", TOOLS[0].start(sid, { thinking: "maybe" }));
  assert.equal(junk.status, 400);
  assert.equal(junk.json.error, "thinking is not valid", "a value that is not a mode is refused as invalid, not as a disabled experiment");
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await n(`select 1 from public.activities`), 0);
});

scenario("quiz: with the secret set, the experiment arm is sent to the model and recorded on the run", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  const r = await call(w, "generate-quiz", TOOLS[0].start(sid, { thinking: "disabled" }));
  assert.equal(r.status, 202);
  await settle();
  assert.ok(w.claudeCalls.length > 0);
  assert.ok(w.claudeCalls.every((c) => JSON.stringify(c.body.thinking) === '{"type":"disabled"}'));
  assert.equal((await one<{ thinking_mode: string }>(`select thinking_mode from public.generation_runs`)).thinking_mode, "disabled");
}, { QUIZ_THINKING_EXPERIMENT: "1" });

/* ------------------------------------------------------------------------------- flashcards only */

/** Sessions belong to the DECK (the activity), not to a run: flashcard_sessions has no run_id since 8 Oct. */
async function openSession(activityId: string) {
  return one<{ id: string }>(`insert into public.flashcard_sessions (activity_id, user_id) values ($1,$2) returning id`, [activityId, USER_A]);
}

scenario("flashcards: a replacement ENDS the reader's open sessions explicitly, on success", async ({ w }) => {
  const t = TOOLS[1];
  const sid = await seedSource(db, USER_A);
  await runToEnd(t, w, sid);
  const a = await activity(sid, "flashcards");
  await openSession(a.id);
  assert.equal(await n(`select 1 from public.flashcard_sessions`), 1);
  await runToEnd(t, w, sid, { replace: true });
  assert.equal(await n(`select 1 from public.flashcard_sessions`), 0, "the old deck's sessions went with it");
  assert.equal(await n(`select 1 from public.flashcards`), 5);
});

scenario("flashcards: a failed replacement does NOT touch the sessions of the deck that survives", async ({ w }) => {
  const t = TOOLS[1];
  const sid = await seedSource(db, USER_A);
  await runToEnd(t, w, sid);
  const a = await activity(sid, "flashcards");
  await openSession(a.id);
  w.claude = () => ({ status: 401, body: "scripted" });
  await call(w, t.fn, t.start(sid, { replace: true }));
  await settle();
  assert.equal((await activity(sid, "flashcards")).status, "ready");
  assert.equal(await n(`select 1 from public.flashcard_sessions`), 1, "the reader keeps their place in the deck they still have");
});

scenario("flashcards: a RESUME keeps the same deck AND its sessions", async ({ w }) => {
  const t = TOOLS[1];
  const sid = await seedSource(db, USER_A);
  w.claude = (c) => {
    const r = goodReply(c);
    if (!("text" in r)) return r;
    const parsed = JSON.parse(r.text);
    parsed.cards = parsed.cards.filter((x: { slot: number }) => x.slot !== 3);
    return { text: JSON.stringify(parsed) };
  };
  await call(w, t.fn, t.start(sid));
  await settle();
  const partial = await activity(sid, "flashcards");
  assert.equal(partial.status, "partial");
  await openSession(partial.id);
  w.claude = goodReply;
  const r = await call(w, t.fn, { sourceId: sid, resume: true });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const done = await activity(sid, "flashcards");
  assert.equal(done.status, "ready");
  assert.equal(done.live_set_run_id, partial.live_set_run_id, "the same deck, resumed");
  assert.equal(await n(`select 1 from public.flashcards`), 5);
  assert.equal(await n(`select 1 from public.flashcard_sessions`), 1, "a resume must not wipe review progress");
});

scenario("flashcards: an open session does not block a new run (the session lock was dropped on purpose)", async ({ w }) => {
  const t = TOOLS[1];
  const sid = await seedSource(db, USER_A);
  await runToEnd(t, w, sid);
  const a = await activity(sid, "flashcards");
  await openSession(a.id);
  const r = await call(w, t.fn, t.start(sid, { replace: true }));
  assert.equal(r.status, 202, JSON.stringify(r.json));
});

scenario("both functions answer to the same user token shape: a token with another role is not trusted as the owner", async ({ w }) => {
  const sid = await seedSource(db, USER_A);
  await seedUser(db, USER_B);
  const anon = await call(w, "generate-quiz", TOOLS[0].start(sid), `Bearer ${jwt({ role: "anon" })}`);
  assert.equal(anon.status, 404, "an anonymous caller sees no sources through RLS");
  assert.equal(w.claudeCalls.length, 0);
});

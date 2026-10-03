/**
 * The summary's halving loop, handover and claim were lifted into _shared. That
 * is only a refactor if nothing changed, and "nothing changed" is a claim that
 * wants evidence rather than a reading. So the code as it stood BEFORE the
 * lift is copied in here, verbatim, as the reference, and run against the new
 * shared code on the same inputs. They must agree on the result and, for the
 * claim, on every statement issued to the database.
 */
import assert from "node:assert/strict";
import { askWithHalving, GenerationError, selfInvoke } from "./generation.ts";
import { claimActivity, isRunning } from "./claim.ts";
import { supabaseClaimStore } from "./claim-store.ts";
import { batchAt } from "./citations.ts";

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

/* ---------------------------------------------------------------- halving */

// Verbatim from generate-summary before the lift, with `callClaude` and the
// section arithmetic replaced by the `ask` stub the test controls.
async function oldAskForBatch(chunks, at, startSize, ask, warn) {
  let size = startSize;
  for (;;) {
    const batch = batchAt(chunks, at, size);

    let result;
    try {
      result = await ask(batch);
    } catch (e) {
      if (e instanceof GenerationError) return { ok: false, error: e };
      throw e;
    }

    if (!result.truncated) {
      return { ok: true, batch, text: result.text, size };
    }

    if (batch.length <= 1) {
      return {
        ok: false,
        error: new GenerationError(
          "generation_truncated",
          `A single chunk at ${at} could not be answered in one reply`,
        ),
      };
    }

    size = Math.max(1, Math.floor(batch.length / 2));
    warn(
      `generate-summary: batch at ${at} truncated at ${batch.length} ` +
        `chunks, retrying at ${size}`,
    );
  }
}

const items = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}` }));

function scenario(limit, throwAt) {
  // A reply truncates whenever the batch is longer than `limit`.
  let calls = 0;
  return async (batch) => {
    calls += 1;
    if (throwAt === calls) throw new GenerationError("no_credit", "empty");
    return { text: `ok:${batch.length}`, truncated: batch.length > limit };
  };
}

await t("halving agrees with the old loop across every start size, limit, position and failure", async () => {
  let compared = 0;
  for (const startSize of [1, 2, 3, 5, 8, 15, 40]) {
    for (const limit of [0, 1, 2, 3, 5, 7, 8, 100]) {
      for (const at of [0, 7, 39]) {
        for (const throwAt of [0, 1, 2]) {
          const oldWarns = [], newWarns = [];
          const a = await oldAskForBatch(items, at, startSize, scenario(limit, throwAt), (m) => oldWarns.push(m));
          const b = await askWithHalving({
            items, at, startSize, unit: "chunk", call: scenario(limit, throwAt),
            onHalve: ({ at: x, from, to }) =>
              newWarns.push(`generate-summary: batch at ${x} truncated at ${from} chunks, retrying at ${to}`),
          });
          const norm = (r) => r.ok
            ? { ok: true, batch: r.batch.map((x) => x.id), text: r.text, size: r.size }
            : { ok: false, code: r.error.code, message: r.error.message };
          assert.deepEqual(norm(b), norm(a), `start ${startSize} limit ${limit} at ${at} throwAt ${throwAt}`);
          assert.deepEqual(newWarns, oldWarns, `warn lines: start ${startSize} limit ${limit}`);
          compared += 1;
        }
      }
    }
  }
  assert.equal(compared, 7 * 8 * 3 * 3);
});

await t("a non-GenerationError is rethrown by both, not swallowed", async () => {
  const boom = async () => { throw new TypeError("bug"); };
  await assert.rejects(oldAskForBatch(items, 0, 4, boom, () => {}), TypeError);
  await assert.rejects(askWithHalving({ items, at: 0, startSize: 4, unit: "chunk", call: boom }), TypeError);
});

await t("the unit names what could not be answered", async () => {
  const r = await askWithHalving({
    items, at: 3, startSize: 2, unit: "slot",
    call: async () => ({ text: "", truncated: true }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.message, "A single slot at 3 could not be answered in one reply");
});

/* ---------------------------------------------------------------- handover */

await t("selfInvoke posts the same request the summary always did, to the named function", async () => {
  const realFetch = globalThis.fetch, realDeno = globalThis.Deno;
  const calls = [];
  globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "svc" })[k] } };
  globalThis.fetch = async (url, init) => { calls.push([url, init]); return new Response("ok", { status: 202 }); };
  try {
    await selfInvoke("generate-summary", { sourceId: "s", cursor: 8 });
    const [url, init] = calls[0];
    assert.equal(url, "https://x.supabase.co/functions/v1/generate-summary");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer svc");
    assert.deepEqual(JSON.parse(init.body), { sourceId: "s", cursor: 8, internal: true });

    await selfInvoke("generate-quiz", {});
    assert.equal(calls[1][0], "https://x.supabase.co/functions/v1/generate-quiz");
  } finally { globalThis.fetch = realFetch; globalThis.Deno = realDeno; }
});

await t("a refused handover throws generation_handover_failed with the status and body", async () => {
  const realFetch = globalThis.fetch, realDeno = globalThis.Deno;
  globalThis.Deno = { env: { get: () => "x" } };
  globalThis.fetch = async () => new Response("nope".padEnd(500, "!"), { status: 403 });
  try {
    await assert.rejects(selfInvoke("generate-summary", {}), (e) =>
      e.code === "generation_handover_failed" &&
      e.message === `Continuation refused: 403 ${"nope".padEnd(500, "!").slice(0, 200)}`);
  } finally { globalThis.fetch = realFetch; globalThis.Deno = realDeno; }
});

/* ------------------------------------------------------------------- claim */

// A fake of the supabase-js builder surface the claim uses. It records every
// statement, so two implementations can be compared on what they SENT.
function fakeDb({ updateData = [{ id: "A" }], updateError = null, insertResult, winner = { id: "W" } }) {
  const calls = [];
  const builder = (table) => {
    const op = { table };
    const b = {
      update(v) { op.update = v; return b; },
      insert(v) { op.insert = v; return b; },
      select(c) { op.select = c; return b; },
      eq(c, v) { (op.eq ??= []).push([c, v]); return b; },
      or(s) { op.or = s; return b; },
      single() { op.single = true; return b; },
      then(res, rej) {
        calls.push(op);
        let out;
        if (op.update) out = { data: updateData, error: updateError };
        else if (op.insert) out = insertResult;
        else out = { data: winner, error: null };
        return Promise.resolve(out).then(res, rej);
      },
    };
    return b;
  };
  return { from: builder, calls };
}

// Verbatim from generate-summary before the lift (the claim block), with the
// two `return alreadyRunning(...)` / `return json(...)` exits turned into
// values and the logs collected.
async function oldClaim(db, { sourceId, userId, prior, claim, WINDOW }) {
  const logs = [];
  let activityId;
  if (prior) {
    const cutoff = new Date(Date.now() - WINDOW).toISOString();
    const { data: claimed, error } = await db
      .from("activities")
      .update(claim)
      .eq("id", prior.id)
      .or(`status.not.in.(processing,pending),updated_at.lt.${cutoff}`)
      .select("id");
    if (error) return { kind: "error", message: error.message, logs };
    if (!claimed || claimed.length === 0) {
      logs.push(`generate-summary refused: ${prior.id} claimed by another request`);
      return { kind: "running", id: prior.id, logs };
    }
    activityId = prior.id;
  } else {
    const { data: created, error } = await db
      .from("activities")
      .insert({ source_id: sourceId, user_id: userId, kind: "summary", ...claim })
      .select("id")
      .single();
    if (error?.code === "23505") {
      const { data: winner } = await db
        .from("activities")
        .select("id")
        .eq("source_id", sourceId)
        .eq("kind", "summary")
        .single();
      logs.push("generate-summary refused: first-run insert lost the race");
      return { kind: "running", id: winner?.id ?? "", logs };
    }
    if (error || !created) {
      return { kind: "error", message: error?.message ?? "Could not start generation", logs };
    }
    activityId = created.id;
  }
  return { kind: "ok", id: activityId, logs };
}

async function newClaim(db, { sourceId, userId, prior, claim, WINDOW }) {
  const claimed = await claimActivity({
    store: supabaseClaimStore(db, { sourceId, userId, kind: "summary" }),
    prior, values: claim, windowMs: WINDOW,
  });
  const logs = [];
  if (!claimed.ok) {
    if (claimed.reason === "error") return { kind: "error", message: claimed.message, logs };
    logs.push(claimed.via === "update"
      ? `generate-summary refused: ${claimed.activityId} claimed by another request`
      : "generate-summary refused: first-run insert lost the race");
    return { kind: "running", id: claimed.activityId, logs };
  }
  return { kind: "ok", id: claimed.activityId, logs };
}

const CLAIM = { status: "processing", phase: "summarising", resume_cursor: 0 };
const cases = {
  "existing row, claimed": { prior: { id: "A" }, db: {} },
  "existing row, another request won": { prior: { id: "A" }, db: { updateData: [] } },
  "existing row, update returns null data": { prior: { id: "A" }, db: { updateData: null } },
  "existing row, update errors": { prior: { id: "A" }, db: { updateError: { message: "db down" } } },
  "first run, inserted": { prior: null, db: { insertResult: { data: { id: "N" }, error: null } } },
  "first run, lost the insert race": { prior: null, db: { insertResult: { data: null, error: { code: "23505", message: "dup" } } } },
  "first run, lost the race and no winner row": { prior: null, db: { insertResult: { data: null, error: { code: "23505" } }, winner: null } },
  "first run, insert errors": { prior: null, db: { insertResult: { data: null, error: { code: "XX000", message: "bad" } } } },
  "first run, insert errors without a message": { prior: null, db: { insertResult: { data: null, error: { code: "XX000" } } } },
  "first run, no data and no error": { prior: null, db: { insertResult: { data: null, error: null } } },
};

for (const [name, c] of Object.entries(cases)) {
  await t(`claim: ${name} — same result, same logs, same statements`, async () => {
    const WINDOW = 4 * 60_000;
    const args = { sourceId: "S", userId: "U", prior: c.prior, claim: CLAIM, WINDOW };
    const dbOld = fakeDb(c.db), dbNew = fakeDb(c.db);
    const realNow = Date.now; Date.now = () => 1_800_000_000_000;
    let a, b;
    try { a = await oldClaim(dbOld, args); b = await newClaim(dbNew, args); }
    finally { Date.now = realNow; }
    assert.deepEqual(b, a);
    assert.deepEqual(dbNew.calls, dbOld.calls, "the statements sent to the database differ");
  });
}

await t("the running pre-check agrees with the old inline test at every boundary", () => {
  const W = 4 * 60_000, now = 1_800_000_000_000;
  const old = (row) =>
    (row.status === "processing" || row.status === "pending") &&
    !!row.updated_at &&
    now - new Date(row.updated_at).getTime() < W;
  for (const status of ["processing", "pending", "ready", "partial", "failed", "none"]) {
    for (const age of [0, 1000, W - 1, W, W + 1, 10 * W]) {
      for (const updated_at of [new Date(now - age).toISOString(), null]) {
        const row = { status, updated_at };
        assert.equal(isRunning(row, W, now), old(row), `${status} age ${age} ${updated_at}`);
      }
    }
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

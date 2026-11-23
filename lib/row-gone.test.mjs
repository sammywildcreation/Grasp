/**
 * A row that was there and is now gone is a failed read, not a quiet success (22 Nov 2026).
 *
 * The case: "a session that is simply gone makes RLS return an empty row, which the watcher still ignores, so that case stays silent".
 * It is the same silence the failed-read work closed (a screen showing a working message for work that is not running), by another door.
 * These pin the rule in the pure watcher; the screens' use of it is the same `onError` / `onRecover` pair pinned in
 * components/ConnectionLost.test.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyAuthCheck, createRowWatcher, RowGoneError } from "./row-watcher.ts";
import { openWatchChannel } from "./watch-channel.ts";

const terminal = (r) => r.status === "ready" || r.status === "failed";
const tick = () => new Promise((r) => setImmediate(r));
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

function rig({ initial = null, why = async () => "missing", ...overrides } = {}) {
  const state = { row: initial, throwNext: false, deliver: () => {}, subscribed: () => {}, deleted: () => {}, timers: new Set(), whyCalls: 0 };
  const log = { rows: [], errors: [], recovers: 0 };
  const watcher = createRowWatcher({
    pollMs: 4000,
    isTerminal: terminal,
    reportAfter: 2,
    onRow: (r) => log.rows.push(r.status),
    onError: (e) => log.errors.push(e),
    onRecover: () => (log.recovers += 1),
    fetchRow: async () => {
      if (state.throwNext) throw new Error("boom");
      return state.row;
    },
    whyGone: async () => {
      state.whyCalls += 1;
      return why();
    },
    subscribe: (deliver, subscribed, deleted) => {
      state.deliver = deliver;
      state.subscribed = subscribed;
      state.deleted = deleted ?? (() => {});
      return () => {};
    },
    every: (fn) => {
      const t = { fn };
      state.timers.add(t);
      return () => state.timers.delete(t);
    },
    ...overrides,
  });
  const poll = async () => {
    for (const t of [...state.timers]) t.fn();
    await tick();
    await tick();
  };
  return { watcher, state, log, poll };
}

// --- the rule -------------------------------------------------------------------------------------------------------

test("a row that was seen and then reads empty twice in a row is REPORTED, as a RowGoneError, with the reason", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" }, why: async () => "session" });
  watcher.open();
  await poll(); // seen
  state.row = null; // the session is gone: RLS returns no row, not an error
  await poll();
  assert.equal(log.errors.length, 0, "one empty read is not announced (a poll can be unlucky)");
  await poll();
  assert.equal(log.errors.length, 1);
  assert.ok(log.errors[0] instanceof RowGoneError);
  assert.equal(log.errors[0].kind, "session");
  await poll();
  assert.equal(log.errors.length, 1, "once per streak");
  assert.equal(state.whyCalls, 1, "the reason is worked out once, not on every poll");
});

test("a row that was NEVER seen is not gone: a screen waiting for a job that does not exist yet stays quiet for ever", async () => {
  const { watcher, log, poll } = rig({ initial: null });
  watcher.open();
  for (let i = 0; i < 6; i++) await poll();
  assert.deepEqual(log.errors, []);
});

test("the reason is whatever the check says: session, missing (session fine, row absent) or unknown; a check that throws is unknown", async () => {
  for (const [why, expected] of [
    [async () => "session", "session"],
    [async () => "missing", "missing"],
    [async () => "unknown", "unknown"],
    [async () => { throw new Error("offline"); }, "unknown"],
  ]) {
    const { watcher, state, log, poll } = rig({ initial: { status: "processing" }, why });
    watcher.open();
    await poll();
    state.row = null;
    await poll();
    await poll();
    assert.equal(log.errors[0]?.kind, expected, String(why));
  }
  // No `whyGone` at all: unknown, and still reported.
  const bare = rig({ initial: { status: "processing" }, whyGone: undefined });
  bare.watcher.open();
  await bare.poll();
  bare.state.row = null;
  await bare.poll();
  await bare.poll();
  assert.equal(bare.log.errors[0]?.kind, "unknown");
});

test("when the row comes back the message goes: it is told, once, that reads work again", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" } });
  watcher.open();
  await poll();
  state.row = null;
  await poll();
  await poll();
  assert.equal(log.errors.length, 1);
  assert.equal(log.recovers, 0);
  state.row = { status: "processing" };
  await poll();
  assert.equal(log.recovers, 1, "the row is readable again");
  assert.deepEqual(log.rows.slice(-1), ["processing"], "and it is delivered like any row");
  await poll();
  assert.equal(log.recovers, 1, "once");
});

test("an empty read between two good ones does not accumulate across them", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" } });
  watcher.open();
  await poll();
  state.row = null;
  await poll();
  state.row = { status: "processing" };
  await poll();
  state.row = null;
  await poll();
  assert.deepEqual(log.errors, [], "the good read in between reset the count");
});

test("an empty read that raced an event is not counted: the event is newer than the read", async () => {
  let hold = null;
  let current = { status: "processing" };
  const { watcher, state, log, poll } = rig({
    initial: current,
    fetchRow: async () => {
      if (hold) await hold;
      return current;
    },
  });
  watcher.open();
  await poll(); // seen
  // Second empty read of the streak is held open; an event lands while it is in the air; then it comes back empty.
  current = null;
  await poll(); // empty #1
  let release;
  hold = new Promise((r) => (release = r));
  for (const t of [...state.timers]) t.fn(); // empty #2 starts and waits
  state.deliver({ status: "processing" }); // an event proves the row is there
  release();
  await tick();
  await tick();
  assert.deepEqual(log.errors, [], "the stale empty read does not complete the streak");
});

test("a failed read and an empty read are one streak", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" } });
  watcher.open();
  await poll();
  state.throwNext = true;
  await poll();
  state.throwNext = false;
  state.row = null;
  await poll();
  assert.equal(log.errors.length, 1, "one thrown read and one empty read are two bad reads in a row");
  assert.ok(log.errors[0] instanceof RowGoneError, "the read that completes the streak decides what is reported");
  assert.equal(log.errors[0].kind, "missing");
});

test("a row that comes back while the reason is still being worked out cancels the report: nothing is announced about a row that is there", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" }, why: async () => { await gate; return "session"; } });
  watcher.open();
  await poll();
  state.row = null;
  await poll();
  await poll(); // the streak is complete; the reason is waiting on the gate
  state.row = { status: "processing" };
  await poll(); // the row is back before the reason arrives
  release();
  await tick();
  await tick();
  assert.deepEqual(log.errors, [], "no message for a row that is readable again");
});

test("after a gone report from reads, a row that arrives by an EVENT (not a poll) also takes the message down", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" } });
  watcher.open();
  await poll();
  state.row = null;
  await poll();
  await poll();
  assert.equal(log.errors.length, 1);
  state.deliver({ status: "processing" });
  assert.equal(log.recovers, 1, "an event proves the row is there as surely as a read does");
  state.deliver({ status: "processing" });
  assert.equal(log.recovers, 1, "once");
});

test("a watcher that closes while the reason is being worked out reports nothing", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" }, why: async () => { await gate; return "session"; } });
  watcher.open();
  await poll();
  state.row = null;
  await poll();
  await poll(); // classification is now waiting on the gate
  watcher.close();
  release();
  await tick();
  await tick();
  assert.deepEqual(log.errors, []);
});

// --- a DELETE event ---------------------------------------------------------------------------------------------------

test("a DELETE for the row that was seen is reported at once, as deleted, and polling stops", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" } });
  watcher.open();
  await poll();
  assert.equal(state.timers.size, 1);
  state.deleted();
  assert.equal(log.errors.length, 1);
  assert.equal(log.errors[0].kind, "deleted");
  assert.equal(state.timers.size, 0, "nothing more to read");
  state.deleted();
  assert.equal(log.errors.length, 1, "once");
});

test("a DELETE for a row that was never seen says nothing", async () => {
  const { watcher, state, log } = rig({ initial: null });
  watcher.open();
  state.deleted();
  assert.deepEqual(log.errors, []);
});

test("a row created again after a delete takes the message down and wakes polling", async () => {
  const { watcher, state, log, poll } = rig({ initial: { status: "processing" } });
  watcher.open();
  await poll();
  state.deleted();
  state.deliver({ status: "processing" });
  assert.equal(log.recovers, 1);
  assert.equal(state.timers.size, 1, "a row that is not finished is polled again");
});

// --- the classification of the auth check -----------------------------------------------------------------------------

test("classifyAuthCheck: no session is session; a session is missing; a failure to ask is unknown", () => {
  assert.equal(classifyAuthCheck({ user: { id: "u" }, error: null }), "missing");
  assert.equal(classifyAuthCheck({ user: null, error: null }), "session");
  assert.equal(classifyAuthCheck({ user: null, error: { name: "AuthSessionMissingError", message: "Auth session missing!" } }), "session");
  assert.equal(classifyAuthCheck({ user: null, error: { name: "AuthSessionMissingError", message: "x" } }), "session", "the error's name alone says it, whatever the message");
  assert.equal(classifyAuthCheck({ user: null, error: { status: 401, message: "x" } }), "session");
  assert.equal(classifyAuthCheck({ user: null, error: { status: 403, message: "x" } }), "session");
  assert.equal(classifyAuthCheck({ user: null, error: { message: "invalid JWT" } }), "session");
  assert.equal(classifyAuthCheck({ user: null, error: { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" } }), "unknown");
  assert.equal(classifyAuthCheck({ user: null, error: { status: 500, message: "boom" } }), "unknown");
});

// --- the channel -----------------------------------------------------------------------------------------------------

test("the channel never hands a DELETE to a screen as a row: it goes to `deleted`, with what Realtime knows of the old row", () => {
  let handler;
  const chain = {
    on(kind, _opts, fn) {
      if (kind === "postgres_changes") handler = fn;
      return chain;
    },
    subscribe() {
      return chain;
    },
  };
  const supabase = { channel: () => chain, removeChannel: () => {}, realtime: { isConnected: () => true } };
  const rows = [];
  const deletes = [];
  openWatchChannel(supabase, { table: "activities", filter: "source_id=eq.s1", value: "s1", instance: 1, deliver: (r) => rows.push(r), deleted: (o) => deletes.push(o), subscribed: () => {} });
  handler({ eventType: "UPDATE", new: { id: "a", status: "ready" }, old: {} });
  handler({ eventType: "INSERT", new: { id: "b" }, old: {} });
  handler({ eventType: "DELETE", new: {}, old: { id: "a", kind: "summary", source_id: "s1" } });
  assert.deepEqual(rows, [{ id: "a", status: "ready" }, { id: "b" }], "inserts and updates are delivered as before");
  assert.deepEqual(deletes, [{ id: "a", kind: "summary", source_id: "s1" }]);
  // A caller that asks for no deletes still never gets an empty object.
  const bare = [];
  openWatchChannel(supabase, { table: "activities", filter: "source_id=eq.s1", value: "s1", instance: 2, deliver: (r) => bare.push(r), subscribed: () => {} });
  handler({ eventType: "DELETE", new: {}, old: { id: "a" } });
  assert.deepEqual(bare, []);
});

// --- the wiring, pinned as source -------------------------------------------------------------------------------------

test("the hook asks the auth service why, and does not blame the network for a reason it knows", () => {
  const hook = read("./use-watched-row.ts");
  assert.match(hook, /whyGone: async \(\) => \{\s*const \{ data, error \} = await supabase\.auth\.getUser\(\);\s*return classifyAuthCheck\(\{ user: data\?\.user \?\? null, error \}\);/);
  // CHANGED ON PURPOSE 23 Nov 2026: a token PostgREST refused is not evidence about the network either (`isJwtRejected`).
  assert.match(hook, /if \(\(!\(error instanceof RowGoneError\) \|\| error\.kind === "unknown"\) && !isJwtRejected\(error\)\) connectionMonitor\(\)\.readsFailed\(connectionKey\);/);
});

test("a DELETE counts for a watch only if it is THIS watch's row: the column, then every extra match", () => {
  const hook = read("./use-watched-row.ts");
  assert.match(hook, /if \(String\(old\[column\]\) !== value\) return;/);
  assert.match(hook, /if \(String\(old\[key\]\) !== String\(val\)\) return;/);
  assert.match(hook, /onDeleted\?\.\(\);/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRowWatcher, createStartGate } from "./row-watcher.ts";

const terminal = (r) => r.status === "ready" || r.status === "failed";
const tick = () => new Promise((r) => setImmediate(r));

/** Fake channel, fetch and clock. Nothing here knows about React or Supabase. */
function rig({ initial = null, ...overrides } = {}) {
  const log = [];
  const state = {
    row: initial,
    fetches: 0,
    failNext: false,
    subscribed: () => {},
    deliver: () => {},
    timers: new Set(),
    unsubscribed: false,
    holdFetch: null,
  };
  const watcher = createRowWatcher({
    pollMs: 4000,
    isTerminal: terminal,
    onRow: (r) => log.push(r.status),
    fetchRow: async () => {
      state.fetches += 1;
      if (state.holdFetch) {
        const snapshot = state.row;
        await state.holdFetch;
        return snapshot;
      }
      if (state.failNext) throw new Error("boom");
      return state.row;
    },
    subscribe: (deliver, subscribed) => {
      state.deliver = deliver;
      state.subscribed = subscribed;
      return () => { state.unsubscribed = true; };
    },
    every: (fn) => {
      const t = { fn };
      state.timers.add(t);
      return () => state.timers.delete(t);
    },
    ...overrides,
  });
  const ticks = async () => {
    for (const t of [...state.timers]) t.fn();
    await tick();
  };
  return { watcher, state, log, ticks };
}

test("a panel opened on a finished row still hears the next run", async () => {
  // The bug. Mounted on 'ready', asked for a new summary, and the server wrote
  // processing then ready. The old latch ignored both.
  const { watcher, state, log } = rig({ initial: { status: "ready" } });
  watcher.open();
  await state.subscribed();
  assert.deepEqual(log, ["ready"]);

  state.deliver({ status: "processing" });
  state.deliver({ status: "ready" });
  assert.deepEqual(log, ["ready", "processing", "ready"]);
});

test("a terminal row pauses polling instead of leaving it running", async () => {
  const { watcher, state, ticks } = rig({ initial: { status: "ready" } });
  watcher.open();
  await state.subscribed();
  assert.equal(state.timers.size, 0, "poll should be paused on a terminal row");
  const before = state.fetches;
  await ticks();
  assert.equal(state.fetches, before);
});

test("a non-terminal row resumes polling", async () => {
  const { watcher, state } = rig({ initial: { status: "ready" } });
  watcher.open();
  await state.subscribed();
  assert.equal(state.timers.size, 0);
  state.deliver({ status: "processing" });
  assert.equal(state.timers.size, 1);
});

test("refresh() hears the new run with the channel dead and no event ever sent", async () => {
  const { watcher, state, log, ticks } = rig({ initial: { status: "ready" } });
  watcher.open();
  await state.subscribed();
  assert.deepEqual(log, ["ready"]);

  state.row = { status: "processing" };
  watcher.refresh();
  await tick();
  assert.deepEqual(log, ["ready", "processing"]);

  state.row = { status: "ready" };
  await ticks();
  assert.deepEqual(log, ["ready", "processing", "ready"]);
  assert.equal(state.timers.size, 0, "stops polling once it finishes again");
});

test("refresh() keeps polling alive when its own read fails", async () => {
  // A successful read of a running job resumes polling by itself, so the
  // explicit resume only matters here: the one read that was meant to catch the
  // new run failed, and the poll has to be there to try again.
  const { watcher, state, log, ticks } = rig({
    initial: { status: "ready" },
    onError: () => {},
  });
  watcher.open();
  await state.subscribed();
  assert.equal(state.timers.size, 0);

  state.failNext = true;
  watcher.refresh();
  await tick();
  assert.equal(state.timers.size, 1, "polling must be running after a failed refresh");

  state.failNext = false;
  state.row = { status: "processing" };
  await ticks();
  assert.deepEqual(log, ["ready", "processing"]);
});

test("polling alone carries a job to completion when no event ever arrives", async () => {
  const { watcher, state, log, ticks } = rig({ initial: { status: "processing" } });
  watcher.open(); // the channel never joins: subscribed() is never called
  await ticks();
  assert.deepEqual(log, ["processing"]);
  state.row = { status: "ready" };
  await ticks();
  assert.deepEqual(log, ["processing", "ready"]);
  assert.equal(state.timers.size, 0);
});

test("a fetch that began before an event is discarded as possibly stale", async () => {
  let release;
  const { watcher, state, log } = rig({ initial: { status: "ready" } });
  watcher.open();
  state.holdFetch = new Promise((r) => (release = r));
  watcher.refresh(); // reads 'ready' and is held
  await tick();
  state.deliver({ status: "processing" }); // a fresher event lands meanwhile
  release();
  await tick();
  assert.deepEqual(log, ["processing"], "the stale 'ready' must not land on top");
  assert.equal(state.timers.size, 1, "and must not pause polling");
});

test("a failing read is reported once per streak, never thrown, and recovers", async () => {
  const errors = [];
  const { watcher, state, log, ticks } = rig({
    initial: { status: "processing" },
    onError: (e) => errors.push(e.message),
  });
  watcher.open();
  state.failNext = true;
  await ticks();
  await ticks();
  await ticks();
  assert.deepEqual(errors, ["boom"], "once, not three times");
  assert.deepEqual(log, []);

  state.failNext = false;
  await ticks();
  assert.deepEqual(log, ["processing"]);

  state.failNext = true;
  await ticks();
  assert.deepEqual(errors, ["boom", "boom"], "a new streak reports again");
});

test("start runs after the channel is live and before the catch-up read", async () => {
  const order = [];
  const { watcher, state } = rig({
    initial: { status: "processing" },
    start: async () => { order.push("start"); },
    fetchRow: async () => { order.push("fetch"); return { status: "processing" }; },
  });
  watcher.open();
  await tick();
  assert.deepEqual(order, [], "nothing runs before SUBSCRIBED");
  await state.subscribed();
  assert.deepEqual(order, ["start", "fetch"]);
});

test("start is skipped when it has already been claimed", async () => {
  const order = [];
  const { watcher, state } = rig({
    start: () => { order.push("start"); },
    claimStart: () => false,
  });
  watcher.open();
  await state.subscribed();
  assert.deepEqual(order, []);
});

test("close() silences the watcher, stops the clock and closes the channel", async () => {
  const { watcher, state, log } = rig({ initial: { status: "processing" } });
  watcher.open();
  assert.equal(state.timers.size, 1);
  watcher.close();
  assert.equal(state.timers.size, 0);
  assert.equal(state.unsubscribed, true);
  state.deliver({ status: "ready" });
  assert.deepEqual(log, []);
  watcher.refresh();
  assert.equal(state.timers.size, 0, "refresh after close must not restart polling");
});

test("the start gate fires once per watched row, not once per component", () => {
  const gate = createStartGate();
  assert.equal(gate.claim("sources|id=eq.A"), true);
  assert.equal(gate.claim("sources|id=eq.A"), false, "same watch re-mounted");
  // The second upload after a failed one: a different source, same component.
  assert.equal(gate.claim("sources|id=eq.B"), true);
  assert.equal(gate.claim("sources|id=eq.B"), false);
});

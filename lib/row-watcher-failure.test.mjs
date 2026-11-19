/**
 * What a waiting screen is told when it can no longer read its row, and when its job could not be started (19 Nov 2026).
 *
 * The rule (Sam): a screen must never show a working message for work that is not running. These cover the watcher side of it; the
 * screens' use is pinned in components/ConnectionLost.test.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRowWatcher } from "./row-watcher.ts";
import { FAILED_READS_BEFORE_REPORT } from "./use-watched-row.ts";

const terminal = (r) => r.status === "ready" || r.status === "failed";
const tick = () => new Promise((r) => setImmediate(r));

function rig({ initial = null, ...overrides } = {}) {
  const state = { row: initial, failNext: false, subscribed: () => {}, timers: new Set() };
  const log = [];
  const watcher = createRowWatcher({
    pollMs: 4000,
    isTerminal: terminal,
    onRow: (r) => log.push(r.status),
    fetchRow: async () => {
      if (state.failNext) throw new Error("boom");
      return state.row;
    },
    subscribe: (_deliver, subscribed) => {
      state.subscribed = subscribed;
      return () => {};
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

test("the hook asks for two failed reads in a row before telling a screen", () => {
  assert.equal(FAILED_READS_BEFORE_REPORT, 2);
});

test("reportAfter: one failed read is not announced, the second in a row is", async () => {
  const errors = [];
  const { watcher, state, ticks } = rig({ initial: { status: "processing" }, reportAfter: 2, onError: (e) => errors.push(e.message) });
  watcher.open();
  state.failNext = true;
  await ticks();
  assert.deepEqual(errors, [], "one dropped poll is not an outage");
  await ticks();
  assert.deepEqual(errors, ["boom"]);
  await ticks();
  assert.deepEqual(errors, ["boom"], "once per streak");
});

test("reportAfter: a success between two failures resets the count", async () => {
  const errors = [];
  const { watcher, state, ticks } = rig({ initial: { status: "processing" }, reportAfter: 2, onError: (e) => errors.push(e.message) });
  watcher.open();
  state.failNext = true;
  await ticks();
  state.failNext = false;
  await ticks();
  state.failNext = true;
  await ticks();
  assert.deepEqual(errors, [], "fail, ok, fail is not two in a row");
});

test("the default still reports the first failure (every existing caller is unchanged)", async () => {
  const errors = [];
  const { watcher, state, ticks } = rig({ initial: { status: "processing" }, onError: (e) => errors.push(e.message) });
  watcher.open();
  state.failNext = true;
  await ticks();
  assert.deepEqual(errors, ["boom"]);
});

test("onRecover is called once when reads work again after a REPORTED streak", async () => {
  const events = [];
  const { watcher, state, ticks } = rig({
    initial: { status: "processing" },
    reportAfter: 2,
    onError: () => events.push("error"),
    onRecover: () => events.push("recover"),
  });
  watcher.open();
  state.failNext = true;
  await ticks();
  await ticks();
  state.failNext = false;
  await ticks();
  await ticks();
  assert.deepEqual(events, ["error", "recover"], "recover once, not on every later read");
});

test("onRecover is NOT called when nothing was reported (one blip, then fine)", async () => {
  const events = [];
  const { watcher, state, ticks } = rig({
    initial: { status: "processing" },
    reportAfter: 2,
    onError: () => events.push("error"),
    onRecover: () => events.push("recover"),
  });
  watcher.open();
  state.failNext = true;
  await ticks();
  state.failNext = false;
  await ticks();
  assert.deepEqual(events, []);
});

test("a new streak after a recovery is reported again", async () => {
  const events = [];
  const { watcher, state, ticks } = rig({
    initial: { status: "processing" },
    reportAfter: 2,
    onError: () => events.push("error"),
    onRecover: () => events.push("recover"),
  });
  watcher.open();
  for (const fail of [true, true, false, true, true]) {
    state.failNext = fail;
    await ticks();
  }
  assert.deepEqual(events, ["error", "recover", "error"]);
});

test("a closed watcher does not announce a recovery", async () => {
  const events = [];
  const { watcher, state, ticks } = rig({
    initial: { status: "processing" },
    reportAfter: 1,
    onError: () => events.push("error"),
    onRecover: () => events.push("recover"),
  });
  watcher.open();
  state.failNext = true;
  await ticks();
  watcher.close();
  state.failNext = false;
  for (const t of [...state.timers]) t.fn();
  await tick();
  assert.deepEqual(events, ["error"]);
});

test("a start that REJECTS is reported, not left unhandled, and the catch-up read still runs", async () => {
  const seen = [];
  const reads = [];
  const { watcher, state } = rig({
    initial: { status: "pending" },
    start: async () => {
      throw new Error("Failed to fetch");
    },
    onStartError: (e) => seen.push(e.message),
    fetchRow: async () => {
      reads.push("read");
      return { status: "pending" };
    },
  });
  watcher.open();
  await state.subscribed();
  assert.deepEqual(seen, ["Failed to fetch"]);
  assert.deepEqual(reads, ["read"], "the catch-up read still happens after a failed start");
});

test("a start that rejects with no handler does not throw out of the subscription callback", async () => {
  const { watcher, state } = rig({
    start: async () => {
      throw new Error("Failed to fetch");
    },
  });
  watcher.open();
  await assert.doesNotReject(async () => state.subscribed());
});

test("a start that succeeds reports nothing", async () => {
  const seen = [];
  const { watcher, state } = rig({ start: async () => {}, onStartError: (e) => seen.push(e) });
  watcher.open();
  await state.subscribed();
  assert.deepEqual(seen, []);
});

test("a start already claimed is not run, so it cannot report either", async () => {
  const seen = [];
  const { watcher, state } = rig({
    start: async () => {
      throw new Error("x");
    },
    claimStart: () => false,
    onStartError: (e) => seen.push(e),
  });
  watcher.open();
  await state.subscribed();
  assert.deepEqual(seen, []);
});

test("a read that was in flight when the watcher closed does not announce a recovery", async () => {
  const events = [];
  let release;
  let hold = false;
  const { watcher, state, ticks } = rig({
    initial: { status: "processing" },
    reportAfter: 1,
    onError: () => events.push("error"),
    onRecover: () => events.push("recover"),
    fetchRow: async () => {
      if (hold) {
        await new Promise((r) => { release = r; });
        return { status: "processing" };
      }
      throw new Error("boom");
    },
  });
  watcher.open();
  await ticks(); // fails: reported
  hold = true;
  for (const t of [...state.timers]) t.fn(); // a read starts and waits
  await tick();
  watcher.close(); // closed while it is still in flight
  release();
  await tick();
  await tick();
  assert.deepEqual(events, ["error"], "the late success is for a screen that is gone");
});

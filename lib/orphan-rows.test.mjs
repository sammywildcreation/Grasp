/** Rows whose file never arrived are deleted, and a delete that cannot be made is kept and retried (22 Nov 2026, Sam). */
import { strict as assert } from "node:assert";
import test from "node:test";
import { createOrphanQueue, ORPHAN_BACKOFF_MS, ORPHAN_MAX_TRIES } from "./orphan-rows.ts";

function rig(script) {
  const calls = [];
  const timers = [];
  let online = null;
  let subs = 0;
  const q = createOrphanQueue({
    remove: async (id) => {
      calls.push(id);
      const r = script.shift() ?? "done";
      if (r === "throw") throw new Error("offline");
      return r;
    },
    setTimer: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t; },
    clearTimer: (t) => { t.live = false; },
    onOnline: (fn) => { online = fn; subs++; return () => { online = null; subs--; }; },
  });
  const fire = async () => { const t = timers.filter((x) => x.live).pop(); assert.ok(t, "a timer is waiting"); t.live = false; t.fn(); await new Promise((r) => setImmediate(r)); };
  return { q, calls, timers, fire, goOnline: async () => { online?.(); await new Promise((r) => setImmediate(r)); }, subs: () => subs, live: () => timers.filter((t) => t.live) };
}

test("a delete that works is made once, now, and nothing is left waiting", async () => {
  const r = rig(["done"]);
  await r.q.add("a");
  assert.deepEqual(r.calls, ["a"]);
  assert.deepEqual(r.q.pending(), []);
  assert.equal(r.live().length, 0);
  assert.equal(r.subs(), 0, "the online listener is let go when the queue is empty");
});

test("a delete that cannot be made is kept and tried again on the backoff, 5 then 10 then 20 then 30 seconds", async () => {
  const r = rig(["retry", "retry", "retry", "retry", "retry", "done"]);
  await r.q.add("a");
  assert.deepEqual(r.q.pending(), ["a"]);
  const waits = [];
  for (let i = 0; i < 5; i++) { waits.push(r.live()[0].ms); await r.fire(); }
  assert.deepEqual(waits, [5000, 10000, 20000, 30000, 30000]);
  assert.deepEqual(r.q.pending(), []);
  assert.equal(r.calls.length, 6);
  assert.deepEqual([...ORPHAN_BACKOFF_MS], [5000, 10000, 20000, 30000]);
});

test("a delete that THROWS (the connection) is the same as one that cannot be made", async () => {
  const r = rig(["throw", "done"]);
  await r.q.add("a");
  assert.deepEqual(r.q.pending(), ["a"]);
  await r.fire();
  assert.deepEqual(r.q.pending(), []);
});

test("when the browser says the network is back, it is tried at once without waiting for the timer", async () => {
  const r = rig(["retry", "done"]);
  await r.q.add("a");
  assert.equal(r.live().length, 1);
  await r.goOnline();
  assert.deepEqual(r.q.pending(), []);
  assert.equal(r.live().length, 0, "the waiting timer is cancelled once it is done");
});

test("the cap is eight tries in a row (pinned as a number: a test that read the constant would move with it)", () => {
  assert.equal(ORPHAN_MAX_TRIES, 8);
});

test("it gives up asking by itself after the cap, and the next 'online' starts it again", async () => {
  const script = Array(8).fill("retry");
  const r = rig(script);
  await r.q.add("a");
  while (r.live().length) await r.fire();
  assert.equal(r.calls.length, 8);
  assert.deepEqual(r.q.pending(), ["a"], "still wanted, no longer asked on a timer");
  await r.goOnline();
  assert.deepEqual(r.q.pending(), [], "the online event asked again and it worked");
});

test("a row a retry wants after all is not deleted", async () => {
  const r = rig(["retry", "done"]);
  await r.q.add("a");
  r.q.cancel("a");
  assert.deepEqual(r.q.pending(), []);
  assert.equal(r.subs(), 0);
  await r.goOnline();
  assert.equal(r.calls.length, 1, "nothing more was asked");
});

test("several rows are each deleted, and adding the same row twice does not queue it twice", async () => {
  const r = rig([]);
  await r.q.add("a");
  await r.q.add("b");
  assert.deepEqual(r.calls, ["a", "b"]);
  const r2 = rig(["retry", "retry"]);
  await r2.q.add("x");
  await r2.q.add("x");
  assert.deepEqual(r2.q.pending(), ["x"]);
});

test("when 'online' asks again and it still fails, the wait starts over from the short step, not from where the old timer was", async () => {
  const r = rig(["retry", "retry", "retry"]);
  await r.q.add("a");            // fails: 1 try, waiting 5s
  await r.fire();                // fails: 2 tries, waiting 10s
  assert.equal(r.live()[0].ms, 10000);
  await r.goOnline();            // fails again, and a failure after 'online' is the first of a new run
  assert.equal(r.live().length, 1, "one timer, not two");
  assert.equal(r.live()[0].ms, 5000, "the old 10s timer was cancelled and a new one made");
});

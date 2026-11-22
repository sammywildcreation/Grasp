/**
 * What the offline banner believes, and what it refuses to believe (21 Nov 2026).
 *
 * The trap: `navigator.onLine` is only trustworthy when it says FALSE. `true` is reported by a device on a network with no route to the
 * internet, which on mobile data is common. So `true` and the `online` event never prove "connected"; only a check does. Failed reads are
 * evidence that triggers the check, not a verdict (a failed read also happens when the session expired or Supabase is down).
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { BACKOFF_MS, BANNER_OFFSET_VAR, createConnectionMonitor, probeOrigin } from "./connection-state.ts";

const tick = () => new Promise((r) => setImmediate(r));

/** A monitor with a fake browser, a controllable probe and a fake clock. */
function rig({ online = true } = {}) {
  const env = { online, probes: [], timers: [], calls: 0 };
  const monitor = createConnectionMonitor({
    browserOnline: () => env.online,
    probe: () =>
      new Promise((resolve) => {
        env.calls += 1;
        env.probes.push(resolve);
      }),
    setTimer: (fn, ms) => {
      const t = { fn, ms, live: true };
      env.timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      t.live = false;
    },
  });
  const events = [];
  monitor.subscribe(() => events.push(monitor.getState().offline));
  return {
    monitor,
    env,
    events,
    /** Answer the oldest unanswered probe. */
    async answer(reachable) {
      env.probes.shift()(reachable);
      await tick();
    },
    /** Run the next live timer, as the clock would. */
    async fireTimer() {
      const t = env.timers.find((x) => x.live);
      assert.ok(t, "a timer is waiting");
      t.live = false;
      t.fn();
      await tick();
      return t.ms;
    },
    liveTimers: () => env.timers.filter((t) => t.live).length,
  };
}

// --- what it starts as -------------------------------------------------------------------------------------------

test("a browser that says online is NOT proof of a connection, and it is not checked either: no probe, no timer, no banner", () => {
  const r = rig({ online: true });
  assert.equal(r.monitor.getState().offline, false);
  assert.equal(r.env.calls, 0, "nothing is polled while the app is fine");
  assert.equal(r.liveTimers(), 0);
});

test("a browser that says offline is believed at once, and watched", () => {
  const r = rig({ online: false });
  assert.equal(r.monitor.getState().offline, true);
  assert.equal(r.liveTimers(), 1, "the check that will end it is scheduled");
});

// --- the browser's events ----------------------------------------------------------------------------------------

test("the offline event shows the banner at once, with no probe: false is certain", () => {
  const r = rig();
  r.monitor.browserOffline();
  assert.equal(r.monitor.getState().offline, true);
  assert.equal(r.env.calls, 0);
  assert.deepEqual(r.events, [true]);
});

test("THE LIE: the online event does not clear the banner. It starts a check, and the banner stays until the check passes", async () => {
  const r = rig();
  r.monitor.browserOffline();
  r.monitor.browserOnline();
  assert.equal(r.monitor.getState().offline, true, "still offline the instant the interface comes back");
  assert.equal(r.env.calls, 1, "a check was started");
  await r.answer(false); // an interface with no route to the internet
  assert.equal(r.monitor.getState().offline, true, "no route, so it stays");
});

test("the online event with a route clears it, once the check says so", async () => {
  const r = rig();
  r.monitor.browserOffline();
  r.monitor.browserOnline();
  await r.answer(true);
  assert.equal(r.monitor.getState().offline, false);
  assert.deepEqual(r.events, [true, false]);
  assert.equal(r.liveTimers(), 0, "the loop stops once it is back");
});

test("an online event while nothing was wrong does nothing", () => {
  const r = rig();
  r.monitor.browserOnline();
  assert.equal(r.env.calls, 0);
  assert.deepEqual(r.events, []);
});

// --- the backoff -------------------------------------------------------------------------------------------------

test("while offline it keeps checking on a backoff of 5, 10, 20 then 30 seconds, and stops the moment one passes", async () => {
  assert.deepEqual(BACKOFF_MS, [5000, 10000, 20000, 30000]);
  const r = rig({ online: false });
  const waits = [];
  for (let i = 0; i < 6; i++) {
    waits.push(await r.fireTimer());
    await r.answer(false);
  }
  assert.deepEqual(waits, [5000, 10000, 20000, 30000, 30000, 30000]);
  assert.equal(r.monitor.getState().offline, true);
  await r.fireTimer();
  await r.answer(true);
  assert.equal(r.monitor.getState().offline, false);
  assert.equal(r.liveTimers(), 0);
});

test("only one check is ever in the air", async () => {
  const r = rig();
  r.monitor.readsFailed("a");
  r.monitor.readsFailed("b");
  r.monitor.readsFailed("c");
  assert.equal(r.env.calls, 1);
  await r.answer(true);
});

// --- failed reads: evidence, not a verdict -----------------------------------------------------------------------

test("failed reads ask for a check; if the origin answers, this is NOT the network (a dead session, a Supabase outage) and no banner shows", async () => {
  const r = rig();
  r.monitor.readsFailed("watch:1");
  assert.equal(r.monitor.getState().offline, false, "evidence alone shows nothing");
  assert.equal(r.env.calls, 1);
  await r.answer(true);
  assert.equal(r.monitor.getState().offline, false);
  assert.equal(r.liveTimers(), 0, "and it does not keep polling over a problem that is not the network");
});

test("failed reads plus an origin that does not answer IS offline, even though the browser says online", async () => {
  const r = rig({ online: true });
  r.monitor.readsFailed("watch:1");
  await r.answer(false);
  assert.equal(r.monitor.getState().offline, true);
  assert.equal(r.liveTimers(), 1, "and it checks again");
});

test("a probe that throws counts as no route, never as a crash", async () => {
  const monitor = createConnectionMonitor({
    browserOnline: () => true,
    probe: () => Promise.reject(new Error("boom")),
    setTimer: () => ({}),
    clearTimer: () => {},
  });
  monitor.readsFailed("x");
  await tick();
  assert.equal(monitor.getState().offline, true);
});

test("a read that works after a reported failure proves a route and clears the banner at once, without waiting for a check", async () => {
  const r = rig();
  r.monitor.readsFailed("watch:1");
  await r.answer(false);
  assert.equal(r.monitor.getState().offline, true);
  r.monitor.readsRecovered("watch:1");
  assert.equal(r.monitor.getState().offline, false);
  assert.equal(r.liveTimers(), 0);
  assert.deepEqual(r.monitor.failingReads(), []);
});

test("a watcher that goes away withdraws its evidence but does NOT clear the banner: leaving proves nothing about the network", async () => {
  const r = rig();
  r.monitor.readsFailed("watch:1");
  await r.answer(false);
  r.monitor.readsGone("watch:1");
  assert.equal(r.monitor.getState().offline, true);
  assert.deepEqual(r.monitor.failingReads(), []);
  assert.equal(r.liveTimers(), 1, "the loop that will end it carries on without the watcher");
});

test("an older answer is not believed: a check started before the browser said offline is about the past", async () => {
  const r = rig();
  r.monitor.readsFailed("watch:1"); // a check is in the air
  r.monitor.browserOffline(); // then the browser says offline, definitely
  await r.answer(true); // the early check comes back "reachable"
  assert.equal(r.monitor.getState().offline, true, "the stale answer does not undo a definite offline");
  assert.equal(r.liveTimers(), 1, "and the banner is still being watched");
});

test("a stale answer cannot clear a banner that a newer recovery already cleared, or set one a recovery cleared", async () => {
  const r = rig();
  r.monitor.readsFailed("a");
  r.monitor.readsRecovered("a"); // a read worked while the check was in the air
  await r.answer(false); // the check, started earlier, says no route
  assert.equal(r.monitor.getState().offline, false, "a read that just worked outranks a check that started before it");
});

// --- found by the mutants (21 Nov 2026): three things the first tests did not hold ---------------------------------------------------

test("an online event while a check is already in the air makes that check's answer stale, and the watching goes on without it (the loop must not die)", async () => {
  const r = rig({ online: false });
  await r.fireTimer(); // the scheduled check is now in the air; its timer is spent
  assert.equal(r.liveTimers(), 0);
  r.monitor.browserOnline(); // an event arrives: no second check can start (one in the air), and the old one is now about the past
  assert.equal(r.env.calls, 1);
  await r.answer(true); // the old check comes back "reachable": NOT believed
  assert.equal(r.monitor.getState().offline, true, "an answer from before the event is not evidence about now");
  assert.equal(r.liveTimers(), 1, "and a new check is scheduled, or the banner would be stuck for good");
});

test("the backoff starts again from the first step after the banner clears and the app goes offline a second time", async () => {
  const r = rig({ online: false });
  assert.equal(await r.fireTimer(), 5000);
  await r.answer(false);
  assert.equal(await r.fireTimer(), 10000);
  await r.answer(false);
  r.monitor.browserOnline();
  await r.answer(true); // back
  assert.equal(r.monitor.getState().offline, false);
  r.monitor.browserOffline();
  assert.equal(await r.fireTimer(), 5000, "a new outage is checked first after 5 seconds, not after the last outage's 20");
});

test("the probe's own default patience is five seconds, and the browser is believed offline only when it says so", async () => {
  const seen = [];
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...a) => {
    seen.push(ms);
    return real(fn, ms, ...a);
  };
  try {
    await probeOrigin(async () => ({ status: 200 }));
  } finally {
    globalThis.setTimeout = real;
  }
  assert.deepEqual(seen, [5000]);
  const code = read("./connection-state.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.match(code, /browserOnline: \(\) => typeof navigator === "undefined" \|\| navigator\.onLine !== false,/, "only a literal false counts: an unknown is online");
});

// --- subscribers -------------------------------------------------------------------------------------------------

test("subscribers hear a change once, and not a repeat; the snapshot is stable between changes", async () => {
  const r = rig();
  const before = r.monitor.getState();
  assert.equal(r.monitor.getState(), before);
  r.monitor.browserOffline();
  r.monitor.browserOffline();
  assert.deepEqual(r.events, [true], "once");
  const offline = r.monitor.getState();
  assert.equal(r.monitor.getState(), offline, "the same object until it changes");
  assert.notEqual(offline, before);
});

test("unsubscribing stops the notifications", () => {
  const r = rig();
  const seen = [];
  const off = r.monitor.subscribe(() => seen.push(1));
  r.monitor.browserOffline();
  off();
  r.monitor.readsRecovered("x");
  assert.deepEqual(seen, [1]);
});

// --- the probe ---------------------------------------------------------------------------------------------------

test("probeOrigin: a HEAD to this origin's favicon, never cached; ANY status is reachable, because a response proves a route", async () => {
  const seen = [];
  const fake = async (url, init) => {
    seen.push({ url, init });
    return { status: 500 };
  };
  assert.equal(await probeOrigin(fake, 5000, () => 123), true);
  assert.equal(seen[0].url, "/favicon.ico?probe=123");
  assert.equal(seen[0].init.method, "HEAD");
  assert.equal(seen[0].init.cache, "no-store");
});

test("probeOrigin: a network error is no route", async () => {
  assert.equal(await probeOrigin(async () => Promise.reject(new TypeError("Failed to fetch"))), false);
});

test("probeOrigin: a check that hangs is abandoned after the timeout and counts as no route", async () => {
  const fake = (url, init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  const started = Date.now();
  assert.equal(await probeOrigin(fake, 30), false);
  assert.ok(Date.now() - started < 1000);
});

test("probeOrigin: its own timer does not outlive it", async () => {
  // A leaked timer would keep a process (or a tab's work) alive; a resolved probe leaves nothing pending.
  const real = globalThis.clearTimeout;
  let cleared = 0;
  globalThis.clearTimeout = (t) => {
    cleared += 1;
    return real(t);
  };
  try {
    await probeOrigin(async () => ({ status: 200 }), 60_000);
  } finally {
    globalThis.clearTimeout = real;
  }
  assert.equal(cleared, 1);
});

// --- the wiring, pinned as source --------------------------------------------------------------------------------

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("every watcher reports to the monitor: a failure, a recovery, and going away", () => {
  const hook = read("./use-watched-row.ts");
  assert.match(hook, /connectionMonitor\(\)\.readsFailed\(connectionKey\)/);
  assert.match(hook, /connectionMonitor\(\)\.readsRecovered\(connectionKey\)/);
  assert.match(hook, /connectionMonitor\(\)\.readsGone\(connectionKey\)/);
  assert.match(hook, /const connectionKey = `watch:\$\{instance\}`/);
});

test("the monitor is wired to the window's own events and nothing else decides connectivity", () => {
  const src = read("./connection-state.ts");
  assert.match(src, /addEventListener\("offline", \(\) => monitor\.browserOffline\(\)\)/);
  assert.match(src, /addEventListener\("online", \(\) => monitor\.browserOnline\(\)\)/);
  // `navigator.onLine` is read in code for ONE thing: the starting state, and only its `false` is ever believed.
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.equal([...code.matchAll(/navigator\.onLine/g)].length, 1);
});

test("the offset variable the banner publishes is the one the source page's sheet reads", () => {
  assert.equal(BANNER_OFFSET_VAR, "--app-banner-h");
  const body = read("../components/SourceBody.tsx");
  assert.match(body, /top: `calc\(\$\{Math\.max\(chromeHeight, 96\)\}px \+ var\(\$\{BANNER_OFFSET_VAR\}, 0px\)\)`/);
  assert.match(read("../components/ConnectionBanner.tsx"), /root\.style\.setProperty\(BANNER_OFFSET_VAR/);
  assert.match(read("../components/ConnectionBanner.tsx"), /root\.style\.removeProperty\(BANNER_OFFSET_VAR\)/);
});

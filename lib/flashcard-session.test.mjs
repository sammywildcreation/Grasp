import { test } from "node:test";
import assert from "node:assert/strict";
import {
  start, reveal, rate, tick, owed, phase, waitingInfo, finish, isReturning, outcome, sessionCounts, reQueues,
} from "./flashcard-session.ts";

const T0 = 1_800_000_000_000;
const ids = (n) => Array.from({ length: n }, (_, i) => `c${i + 1}`);
const GOT = { kind: "got_it" };
const BACK = (delay) => ({ kind: "bring_back", delay });
const act = (s, r, now = T0) => rate(reveal(s), r, now);

test("the counter starts at the number of cards, including the one on screen", () => {
  const s = start(ids(10), T0);
  assert.equal(owed(s), 10);
  assert.equal(s.current, "c1");
  assert.equal(phase(s), "card");
});

test("Got it drops the counter", () => {
  assert.equal(owed(act(start(ids(10), T0), GOT)), 9);
});

test("1 and 10 minutes re-enter the queue and the counter HOLDS", () => {
  for (const d of [1, 10]) {
    const s = act(start(ids(10), T0), BACK(d));
    assert.equal(owed(s), 10, `${d} min`);
    assert.equal(s.current, "c2", "the next card is shown");
    assert.equal(s.waiting.length, 1);
  }
});

test("1 day and 2 days settle the card for today and the counter DROPS", () => {
  for (const d of [1440, 2880]) {
    const s = act(start(ids(10), T0), BACK(d));
    assert.equal(owed(s), 9, `${d} min`);
    assert.equal(s.waiting.length, 0, "it does not come back this session");
  }
});

test("only the minute-scale delays re-queue", () => {
  assert.deepEqual([1, 10, 1440, 2880].map(reQueues), [true, true, false, false]);
});

test("the counter never goes up, over any sequence", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let run = 0; run < 300; run++) {
    let now = T0;
    let s = start(ids(1 + Math.floor(rnd() * 12)), now);
    let before = owed(s);
    for (let step = 0; step < 80 && phase(s) !== "done"; step++) {
      now += Math.floor(rnd() * 90_000);
      if (phase(s) === "waiting") {
        s = tick(s, now);
      } else {
        const pick = rnd();
        const rating = pick < 0.4 ? GOT : BACK([1, 10, 1440, 2880][Math.floor(rnd() * 4)]);
        s = rate(reveal(s), rating, now);
      }
      assert.ok(owed(s) <= before, `the counter rose from ${before} to ${owed(s)}`);
      before = owed(s);
    }
  }
});

test("the last card brought back for a minute: counter holds at 1, session cannot end, it waits", () => {
  let s = start(["only"], T0);
  s = act(s, BACK(1));
  assert.equal(owed(s), 1);
  assert.equal(phase(s), "waiting");
  assert.equal(s.ended, false);
  assert.deepEqual(waitingInfo(s, T0), { count: 1, secondsUntilNext: 60 });
  assert.deepEqual(waitingInfo(s, T0 + 15_000), { count: 1, secondsUntilNext: 45 });
  assert.equal(waitingInfo(s, T0 + 500).secondsUntilNext, 60, "a part-second still counts as a second to wait");
  s = tick(s, T0 + 59_000);
  assert.equal(phase(s), "waiting", "one second early it is still waiting");
  s = tick(s, T0 + 60_000);
  assert.equal(phase(s), "card");
  assert.equal(s.current, "only");
  assert.equal(isReturning(s), true);
  assert.equal(owed(s), 1);
});

test("the wait is until the FIRST card is ready, and counts all waiting", () => {
  let s = start(["a", "b"], T0);
  s = act(s, BACK(10), T0);
  s = act(s, BACK(1), T0 + 5_000);
  assert.equal(phase(s), "waiting");
  assert.deepEqual(waitingInfo(s, T0 + 5_000), { count: 2, secondsUntilNext: 60 });
  s = tick(s, T0 + 65_000);
  assert.equal(s.current, "b", "b was due first");
});

test("a card whose minute is up comes before the rest of the queue", () => {
  let s = start(["a", "b", "c", "d"], T0);
  s = act(s, BACK(1), T0);
  s = act(s, GOT, T0 + 10_000);
  assert.equal(s.current, "c", "a's minute is not up yet");
  s = act(s, GOT, T0 + 61_000);
  assert.equal(s.current, "a", "a is ready, and d is still waiting its turn in the queue");
  assert.deepEqual(s.pending, ["d"]);
});

test("finishing while waiting ends the session and loses nothing already rated", () => {
  let s = start(["only"], T0);
  s = act(s, BACK(1));
  s = finish(s);
  assert.equal(phase(s), "done");
  assert.deepEqual(outcome(s, "only"), { kind: "due_soon", readyAt: T0 + 60_000 }, "the real wait: rated at T0 for a minute");
});

test("rating needs the answer shown, and a card on screen", () => {
  assert.throws(() => rate(start(ids(2), T0), GOT, T0));
  assert.throws(() => reveal(finish(start(ids(2), T0))));
});

test("an empty deck is done at once", () => {
  assert.equal(phase(start([], T0)), "done");
});

test("when the last card is settled the session is done", () => {
  const s = act(start(["x"], T0), GOT);
  assert.equal(phase(s), "done");
  assert.equal(s.ended, true);
  assert.equal(owed(s), 0);
});

test("outcomes: Cleared after Got it, or after minutes then Got it; a day-scale shows its date", () => {
  let s = start(["a", "b", "c", "d"], T0);
  s = act(s, GOT);
  s = act(s, BACK(1440));
  s = act(s, BACK(2880));
  s = act(s, BACK(1), T0 + 1000);
  s = tick(s, T0 + 61_000);
  s = act(s, GOT, T0 + 61_000);
  assert.deepEqual(outcome(s, "a"), { kind: "cleared" });
  assert.deepEqual(outcome(s, "b"), { kind: "later", days: 1 });
  assert.deepEqual(outcome(s, "c"), { kind: "later", days: 2 });
  assert.deepEqual(outcome(s, "d"), { kind: "cleared" }, "brought back in minutes, then got it");
  assert.deepEqual(outcome(s, "zzz"), { kind: "not_seen" });
});

test("a card left held by Finish for now still came back, and is reviewed once", () => {
  let s = start(["a", "b"], T0);
  s = act(s, GOT, T0);
  s = act(s, BACK(10), T0 + 1000);   // b is held for ten minutes
  s = finish(s);                     // and the reader leaves
  assert.deepEqual(sessionCounts(s), { reviewed: 2, cameBack: 1 });
  assert.deepEqual(outcome(s, "b"), { kind: "due_soon", readyAt: T0 + 1000 + 10 * 60_000 }, "it keeps its minute-scale due time, not tomorrow");
});

test("a card brought back twice, and shown again, is one card in each number", () => {
  let s = start(["a"], T0);
  s = act(s, BACK(1), T0);
  s = tick(s, T0 + 61_000);
  s = act(s, BACK(10), T0 + 61_000);
  s = tick(s, T0 + 61_000 + 600_000);
  s = act(s, GOT, T0 + 661_000);
  assert.deepEqual(sessionCounts(s), { reviewed: 1, cameBack: 1 });
});

test("a day-scale bring-back did not come back this session", () => {
  let s = start(["a", "b"], T0);
  s = act(s, BACK(1440), T0);
  s = act(s, BACK(2880), T0);
  assert.deepEqual(sessionCounts(s), { reviewed: 2, cameBack: 0 });
});

test("session counts: reviewed and came back", () => {
  let s = start(["a", "b", "c"], T0);
  s = act(s, BACK(1), T0);
  s = act(s, GOT, T0 + 1000);
  s = act(s, GOT, T0 + 2000);
  s = tick(s, T0 + 61_000);
  s = act(s, GOT, T0 + 61_000);
  assert.deepEqual(sessionCounts(s), { reviewed: 3, cameBack: 1 });
});

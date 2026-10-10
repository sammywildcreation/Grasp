import { test } from "node:test";
import assert from "node:assert/strict";
import { createReaderClock } from "./reader-clock.ts";
import { cardStateLabel } from "./flashcard-review.ts";

function fakeTarget(extra = {}) {
  const ls = {};
  return Object.assign({
    addEventListener: (t, f) => ((ls[t] ??= new Set()).add(f)),
    removeEventListener: (t, f) => ls[t]?.delete(f),
    fire: (t) => ls[t]?.forEach((f) => f()),
    count: (t) => ls[t]?.size ?? 0,
  }, extra);
}

const HOUR = 3_600_000;

test("a deck left open overnight: returning to the tab moves the badges by one day", () => {
  let t = Date.parse("2026-10-08T22:30:00Z");
  const doc = fakeTarget({ visibilityState: "visible" });
  const win = fakeTarget();
  const clock = createReaderClock({ tz: "UTC", now: () => t, doc, win });
  clock.subscribe(() => {});
  // a card the reader sent to 2 days, due Saturday 10 Oct 22:30
  const card = { dueAt: "2026-10-10T22:30:00Z", lastRating: "bring_back" };
  const label = () => cardStateLabel(card, clock.getSnapshot().now, clock.getSnapshot().tz);
  assert.equal(label(), "Due Saturday");
  assert.equal(clock.getSnapshot().today, "2026-10-08");

  t += 25 * HOUR; // the laptop stayed open past midnight, and then some
  assert.equal(label(), "Due Saturday", "nothing moves on its own: there is no timer");
  doc.fire("visibilitychange");
  assert.equal(clock.getSnapshot().today, "2026-10-09");
  assert.equal(label(), "Due tomorrow", "one day closer");
});

test("window focus recomputes too, and a hidden tab does not", () => {
  let t = Date.parse("2026-10-08T10:00:00Z");
  const doc = fakeTarget({ visibilityState: "hidden" });
  const win = fakeTarget();
  const clock = createReaderClock({ tz: "UTC", now: () => t, doc, win });
  clock.subscribe(() => {});
  t += 30 * HOUR;
  doc.fire("visibilitychange");
  assert.equal(clock.getSnapshot().today, "2026-10-08", "hidden: leaving, not returning");
  win.fire("focus");
  assert.equal(clock.getSnapshot().today, "2026-10-09");
});

test("the snapshot is stable between events and listeners are removed on unsubscribe", () => {
  const doc = fakeTarget({ visibilityState: "visible" });
  const win = fakeTarget();
  const clock = createReaderClock({ tz: "UTC", now: () => 0, doc, win });
  const a = clock.getSnapshot();
  assert.equal(clock.getSnapshot(), a);
  const off = clock.subscribe(() => {});
  assert.equal(doc.count("visibilitychange"), 1);
  off();
  assert.equal(doc.count("visibilitychange"), 0);
  assert.equal(win.count("focus"), 0);
});

test("it uses the reader's zone: the same instant is a different date in Lagos and Los Angeles", () => {
  const t = Date.parse("2026-10-08T23:30:00Z");
  assert.equal(createReaderClock({ tz: "Africa/Lagos", now: () => t }).getSnapshot().today, "2026-10-09");
  assert.equal(createReaderClock({ tz: "America/Los_Angeles", now: () => t }).getSnapshot().today, "2026-10-08");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRowGate, parseVersion } from "./row-version.ts";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// The rows below are the real ones from the live trace of 4 Oct 2026 (source
// 8a5c188f, New summary clicked on a ready summary), in the ORDER they reached
// the panel, with their database `updated_at`.
const TRACE = [
  ["fetch  claim row",        "2026-10-04T21:14:34.481643+00:00", "apply"],
  ["event 1 (late, older)",   "2026-10-04T21:14:34.309855+00:00", "stale"],
  ["event 2 (same version)",  "2026-10-04T21:14:34.481643+00:00", "duplicate"],
  ["event 3 (8 of 20 done)",  "2026-10-04T21:14:42.8192+00:00",   "apply"],
  ["poll   same row",         "2026-10-04T21:14:42.8192+00:00",   "duplicate"],
  ["poll   same row",         "2026-10-04T21:14:42.8192+00:00",   "duplicate"],
  ["event 4 (16 of 20)",      "2026-10-04T21:14:51.617486+00:00", "apply"],
  ["poll   same row",         "2026-10-04T21:14:51.617486+00:00", "duplicate"],
  ["event 5 (20 of 20)",      "2026-10-04T21:14:56.364873+00:00", "apply"],
  ["event 6 (covering)",      "2026-10-04T21:14:56.583914+00:00", "apply"],
  ["poll   same row",         "2026-10-04T21:14:56.583914+00:00", "duplicate"],
  ["event 7 (finishing)",     "2026-10-04T21:14:59.646917+00:00", "apply"],
  ["event 8 (ready)",         "2026-10-04T21:15:01.846988+00:00", "apply"],
];

test("the live trace: thirteen deliveries, and only the ones that moved the row are acted on", () => {
  const gate = createRowGate("2026-10-03T19:22:08.256114+00:00"); // the ready row the page was rendered from
  const got = TRACE.map(([, at]) => gate.accept(at));
  assert.deepEqual(got, TRACE.map(([, , want]) => want));
  const loads = got.filter((v) => v === "apply").length;
  assert.equal(loads, 7);
  assert.equal(TRACE.length - loads, 6, "six round trips for sections were saved in one run");
});

test("the four back-to-back fetches in the trace's storm become the two that carried new information", () => {
  const gate = createRowGate("2026-10-03T19:22:08.256114+00:00");
  // fetch, three events, then a poll — five deliveries for two versions
  const verdicts = [
    "2026-10-04T21:14:34.481643+00:00", "2026-10-04T21:14:34.309855+00:00",
    "2026-10-04T21:14:34.481643+00:00", "2026-10-04T21:14:42.8192+00:00",
    "2026-10-04T21:14:42.8192+00:00",
  ].map((t) => gate.accept(t));
  assert.equal(verdicts.filter((v) => v === "apply").length, 2);
});

test("a late older event can never put the screen back", () => {
  const gate = createRowGate();
  assert.equal(gate.accept("2026-10-04T21:14:51.617486+00:00"), "apply");
  assert.equal(gate.accept("2026-10-04T21:14:42.8192+00:00"), "stale");
  assert.equal(gate.accept("2026-10-04T21:14:51.617486+00:00"), "duplicate");
  assert.equal(gate.accept("2026-10-04T21:14:56.364873+00:00"), "apply");
});

test("seeded from the server-rendered row, the catch-up fetch of that same row costs nothing", () => {
  const gate = createRowGate("2026-10-03T20:32:00.224254+00:00");
  assert.equal(gate.accept("2026-10-03T20:32:00.224254+00:00"), "duplicate");
  assert.equal(gate.accept("2026-10-04T09:00:00+00:00"), "apply", "but a run that started since is acted on");
});

test("a new run after a finished one is newer, so it applies", () => {
  const gate = createRowGate("2026-10-03T19:22:08.256114+00:00");
  assert.equal(gate.accept("2026-10-04T21:14:34.309855+00:00"), "apply");
});

test("two real writes in the same millisecond are NOT merged: ordering is to the microsecond", () => {
  const gate = createRowGate();
  assert.equal(gate.accept("2026-10-04T21:14:34.309100+00:00"), "apply");
  assert.equal(gate.accept("2026-10-04T21:14:34.309900+00:00"), "apply");
  assert.equal(gate.accept("2026-10-04T21:14:34.309500+00:00"), "stale");
});

test("trailing zeros Postgres trims do not change the order", () => {
  assert.deepEqual(parseVersion("2026-10-04T21:14:42.8192+00:00"), parseVersion("2026-10-04T21:14:42.819200+00:00"));
  assert.deepEqual(parseVersion("2026-10-04T21:14:42+00:00"), parseVersion("2026-10-04T21:14:42.000000+00:00"));
  const gate = createRowGate();
  assert.equal(gate.accept("2026-10-04T21:14:42.8+00:00"), "apply");
  assert.equal(gate.accept("2026-10-04T21:14:42.800000+00:00"), "duplicate");
});

test("different UTC offsets and Z compare as the instants they are", () => {
  const gate = createRowGate();
  assert.equal(gate.accept("2026-10-04T22:14:34.5+01:00"), "apply");
  assert.equal(gate.accept("2026-10-04T21:14:34.5Z"), "duplicate");
  assert.equal(gate.accept("2026-10-04T21:14:34.4+00:00"), "stale");
});

test("a row with no readable version always applies: never guess a row away", () => {
  const gate = createRowGate("2026-10-04T21:14:34+00:00");
  for (const bad of [null, undefined, "", "yesterday", "2026-10-04"]) {
    assert.equal(gate.accept(bad), "apply", String(bad));
  }
  assert.equal(parseVersion("not a date"), null);
});

test("a garbage seed does not block anything", () => {
  const gate = createRowGate("garbage");
  assert.equal(gate.accept("2026-10-04T21:14:34+00:00"), "apply");
});

test("the panel gates every summary row before acting, and seeds the gate from the rendered state", () => {
  const panel = src("../components/SummaryPanel.tsx");
  assert.match(panel, /createRowGate\(initial\.updatedAt\)/);
  const at = panel.indexOf("const verdict = rowGate.current.accept(row.updated_at);");
  assert.ok(at > 0, "the gate is not consulted");
  const body = panel.slice(at, at + 700);
  assert.match(body, /if \(verdict !== "apply"\) \{[\s\S]*?return;/);
  // and the gate decides BEFORE anything is set or fetched
  assert.ok(panel.indexOf("setState((prev) => ({", at) > at && body.indexOf("return;") < body.length);
  assert.match(panel.slice(at), /void loadSummary\(row\.id\)/);
});

test("only the newest summary fetch may write to the screen", () => {
  const panel = src("../components/SummaryPanel.tsx");
  assert.match(panel, /const seq = \+\+loadSeq\.current;/);
  assert.match(panel, /if \(seq !== loadSeq\.current\) return;/);
});

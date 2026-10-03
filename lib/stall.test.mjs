import { isStalled, STALLED_AFTER_MS } from "./stall.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
let pass=0, fail=0;
const t=(n,f)=>{try{f();console.log("  ok  ",n);pass++}catch(e){console.log("  FAIL",n,"\n        ",e.message);fail++}};
const now = Date.parse("2026-09-23T12:00:00Z");
const ago = (ms) => new Date(now - ms).toISOString();

t("a job still inside the window is not stalled", () => {
  assert.equal(isStalled("processing", ago(30_000), now), false);
});
t("a job well past the window is stalled", () => {
  assert.equal(isStalled("processing", ago(STALLED_AFTER_MS + 1000), now), true);
});
t("pending counts too — a job that never started is also gone", () => {
  assert.equal(isStalled("pending", ago(STALLED_AFTER_MS + 1000), now), true);
});
t("a finished job is never stalled, however old", () => {
  assert.equal(isStalled("ready", ago(10 * 60_000), now), false);
  assert.equal(isStalled("failed", ago(10 * 60_000), now), false);
});
t("a missing or unparseable timestamp is not treated as stalled", () => {
  assert.equal(isStalled("processing", null, now), false);
  assert.equal(isStalled("processing", "not a date", now), false);
});
t("the threshold is comfortably beyond the worker wall clock", async () => {
  const { WORKER_WALL_CLOCK_MS } = await import("./stall.ts");
  assert.ok(STALLED_AFTER_MS > WORKER_WALL_CLOCK_MS * 1.5);
});
// The server refuses a second generation while a run touched its row inside a
// window, and the UI offers Try again once the same span has passed. If the two
// numbers drift the failure is silent: either a dead run is called alive
// forever, or a live one is called dead and restarted on top of itself — which
// is how one source was generated seven times in seventeen minutes.
t("the server's running window is the UI's stall threshold", () => {
  const source = readFileSync(
    new URL("../supabase/functions/generate-summary/index.ts", import.meta.url),
    "utf8",
  );
  const match = source.match(/const RUNNING_WINDOW_MS = (\d+) \* (\d+)_000;/);
  assert.ok(match, "RUNNING_WINDOW_MS not found in generate-summary");
  assert.equal(Number(match[1]) * Number(match[2]) * 1000, STALLED_AFTER_MS);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);

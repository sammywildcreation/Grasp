import { isStalled, STALLED_AFTER_MS } from "./stall.ts";
import assert from "node:assert/strict";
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
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);

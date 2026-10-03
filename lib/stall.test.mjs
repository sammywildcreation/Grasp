import { isStalled, STALLED_AFTER_MS } from "./stall.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RUNNING_WINDOW_MS } from "../supabase/functions/_shared/claim.ts";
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
//
// There is one definition now, in the shared claim module, and the UI's
// threshold is derived from it. This test holds that: the two agree, and no
// generator has grown a private copy of the number.
t("the UI's stall threshold IS the shared running window", () => {
  assert.equal(STALLED_AFTER_MS, RUNNING_WINDOW_MS);
});

t("no generator writes the window down for itself", () => {
  for (const f of ["generate-summary", "generate-quiz"]) {
    const source = readFileSync(
      new URL(`../supabase/functions/${f}/index.ts`, import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(source, /(const|let) RUNNING_WINDOW_MS\b/, `${f} defines its own window`);
    assert.match(source, /RUNNING_WINDOW_MS\b[^;]*from "\.\.\/_shared\/claim\.ts"|import \{[^}]*RUNNING_WINDOW_MS[^}]*\} from "\.\.\/_shared\/claim\.ts"/s, `${f} does not import the shared window`);
  }
  const claim = readFileSync(new URL("../supabase/functions/_shared/claim.ts", import.meta.url), "utf8");
  assert.equal([...claim.matchAll(/\b4 \* 60_000\b/g)].length, 1, "the number is written more than once in claim.ts");
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);

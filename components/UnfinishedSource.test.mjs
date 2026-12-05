/** The stuck source's screen: which sentence is TRUE follows from whether the file is in storage (23 Nov 2026, Sam). Wiring pinned as source. */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./UnfinishedSource.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("file up (and a link, which has none) shows the 'not started' screen with Try again", () => {
  assert.match(src, /file = "up"/, "the default is the old behaviour");
  assert.match(src, /const notStarted: Failure = \{ cause: stopped \? "stopped" : kind === "link" \? "link_not_started" : "not_started" \};/);
  assert.match(src, /useState<Failure>\(notStarted\)/);
  assert.equal(src.split("setFailure(notStarted)").length - 1, 2, "both start failures use the kind's own screen");
  assert.match(src, /<UploadFailed failure=\{failure\} onRetry=\{\(\) => void start\(\)\} onChoose=\{\(\) => router\.push\("\/upload"\)\} \/>/);
});

test("file missing shows 'never arrived' with ONE button: no retry handler, no delete, only Choose another file", () => {
  assert.match(src, /phase === "offer" && file === "missing"\) \{\s*return <UploadFailed failure=\{\{ cause: "never_arrived" \}\} onChoose=\{\(\) => router\.push\("\/upload"\)\} \/>;/);
  assert.doesNotMatch(src, /deleteSource|delete/i, "removing a source is the Library menu's job");
});

test("a check that failed claims neither sentence: 'other', and Try again asks again", () => {
  assert.match(src, /file === "unknown"\) \{\s*return <UploadFailed failure=\{\{ cause: "other" \}\} onRetry=\{\(\) => router\.refresh\(\)\}/);
});

test("the row is watched from the first frame, so the screen clears by itself when the job starts", () => {
  assert.match(src, /enabled: phase === "offer" \|\| phase === "waiting"/);
  assert.match(src, /if \(row\.status === "ready"\) router\.refresh\(\);/);
  assert.match(src, /else if \(row\.status === "failed"\) \{/);
  assert.match(src, /else if \(row\.status !== "pending" && !stopped\) setPhase\("waiting"\);/);
});

test("the offer screens are only shown while the phase is the offer: a started or failed run is not overridden by the file state", () => {
  const missing = src.indexOf('phase === "offer" && file === "missing"');
  const unknown = src.indexOf('phase === "offer" && file === "unknown"');
  assert.ok(missing > src.indexOf('if (phase === "starting"') && unknown > missing);
});

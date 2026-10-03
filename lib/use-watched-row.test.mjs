import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// The state machine is tested in row-watcher.test.mjs. What it cannot see is
// whether the code that ships still uses it: a hook that quietly goes back to
// its own `done` flag would pass every one of those tests and bring the latch
// back, and a panel that stops calling refresh() would too.

test("the hook is a wrapper around the tested watcher, with no latch of its own", () => {
  const hook = read("./use-watched-row.ts");
  assert.match(hook, /createRowWatcher/);
  assert.match(hook, /claimStart: \(\) => startGate\.current\.claim\(watchKey\)/);
  assert.doesNotMatch(hook, /startedRef/, "a component-lifetime start flag is back");
  assert.doesNotMatch(hook, /let done\b|done = true/, "a latch is back");
  assert.match(hook, /return \{ refresh \}/);
});

test("the summary panel asks the watcher to look again once the server accepts a run", () => {
  const panel = read("../components/SummaryPanel.tsx");
  assert.match(panel, /const \{ refresh \} = useWatchedRow/);
  const at = panel.indexOf("await startSummary(sourceId)");
  assert.ok(at > 0, "startSummary call not found");
  assert.match(
    panel.slice(at, at + 600),
    /if \(res\.ok\) refresh\(\);/,
    "refresh() must follow the accepted start",
  );
});

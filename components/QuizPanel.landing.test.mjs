/**
 * Finishing a generation lands on the RESULT, not on History (Sam, 12 Oct 2026). A chip tapped is
 * navigation and opens level 2; a generation completing is the end of an action the reader sat through.
 * Source-level, because the panel needs a live row to drive; the browser proof is a person's session.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

const panel = readFileSync(new URL("./QuizPanel.tsx", import.meta.url), "utf8");
const shell = readFileSync(new URL("./SummaryPanel.tsx", import.meta.url), "utf8");

const completion = panel.slice(panel.indexOf("} else if (wasGoing && (r.status === \"ready\""), panel.indexOf("    },\n  });", panel.indexOf("} else if (wasGoing && (r.status === \"ready\"")));

test("a generation that completes opens the new quiz and does not go to History", () => {
  assert.match(completion, /setMode\("take"\)/);
  assert.doesNotMatch(completion, /onFinished\(\)/, "History is for a cancel, not for a completion");
});

test("the new quiz is not preceded by a flash of the setup form while its questions arrive", () => {
  assert.match(panel, /else if \(landing && mode === "take"\) screen = "opening"/);
  assert.match(panel, /setTimeout\(\(\) => setLanding\(false\), 8_000\)/, "and the form is the fallback if they never do");
});

test("a CHIP still opens level 2: the navigation rule is untouched", () => {
  const chip = shell.slice(shell.indexOf("const selectChip"), shell.indexOf("const selectChip") + 600);
  assert.match(chip, /setQuizIntent\("start"\)/);
  assert.match(chip, /setView\("quiz"\)/);
  assert.doesNotMatch(chip, /"take"/);
});

test("a cancel still returns to History, as verified in a real session", () => {
  assert.match(panel, /if \(result\.status === "ready" \|\| result\.status === "partial"\) onFinished\(\)/);
});

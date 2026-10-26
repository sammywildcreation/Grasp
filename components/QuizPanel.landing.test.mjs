/**
 * Finishing a generation lands on the RESULT, not on History (Sam, 10 Oct 2026). A chip tapped is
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

test("while a quiz is opening the setup form is NEVER reachable, however long the wait", () => {
  // the opening state is derived from what is true, so it cannot be left by a timer
  for (const status of ["ready", "partial"]) {
    for (const canTake of [false]) {
      assert.equal(isOpening({ mode: "take", canTake, liveRunId: "run", status }), true);
    }
  }
  assert.equal(isOpening({ mode: "take", canTake: true, liveRunId: "run", status: "ready" }), false, "loaded: the quiz itself");
  assert.equal(isOpening({ mode: "new", canTake: false, liveRunId: "run", status: "ready" }), false, "the reader chose to replace: the form is theirs");
  assert.equal(isOpening({ mode: "take", canTake: false, liveRunId: null, status: "failed" }), false, "no quiz exists: nothing to protect");
  // in the screen chain it is tested BEFORE the open-attempt and setup branches, so nothing after it can win
  const chain = panel.slice(panel.indexOf("let screen: Screen;"), panel.indexOf("function markGoing"));
  assert.ok(chain.indexOf("else if (opening) screen = \"opening\"") > 0);
  assert.ok(chain.indexOf("else if (opening)") < chain.indexOf("else if (openAttempt)"));
  assert.ok(chain.indexOf("else if (opening)") < chain.indexOf("else screen = \"setup\""));
});

test("after the wait it says 'Still loading' with Try again, and the timer never sends the reader to the form", () => {
  assert.match(panel, /setTimeout\(\(\) => setLateFor\(row\.liveRunId\), 8_000\)/);
  assert.doesNotMatch(panel, /setLanding/, "the old timer that released the gate is gone");
  const opening = panel.slice(panel.indexOf("screen === \"opening\""), panel.indexOf("screen === \"start\" ?"));
  assert.match(opening, /QUIZ_OPENING_COPY\.late/);
  assert.match(opening, /QUIZ_OPENING_COPY\.tryAgain/);
  assert.doesNotMatch(opening, /QuizSetup|setMode\("new"\)/, "no route from here to Generate");
  assert.equal(QUIZ_OPENING_COPY.late, "Still loading");
});

test("a quiz is named after the source's own title and the date, with no suffix", () => {
  const topics = [{ id: "document", label: "This document" }, { id: "s1", label: "Introduction" }];
  const d = new Date(2026, 9, 12);
  assert.equal(quizName("document", topics, "Measuring Social Impact: A Practical Guide", d), "Measuring Social Impact: A Practical Guide \u00b7 12 Oct");
  assert.equal(quizName("s1", topics, "Measuring Social Impact: A Practical Guide", d), "Introduction \u00b7 12 Oct", "a narrower scope keeps its own label");
  assert.equal(quizName("document", topics, undefined, d), "This document \u00b7 12 Oct");
  assert.equal(quizName("document", topics, "  ", d), "This document \u00b7 12 Oct");
  assert.doesNotMatch(quizName("document", topics, "T", d), /\(\d+\)/, "only the latest quiz per source is kept: no pair to tell apart");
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

import { isOpening, takeIsCurrent } from "../lib/quiz-take.ts";
import { QUIZ_OPENING_COPY, quizName } from "../lib/quiz-setup.ts";

test("IDENTITY, not presence: the old quiz is never shown as the one just made", () => {
  const old = { runId: "old-run", questions: [{ id: "q1" }] };
  // the generation finished: the activity points at the NEW run, but `take` still holds the old one
  assert.equal(takeIsCurrent(old, "new-run"), false, "stale questions are present and still not the right ones");
  assert.equal(takeIsCurrent({ runId: "new-run", questions: [{ id: "q9" }] }, "new-run"), true);
  assert.equal(takeIsCurrent(null, "new-run"), false);
  assert.equal(takeIsCurrent(old, null), true, "an unknown pointer is not a mismatch");
});

test("the result view cannot render a quiz whose id is not the live one", () => {
  // `canTake` gates the taking screen, the results view and the start screen's continue, and it asks identity
  assert.match(panel, /const current = takeIsCurrent\(take, row\.liveRunId\) \? take : null;/);
  assert.match(panel, /const canTake = !!current && /);
  assert.doesNotMatch(panel, /const canTake = !!take\b/, "never a bare presence check");
  assert.match(panel, /else if \(mode === "take" && canTake\) screen = "taking"/);
});

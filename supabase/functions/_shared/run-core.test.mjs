/**
 * Behaviour of the shared run loop that the two tools' own suites did not pin, found by the merge's
 * mutation pass (11 Oct 2026): three loop mutants survived BOTH suites, which is a gap in the proof the
 * merge exposed and did not cause. Each test runs for BOTH tools through their shims: a rule of the shared
 * loop is asserted for each tool it serves, or the merge has hidden a gap behind a green suite.
 */
import assert from "node:assert/strict";
import { QUIZ, CARDS, trace } from "./run-rig.mjs";

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message.slice(0, 800)); fail++; }
}

// ONLY=quiz or ONLY=flashcards runs one tool's half, so a mutation pass can say which tool caught what.
for (const tool of [QUIZ, CARDS].filter((x) => !process.env.ONLY || process.env.ONLY === x.name)) {
  await t(`${tool.name}: a slot refused in the sweep stops the sweep, instead of asking the same refused question for every slot`, async () => {
    // one slot per call: 10 main calls, every slot declined, then the sweep asks one slot at a time.
    // The first sweep call (the 11th) is refused: nothing more is asked.
    const r = await trace(tool, "new", { behave: () => "null", maxSlots: 1, failOnCall: 11 });
    assert.equal(r.calls.length, 11, `${r.calls.length} calls`);
    assert.equal(r.finish.delivered, 0);
    assert.ok(r.logs.some((l) => /sweep: slot \d+ refused — no_credit/.test(l)));
  });

  await t(`${tool.name}: the sweep starts nothing new once the time is up`, async () => {
    // one call, everything declined, and the clock runs past the budget as it goes: the coverage sweep
    // must not start a fresh call it has no time to finish.
    const r = await trace(tool, "new", { requested: 3, behave: () => "null", tick: 40_000, budgetMs: 90_000, maxChunks: 100 });
    assert.equal(r.calls.length, 1, `${r.calls.length} calls`);
    assert.equal(r.finish.status, "failed");
  });

  await t(`${tool.name}: a validated item the database did not store counts as rejected in the batch record`, async () => {
    const r = await trace(tool, "new", { requested: 5, behave: () => "good", dropWrites: [2], maxChunks: 100 });
    assert.equal(r.calls[0].slots.length, 5);
    assert.equal(r.batches[0].returned, 5);
    assert.equal(r.batches[0].rejected, 1, "the one the database ignored");
    assert.equal(r.batches[0].empty, false);
  });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

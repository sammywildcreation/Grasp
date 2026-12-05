// 5 Dec 2026: "reading this document took longer than the job is allowed to run" was shown when a worker had really been killed for memory.
// A stalled row proves only that it stopped; the words must say that and nothing more.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summaryStalled } from "../lib/summary-copy.ts";

const NOUNS = [null, "audio", "video", "recording"];
const CAUSES = /longer|allowed|limit|time|slow|large|long|size|memory|big|too |because|usual|cut off|killed|timed/i;

test("the stalled notice says it stopped, and names no cause, for every stage and every kind of source", () => {
  for (const noun of NOUNS) for (const stage of ["reading", "writing"]) {
    const s = summaryStalled(stage, noun);
    assert.match(s, /^Grasp stopped partway through .+ and didn't finish\.$/, s);
    assert.doesNotMatch(s, CAUSES, `names a cause: ${s}`);
  }
  assert.equal(summaryStalled("reading", "audio"), "Grasp stopped partway through this audio and didn't finish.");
});

test("no copy in the stalled path claims a time limit or a size cause", () => {
  for (const f of ["lib/summary-copy.ts", "components/SummaryPanel.tsx"]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /allowed to run|is the usual cause|are the usual cause/, f);
  }
});

test("extract-document releases each page after reading it (the worker died of memory without this)", () => {
  const src = readFileSync(new URL("../supabase/functions/extract-document/index.ts", import.meta.url), "utf8");
  const read = src.slice(src.indexOf("async function readPage"), src.indexOf("const short = "));
  const items = read.indexOf("const items = ");
  const view = read.indexOf("const view = page.view");
  const cleanup = read.indexOf("page.cleanup()");
  assert.ok(items > 0 && view > items && cleanup > view, "cleanup comes after everything is copied out of the page");
  assert.ok(cleanup < read.indexOf("return { items, view, weightless }"), "before the page is returned");
});

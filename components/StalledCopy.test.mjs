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
  const read = src.slice(src.indexOf("async function readLayout"), src.indexOf("async function extract("));
  const push = read.indexOf("pages.push({ items");
  const cleanup = read.indexOf("page.cleanup()");
  assert.ok(push > 0 && cleanup > push, "cleanup comes after the page's items are copied out");
  assert.ok(cleanup < read.indexOf("return { pages, weightlessPages }"), "inside the loop");
});

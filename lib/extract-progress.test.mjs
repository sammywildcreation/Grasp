import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { percentRead } from "./extract-progress.ts";
import { failureActions, failureCopy } from "./upload-failure.ts";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("pages read over the total, rounded down, never 100 before the last page is staged", () => {
  assert.equal(percentRead(1, 454), 0, "the cursor is the NEXT page: nothing read yet");
  assert.equal(percentRead(101, 454), 22);
  assert.equal(percentRead(454, 454), 99);
  assert.equal(percentRead(455, 454), 100);
  assert.equal(percentRead(999, 454), 100, "clamped");
  assert.equal(percentRead(0, 454), 0);
});

test("unknown until the first batch has the total", () => {
  for (const [c, t] of [[null, 10], [3, null], [undefined, undefined], [3, 0], [1.5, 10], [3, 2.5]]) assert.equal(percentRead(c, t), null, `${c}/${t}`);
});

test("a stopped extraction says it stopped, names no cause, and offers Try again", () => {
  const c = failureCopy({ cause: "stopped" });
  assert.equal(c.title, "This stopped part-way");
  assert.equal(c.body, "Grasp stopped partway through this document and didn't finish.");
  assert.deepEqual(failureActions("stopped"), ["retry", "choose"]);
  assert.doesNotMatch(c.body, /longer|allowed|limit|memory|large|time/i);
});

test("a source that died mid-extraction is offered the retry on its page; a live one is not", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.match(page, /source\.kind === "document" && !source\.has_parts && isStalled\(source\.status, source\.updated_at\)/);
  assert.match(page, /<UnfinishedSource sourceId=\{source\.id\} kind=\{source\.kind\} hasParts=\{false\} stopped \/>/);
  assert.ok(page.indexOf("isStalled(source.status") > page.indexOf("isStuck(source.status"), "after the pending check, before the reader");
});

test("the upload screen and the unfinished screen show the number, and only for a document", () => {
  const up = read("../components/DocumentUpload.tsx");
  assert.match(up, /setExtractPercent\(row\.status === "processing" \? percentRead\(row\.extract_cursor, row\.page_count\) : null\)/);
  assert.match(up, /kind === "document" && extractPercent !== null\) return <ProcessingState title=\{copy\.title\} value=\{extractPercent\} showPercent \/>/);
  const un = read("../components/UnfinishedSource.tsx");
  assert.match(un, /percent !== null && kind === "document" && !hasParts\) return <ProcessingState title=\{copy\.title\} value=\{percent\} showPercent \/>/);
});

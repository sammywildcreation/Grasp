import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEMPORARY_MAX_PDF_PAGES, overPageLimit, tooManyPagesMessage } from "./pdf-page-limit.ts";

test("the limit is one named, temporary constant", () => {
  const src = readFileSync(new URL("./pdf-page-limit.ts", import.meta.url), "utf8");
  assert.equal(TEMPORARY_MAX_PDF_PAGES, 60);
  assert.match(src, /TEMPORARY[\s\S]*COMES OUT WHEN THE EXTRACTION HANDOVER LANDS/);
  assert.equal([...src.matchAll(/\b60\b/g)].length >= 1, true);
});

test("over means strictly more pages than the limit; an unknown count is never over", () => {
  assert.equal(overPageLimit(TEMPORARY_MAX_PDF_PAGES), false);
  assert.equal(overPageLimit(TEMPORARY_MAX_PDF_PAGES + 1), true);
  assert.equal(overPageLimit(454), true);
  for (const v of [null, undefined, NaN, Infinity]) assert.equal(overPageLimit(v), false, String(v));
});

test("the message is Sam's, with the real numbers, and names no cause", () => {
  assert.equal(tooManyPagesMessage(454), "This document is too long for Grasp at the moment — it has 454 pages and we can handle about 60. We're working on it.");
  assert.doesNotMatch(tooManyPagesMessage(454), /memory|CPU|time|second|retry|try again/i);
});

test("the picker counts PDFs only, before anything uploads, with no retry", () => {
  const src = readFileSync(new URL("../components/DocumentUpload.tsx", import.meta.url), "utf8");
  const guard = src.indexOf("overPageLimit(pages)");
  assert.ok(guard > 0);
  const block = src.slice(src.lastIndexOf("if (upload.kind", guard), guard + 200);
  assert.match(block, /upload\.kind === "document" && !documentHasParts\(upload\)/, "PDFs only: not Word, text, audio or video");
  assert.ok(src.indexOf("countPdfPages(file)") < src.indexOf("await sendDoc(h);", guard), "before sendDoc");
  assert.ok(guard < src.indexOf("isTimedUpload(upload.kind)", guard - 2000) + 10_000 && src.indexOf("createUpload(file.name", guard) > guard, "before the ticket is made");
  assert.match(src.slice(guard, guard + 160), /setTooLarge\(tooManyPagesMessage\(pages\)\);\s*return;/, "a refusal returns: no upload, no retry");
  const counter = readFileSync(new URL("./pdf-page-count.ts", import.meta.url), "utf8");
  assert.match(counter, /catch \{\s*return null;/, "a count that cannot be made does not block");
});

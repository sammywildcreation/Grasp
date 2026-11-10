/**
 * "Nothing to divide" is a judgement, not a failure (10 Nov 2026). A two-minute video came back `nothing_to_divide` (units=1): the model was asked and found
 * nothing worth dividing, which is the right answer for a short file, and the tab said "Grasp couldn't divide this video into chapters", which reads as broken.
 * The page keeps `[]` (asked, found nothing) apart from null (no chapters were written), and the tab says a different thing for each.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaReader } from "./MediaReader.tsx";
import { mediaReaderCopy } from "../lib/media-reader-copy.ts";

const text = (props) =>
  renderToStaticMarkup(createElement(MediaReader, { audioUrl: null, durationMs: 120000, segments: [{ id: 0, text: "Hello.", start_ms: 0, end_ms: 4000 }], noun: "video", ...props }));

test("chapters [] (asked, found nothing) says so as a judgement; null (none written) keeps the failure wording", () => {
  const w = mediaReaderCopy("video");
  const none = text({ chapters: [] });
  const failed = text({ chapters: null });
  assert.ok(none.includes("Grasp found nothing in this video worth dividing into chapters. The full transcript is under Transcripts."));
  assert.ok(!none.includes("couldn&#x27;t divide") && !none.includes("couldn't divide"), "the judgement is not worded as a failure");
  assert.ok(failed.includes("couldn&#x27;t divide this video into chapters"), "a real failure keeps its words, unchanged");
  assert.ok(!failed.includes("found nothing"), "and is not called a judgement");
  assert.equal(w.chaptersEmpty, "Grasp couldn't divide this video into chapters. The full transcript is under Transcripts.", "the failure sentence is byte-for-byte what it was");
});

test("while the work is going neither is said: it is 'not yet'", () => {
  const pending = text({ chapters: [], pending: true });
  assert.ok(pending.includes("Grasp is dividing this video into chapters. They will appear here."));
  assert.ok(!pending.includes("found nothing") && !pending.includes("couldn&#x27;t"));
});

test("real chapters show as chapters and neither sentence", () => {
  const m = text({ chapters: [{ title: "Why", start_ms: 0, end_ms: 4000, description: "Because." }] });
  assert.ok(m.includes("Why") && !m.includes("found nothing") && !m.includes("couldn&#x27;t divide"));
});

test("the sentence takes the source's own noun, and says no page or document", () => {
  for (const noun of ["audio", "video", "recording"]) {
    const s = mediaReaderCopy(noun).chaptersNone;
    assert.ok(s.includes(`this ${noun}`), s);
    assert.ok(!/page|document|couldn't|could not|failed|error/i.test(s), s);
    for (const other of ["audio", "video", "recording"].filter((n) => n !== noun)) assert.ok(!s.includes(other), `${noun}: ${s}`);
  }
});

test("the page keeps [] as [] and treats a list it cannot read as null, so 'found nothing' is only ever said about a real empty answer", () => {
  const page = readFileSync(new URL("../app/(app)/sources/[id]/page.tsx", import.meta.url), "utf8");
  const fn = page.slice(page.indexOf("function readChapterList"));
  assert.match(fn, /if \(!Array\.isArray\(raw\)\) return null;/);
  assert.match(fn, /if \(raw\.length > 0 && out\.length === 0\) return null;/);
});

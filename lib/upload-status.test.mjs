import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nextUploadStatus } from "./upload-status.ts";

test("a pending source row does not send a file already in flight back to the empty picker", () => {
  // The old screen did setStatus(row.status): `pending` matched no branch and rendered the idle picker.
  assert.equal(nextUploadStatus("processing", "pending"), "processing");
  assert.equal(nextUploadStatus("uploading", "pending"), "uploading");
});

test("rows the screen has a view for still move it", () => {
  assert.equal(nextUploadStatus("processing", "ready"), "ready");
  assert.equal(nextUploadStatus("processing", "failed"), "failed");
  assert.equal(nextUploadStatus("uploading", "processing"), "processing");
});

test("nothing the row can say returns the screen to idle", () => {
  for (const current of ["uploading", "processing", "ready", "failed"])
    for (const row of ["pending", "processing", "ready", "failed", "paused", "", "nonsense"])
      assert.notEqual(nextUploadStatus(current, row), "idle", `${current} + ${row}`);
});

test("the upload screen routes the row through it and uses the agreed copy", () => {
  const src = readFileSync(new URL("../components/DocumentUpload.tsx", import.meta.url), "utf8");
  assert.match(src, /nextUploadStatus\(current, row\.status\)/);
  assert.doesNotMatch(src, /setStatus\(row\.status\)/);
  // The working-screen strings moved into workingCopy on purpose (tested below); the component reads them from there.
  assert.match(src, /workingCopy\(status, kind\)/);
  // CHANGED ON PURPOSE (7 Nov 2026): this also required "That's too big for now — try an audio file under 25 MB." The 25 MB limit is gone
  // (audio is squeezed in the browser and the limit is length), so that string must NOT be on the screen any more; the unreadable line stays.
  // CHANGED ON PURPOSE (10 Nov 2026, video): the unreadable line is the one place (SQUEEZE_COPY) and now names the video formats; the screen uses it.
  assert.ok(src.includes("SQUEEZE_COPY.unreadable"));
  assert.ok(!/too big for now|under 25 ?MB/i.test(src), "the old size limit is not on the upload screen");
  assert.doesNotMatch(src, /Transcribing\.\.\.|Uploading\.\.\./);
});

test("an audio row in the Library does not wear the video glyph", () => {
  const src = readFileSync(new URL("../components/LibraryRow.tsx", import.meta.url), "utf8");
  assert.match(src, /ROW_ICONS\[source\.kind\] \?\? KIND_ICONS/);
  assert.match(src, /audio: "mic-02"/);
});

import { readyDestination, workingCopy, DOCUMENT_FAILED_FALLBACK } from "./upload-status.ts";

test("a ready source opens its own page, for both kinds, and the screen no longer special-cases audio", () => {
  assert.equal(readyDestination("abc"), "/sources/abc");
  const src = readFileSync(new URL("../components/DocumentUpload.tsx", import.meta.url), "utf8");
  assert.match(src, /router\.push\(readyDestination\(sourceId\)\)/);
  // CHANGED ON PURPOSE (11 Nov 2026, Record): "Leave it running" on a recording's Transcribing screen goes to the Library (Sam's frame), and that is the ONLY place the screen names it; a ready
  // source of every kind still opens its own page.
  assert.equal([...src.matchAll(/\/library/g)].length, 1);
  assert.match(src, /onLeave=\{\(\) => router\.push\("\/library"\)\}/);
});

test("the document copy never says processing, and audio keeps its words", () => {
  assert.deepEqual(workingCopy("processing", "document"), { title: "Reading your document", line: "Grasp is going through it page by page." });
  assert.equal(workingCopy("processing", "audio").title, "Listening to your audio");
  assert.equal(workingCopy("uploading", "document").title, "Uploading");
  assert.equal(workingCopy("uploading", "audio").title, "Uploading");
  assert.equal(DOCUMENT_FAILED_FALLBACK, "Grasp couldn't read this document.");
  for (const k of ["document", "audio"]) for (const s of ["uploading", "processing"]) {
    const c = workingCopy(s, k);
    assert.doesNotMatch(c.title + c.line, /process/i);
  }
  const src = readFileSync(new URL("../components/DocumentUpload.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /Processing failed|Reading the pages/);
});

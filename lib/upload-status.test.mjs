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
  for (const s of ["Uploading", "Getting your file across. This part is quick.", "Listening to your audio",
    "Grasp is writing down every word. A long recording takes a few minutes.",
    "That's too big for now — try an audio file under 25 MB.", "Grasp can't read this file. Try MP3, M4A or WAV."])
    assert.ok(src.includes(s), s);
  assert.doesNotMatch(src, /Transcribing\.\.\.|Uploading\.\.\./);
});

test("an audio row in the Library does not wear the video glyph", () => {
  const src = readFileSync(new URL("../components/LibraryRow.tsx", import.meta.url), "utf8");
  assert.match(src, /ROW_ICONS\[source\.kind\] \?\? KIND_ICONS/);
  assert.match(src, /audio: "mic-02"/);
});

/**
 * The ORIGINAL file of an audio source and what the page says about it (audio slice two). A source whose original never arrived is not
 * broken: everything that reads the transcript works, and only playback does not. The page has to tell the reader exactly that.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canAddOriginalAgain, isSameFile, noticeFor, ORIGINAL_COPY, ORIGINAL_UPLOAD_GRACE_MS, playbackState } from "./original-state.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const NOW = Date.parse("2026-11-07T12:00:00Z");
const ago = (ms) => new Date(NOW - ms).toISOString();

test("nothing to wait for, or ready: playable", () => {
  assert.equal(playbackState({ state: null, stateAt: null, now: NOW, activeHere: false }), "playable");
  assert.equal(playbackState({ state: "ready", stateAt: ago(1e9), now: NOW, activeHere: false }), "playable");
});

test("an upload this tab is carrying is 'uploading', however long it has been going", () => {
  assert.equal(playbackState({ state: "uploading", stateAt: ago(3 * 3600_000), now: NOW, activeHere: true }), "uploading");
});

test("an upload NOT in this tab is 'uploading' for ten minutes and 'left_behind' after, so a reload does not scare and a closed tab is not 'uploading' for ever", () => {
  const at = (ms) => playbackState({ state: "uploading", stateAt: ago(ms), now: NOW, activeHere: false });
  assert.equal(at(60_000), "uploading");
  assert.equal(at(ORIGINAL_UPLOAD_GRACE_MS), "uploading");
  assert.equal(at(ORIGINAL_UPLOAD_GRACE_MS + 1), "left_behind");
  assert.equal(at(24 * 3600_000), "left_behind");
  assert.equal(playbackState({ state: "uploading", stateAt: null, now: NOW, activeHere: false }), "left_behind", "no time to go on: not guessed to be fine");
  assert.equal(playbackState({ state: "uploading", stateAt: "not a date", now: NOW, activeHere: false }), "left_behind");
});

test("a failed original is 'failed', whatever else is true", () => {
  assert.equal(playbackState({ state: "failed", stateAt: ago(1), now: NOW, activeHere: false }), "failed");
  assert.equal(playbackState({ state: "failed", stateAt: ago(1), now: NOW, activeHere: true }), "failed");
});

test("the file can be added again exactly when it is neither there nor on its way", () => {
  assert.equal(canAddOriginalAgain("left_behind"), true);
  assert.equal(canAddOriginalAgain("failed"), true);
  assert.equal(canAddOriginalAgain("uploading"), false);
  assert.equal(canAddOriginalAgain("playable"), false);
});

test("the notice is honest: what does not work (playback), what still does, and what the reader can do", () => {
  assert.equal(noticeFor("playable"), null);
  const gone = noticeFor("failed");
  assert.deepEqual(gone, noticeFor("left_behind"));
  assert.match(gone.title, /can't be played yet/);
  assert.match(gone.body, /didn't finish uploading, so there is nothing to play/);
  for (const works of ["transcript", "chapters", "summary", "quiz", "flashcards"]) assert.match(gone.body, new RegExp(works), `says ${works} still work`);
  assert.equal(gone.canAddAgain, true);
  assert.equal(ORIGINAL_COPY.chooseAgain, "Choose the file again");
  const wait = noticeFor("uploading");
  assert.match(wait.title, /still uploading/);
  assert.match(wait.body, /Keep this tab open/);
  assert.equal(wait.canAddAgain, false);
  for (const c of [gone, wait]) assert.ok(!/error|broken|failed|sorry/i.test(`${c.title} ${c.body}`), "plain, not alarming, and not blaming");
});

test("the file chosen again must be the one brought: the same size, and a legacy source with no recorded size accepts any", () => {
  assert.equal(isSameFile({ size: 1000 }, 1000), true);
  assert.equal(isSameFile({ size: 999 }, 1000), false);
  assert.equal(isSameFile({ size: 5 }, null), true);
});

test("the source page signs the original's URL ONLY when it is there, and shows the notice for any other state", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.match(page, /source\.original_state === null \|\| source\.original_state === "ready"/);
  assert.match(page, /source\.original_state \? \(\s+<OriginalNotice/);
  assert.match(page, /original_state, original_state_at/, "the select carries the columns");
  const reader = read("../components/MediaReader.tsx");
  assert.match(reader, /disabled=\{!audioUrl\}/, "with no URL the controls are off");
  assert.match(reader, /\{notice\}/);
});

test("finishing the original is checked by the server: ready only if the object is there and the size is the one the reader brought", () => {
  const a = read("../app/(app)/actions.ts");
  assert.match(a, /object && typeof size === "number" && isSameFile\(\{ size \}, source\.size_bytes as number \| null\)\) state = "ready"/, "an unreadable size is not verified, so not ready");
  assert.match(a, /let state: "ready" \| "failed" = "failed";/);
  const up = read("./original-upload.ts");
  assert.match(up, /finishOriginalUpload\(sourceId, ok\)/);
  assert.match(up, /upsert: true/, "choosing the file again overwrites the same path");
  assert.match(up, /beforeunload/, "leaving the tab mid-upload is warned about");
});

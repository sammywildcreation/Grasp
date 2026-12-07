import { strict as assert } from "node:assert";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { WALKTHROUGH, WALKTHROUGH_CHAPTERS, WALKTHROUGH_READY, chapterAt, clock } from "./landing-walkthrough.ts";

const inPublic = (path) => existsSync(new URL(`../public${path}`, import.meta.url));

test("the walkthrough is switched on exactly when its files are there", () => {
  const files = [WALKTHROUGH.webm, WALKTHROUGH.mp4, WALKTHROUGH.poster, WALKTHROUGH.captions].map(inPublic);
  if (WALKTHROUGH_READY) {
    // On with a file missing is a play button that plays nothing, or a voice with no captions.
    assert.deepEqual(files, [true, true, true, true]);
  } else {
    // A recording that is in the repo and not switched on is a file nobody turned on.
    assert.equal(files[0] || files[1], false);
  }
});

test("chapters start at 0, run in order and end inside the recording", () => {
  assert.equal(WALKTHROUGH_CHAPTERS[0].at, 0);
  for (let i = 1; i < WALKTHROUGH_CHAPTERS.length; i++) assert.ok(WALKTHROUGH_CHAPTERS[i].at > WALKTHROUGH_CHAPTERS[i - 1].at);
  assert.ok(WALKTHROUGH_CHAPTERS.at(-1).at < WALKTHROUGH.length);
  for (const c of WALKTHROUGH_CHAPTERS) assert.ok(c.title && c.line);
});

test("the playing chapter is the last one that has started", () => {
  const chapters = [{ at: 0 }, { at: 14 }, { at: 30 }];
  assert.equal(chapterAt(0, chapters), 0);
  assert.equal(chapterAt(13.9, chapters), 0);
  assert.equal(chapterAt(14, chapters), 1);
  assert.equal(chapterAt(29.99, chapters), 1);
  assert.equal(chapterAt(30, chapters), 2);
  assert.equal(chapterAt(999, chapters), 2);
  assert.equal(chapterAt(-5, chapters), 0);
});

test("the clock reads m:ss", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(14), "0:14");
  assert.equal(clock(72.9), "1:12");
  assert.equal(clock(90), "1:30");
  assert.equal(clock(-3), "0:00");
});

test("the player never offers to play while the recording is missing", () => {
  const src = readFileSync(new URL("../components/LandingWalkthrough.tsx", import.meta.url), "utf8");
  // The control is disabled by the flag, and the chapters are buttons only when there is something to jump in.
  assert.match(src, /disabled=\{!WALKTHROUGH_READY\}/);
  assert.match(src, /WALKTHROUGH_READY \? \(\s*<button/);
  // The recording has a voice, so it must never start by itself, and it carries its words as captions.
  assert.doesNotMatch(src, /autoPlay/);
  assert.doesNotMatch(src, /\bmuted\b/);
  assert.match(src, /<track kind="captions"/);
});

test("a signed-out visitor can fetch the recording: the gate leaves public/landing alone", () => {
  const proxy = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");
  const matcher = proxy.match(/"(\/\(\(\?!.*)",/)[1].replaceAll("\\\\", "\\");
  const gated = (path) => new RegExp("^" + matcher + "$").test(path);
  for (const file of [WALKTHROUGH.webm, WALKTHROUGH.mp4, WALKTHROUGH.captions, WALKTHROUGH.poster]) assert.equal(gated(file), false, file);
  // The pages themselves are still gated, and so is anything that merely starts like the folder.
  assert.equal(gated("/home"), true);
  assert.equal(gated("/landingpage"), true);
});

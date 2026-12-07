import { strict as assert } from "node:assert";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import {
  WALKTHROUGH,
  WALKTHROUGH_PARTS,
  WALKTHROUGH_PHONE_BELOW,
  WALKTHROUGH_READY,
  chapterAt,
  chaptersOf,
  clock,
} from "./landing-walkthrough.ts";

const inPublic = (path) => existsSync(new URL(`../public${path}`, import.meta.url));
const CUTS = Object.entries(WALKTHROUGH);

test("there are two cuts, one for a phone and one for anything wider", () => {
  assert.deepEqual(Object.keys(WALKTHROUGH).sort(), ["desktop", "phone"]);
  // The two never share a file: a phone must not be handed the wide recording under another name.
  const files = CUTS.flatMap(([, cut]) => [cut.webm, cut.mp4, cut.poster, cut.captions]);
  assert.equal(new Set(files).size, files.length);
});

test("the walkthrough is switched on exactly when every cut's files are there", () => {
  for (const [name, cut] of CUTS) {
    const files = [cut.webm, cut.mp4, cut.poster, cut.captions].map(inPublic);
    if (WALKTHROUGH_READY) {
      // On with a file missing is a play button that plays nothing, or a voice with no captions.
      assert.deepEqual(files, [true, true, true, true], name);
    } else {
      // A recording that is in the repo and not switched on is a file nobody turned on.
      assert.equal(files[0] || files[1], false, name);
    }
  }
});

test("in each cut the chapters start at 0, run in order and end inside the recording", () => {
  for (const [name, cut] of CUTS) {
    assert.equal(cut.starts.length, WALKTHROUGH_PARTS.length, name);
    assert.equal(cut.starts[0], 0, name);
    for (let i = 1; i < cut.starts.length; i++) assert.ok(cut.starts[i] > cut.starts[i - 1], name);
    assert.ok(cut.starts.at(-1) < cut.length, name);
    const chapters = chaptersOf(cut);
    assert.deepEqual(chapters.map((c) => c.at), [...cut.starts]);
    assert.deepEqual(chapters.map((c) => c.title), WALKTHROUGH_PARTS.map((p) => p.title));
  }
  for (const part of WALKTHROUGH_PARTS) assert.ok(part.title && part.line);
});

test("a cut's captions are a WebVTT file whose cues end inside the recording", () => {
  if (!WALKTHROUGH_READY) return;
  for (const [name, cut] of CUTS) {
    const vtt = readFileSync(new URL(`../public${cut.captions}`, import.meta.url), "utf8");
    assert.match(vtt, /^WEBVTT/);
    const ends = [...vtt.matchAll(/--> (\d\d):(\d\d):(\d\d\.\d+)/g)].map((m) => Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
    assert.ok(ends.length >= WALKTHROUGH_PARTS.length, name);
    assert.ok(Math.max(...ends) <= cut.length + 1, `${name}: a caption runs past the end`);
  }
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

test("the player never plays what is not there, never starts by itself, and picks the cut by the screen", () => {
  const src = readFileSync(new URL("../components/LandingWalkthrough.tsx", import.meta.url), "utf8");
  // The control is disabled by the flag, and the chapters are buttons only when there is something to jump in.
  assert.match(src, /disabled=\{!WALKTHROUGH_READY\}/);
  assert.match(src, /WALKTHROUGH_READY \? \(\s*<button/);
  // The recording has a voice, so it must never start by itself, and it carries its words as captions.
  assert.doesNotMatch(src, /autoPlay/);
  assert.doesNotMatch(src, /\bmuted\b/);
  assert.match(src, /<track kind="captions" src=\{cut\.captions\}/);
  // One width decides the cut, and it is the width at which the box turns upright (Tailwind's sm).
  assert.equal(WALKTHROUGH_PHONE_BELOW, 640);
  assert.match(src, /max-width: \$\{WALKTHROUGH_PHONE_BELOW - 1\}px/);
  assert.match(src, /phone \? WALKTHROUGH\.phone : WALKTHROUGH\.desktop/);
  assert.match(src, /key=\{phone \? "phone" : "desktop"\}/);
  // The scroll reveal sits outside the swapped player, or a phone's player would stay hidden for ever (it did, 7 Dec 2026).
  assert.equal((src.match(/data-reveal=/g) || []).length, 1);
  assert.ok(src.indexOf('data-reveal="rise"') < src.indexOf("<Player key="));
  // Nothing is fetched before play: no preload, and the stills are lazy.
  assert.match(src, /preload="none"/);
  assert.equal((src.match(/loading="lazy"/g) || []).length, 2);
});

test("a signed-out visitor can fetch the recording: the gate leaves public/landing alone", () => {
  const proxy = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");
  const matcher = proxy.match(/"(\/\(\(\?!.*)",/)[1].replaceAll("\\\\", "\\");
  const gated = (path) => new RegExp("^" + matcher + "$").test(path);
  for (const [, cut] of CUTS) for (const file of [cut.webm, cut.mp4, cut.captions, cut.poster]) assert.equal(gated(file), false, file);
  // The pages themselves are still gated, and so is anything that merely starts like the folder.
  assert.equal(gated("/home"), true);
  assert.equal(gated("/landingpage"), true);
});

/**
 * The Chapters tab did not update itself (Sam, 9 Nov 2026). The page is rendered once on the server; a transcript lands first and its
 * chapters seconds later, so a reader who opened the source in between was shown the words, an empty Chapters tab that said Grasp
 * "couldn't divide" the audio, and nothing more until they reloaded.
 *
 * Every test here FAILS on that behaviour: it either asks for a pending state the old reader did not have, or drives the real watcher
 * through the sequence the old page never heard.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaReader } from "./MediaReader.tsx";
import { mediaReaderCopy } from "../lib/media-reader-copy.ts";
import { createRowWatcher } from "../lib/row-watcher.ts";
import { createRefreshOnce, isTranscriptPending, isTranscriptSettled, shouldRefreshForRow } from "../lib/transcript-live.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const SEGMENTS = [{ id: 0, text: "A line that was said.", start_ms: 0, end_ms: 4000 }];
const render = (props) => text(renderToStaticMarkup(createElement(MediaReader, { audioUrl: null, durationMs: 4000, noun: "audio", ...props })));
const words = mediaReaderCopy("audio");

test("while the work is going, an empty Chapters tab says NOT YET, and never that Grasp couldn't", () => {
  const html = render({ segments: SEGMENTS, chapters: null, pending: true });
  assert.ok(html.includes(words.chaptersPending), html);
  assert.ok(!html.includes(words.chaptersEmpty), "the old reader said it could not divide the audio, about a step that had not finished");
  assert.ok(!/couldn't/.test(html));
});

test("while the transcript itself is not there yet, BOTH tabs say not yet, and never 'there is no transcript'", () => {
  const chapters = render({ segments: [], chapters: null, pending: true });
  assert.ok(chapters.includes(words.transcriptPending), chapters);
  assert.ok(!chapters.includes(words.chaptersEmpty) && !chapters.includes(words.noTranscript));
});

test("the Transcripts tab says not yet while the words are on their way, and 'no transcript' only when the work is over", () => {
  const waiting = render({ segments: [], chapters: null, pending: true, initialTab: "transcripts" });
  assert.ok(waiting.includes(words.transcriptPending), waiting);
  assert.ok(!waiting.includes(words.noTranscript), "the old reader said there was no transcript, about words that were still being written");
  assert.ok(render({ segments: [], chapters: null, pending: false, initialTab: "transcripts" }).includes(words.noTranscript));
  assert.ok(render({ segments: SEGMENTS, chapters: null, pending: true, initialTab: "transcripts" }).includes("A line that was said."), "words that exist are shown");
});

test("once the work is over the honest 'could not' lines are exactly what they were, and chapters that exist are shown whatever pending says", () => {
  assert.ok(render({ segments: SEGMENTS, chapters: null }).includes(words.chaptersEmpty), "a finished source with no chapters says so");
  // CHANGED ON PURPOSE (10 Nov 2026): `[]` is the run's "asked, and found nothing worth dividing" (a judgement), and no longer reads as a failure; only
  // null (none written) keeps the 'could not' words. `components/ChaptersEmpty.test.mjs` pins both.
  assert.ok(render({ segments: SEGMENTS, chapters: [], pending: false }).includes(words.chaptersNone));
  assert.ok(!render({ segments: SEGMENTS, chapters: [], pending: false }).includes(words.chaptersEmpty));
  const shown = render({ segments: SEGMENTS, chapters: [{ title: "Why proof matters", start_ms: 0, end_ms: 4000, description: "What it covers." }], pending: true });
  assert.ok(shown.includes("Why proof matters") && !shown.includes(words.chaptersPending), "a chapter that arrived is shown, not hidden behind a waiting line");
});

test("the pending lines carry the source's own noun and promise nothing the page cannot do", () => {
  for (const noun of ["audio", "video", "recording"]) {
    const w = mediaReaderCopy(noun);
    assert.ok(w.chaptersPending.includes(noun) && w.transcriptPending.includes(noun));
    for (const line of [w.chaptersPending, w.transcriptPending]) assert.ok(!/page|document|processing/i.test(line), line);
  }
});

test("a transcript is pending while its row says so, and a source with no row is pending exactly when the source is", () => {
  assert.equal(isTranscriptPending("processing", "processing"), true);
  assert.equal(isTranscriptPending("pending", "pending"), true);
  assert.equal(isTranscriptPending("ready", "ready"), false);
  assert.equal(isTranscriptPending("failed", "failed"), false);
  assert.equal(isTranscriptPending("paused", "processing"), false, "a pause is the reader's to resume, not a wait the page can end");
  assert.equal(isTranscriptPending(null, "pending"), true, "no row yet on a source that is waiting to start");
  assert.equal(isTranscriptPending(undefined, "processing"), true);
  assert.equal(isTranscriptPending(null, "ready"), false, "no row on a finished source is a source with nothing, not a wait");
  assert.equal(isTranscriptPending(null, null), false);
});

test("a row ends the wait only when it will not change by itself, and the page is fetched again ONCE", () => {
  for (const s of ["ready", "failed", "paused"]) assert.equal(isTranscriptSettled(s), true, s);
  for (const s of ["pending", "processing"]) assert.equal(isTranscriptSettled(s), false, s);
  assert.equal(shouldRefreshForRow("ready", false), true);
  assert.equal(shouldRefreshForRow("ready", true), false);
  assert.equal(shouldRefreshForRow("processing", false), false);
});

const tick = () => new Promise((r) => setImmediate(r));

test("THE SEQUENCE: opened on a transcript that is still being made, the page is fetched again when it finishes, without a reload", async () => {
  // The real watcher, the real decision, a fake channel and a fake clock: what the page did not do.
  const refreshes = [];
  const once = createRefreshOnce(() => refreshes.push("refresh"));
  let row = { status: "processing" };
  let deliver = () => {};
  let onSubscribed = () => {};
  const timers = new Set();
  const watcher = createRowWatcher({
    pollMs: 4000,
    isTerminal: (r) => isTranscriptSettled(r.status),
    onRow: once.onRow,
    fetchRow: async () => row,
    subscribe: (d, s) => { deliver = d; onSubscribed = s; return () => {}; },
    every: (fn) => { const t = { fn }; timers.add(t); return () => timers.delete(t); },
  });
  watcher.open();
  await onSubscribed();
  assert.deepEqual(refreshes, [], "still being made: nothing to fetch yet");
  // The transcript is saved and the chapters are being written: the row is still processing.
  deliver({ status: "processing" });
  assert.deepEqual(refreshes, []);
  // The chapters are written and the run finishes: the event, and then a poll that delivers the very same row.
  row = { status: "ready" };
  deliver({ status: "ready" });
  assert.deepEqual(refreshes, ["refresh"], "the page is asked for again as soon as the row says ready");
  watcher.refresh();
  await tick();
  assert.deepEqual(refreshes, ["refresh"], "and once: the same settled row delivered again does not fetch the page twice");
  watcher.close();
});

test("with no event at all (a dropped socket) the poll still ends the wait", async () => {
  const refreshes = [];
  const once = createRefreshOnce(() => refreshes.push(1));
  let row = { status: "processing" };
  let onSubscribed = () => {};
  const timers = new Set();
  const watcher = createRowWatcher({
    pollMs: 4000,
    isTerminal: (r) => isTranscriptSettled(r.status),
    onRow: once.onRow,
    fetchRow: async () => row,
    subscribe: (_d, s) => { onSubscribed = s; return () => {}; },
    every: (fn) => { const t = { fn }; timers.add(t); return () => timers.delete(t); },
  });
  watcher.open();
  await onSubscribed();
  row = { status: "ready" };
  for (const t of [...timers]) t.fn();
  await tick();
  assert.deepEqual(refreshes, [1]);
});

test("a second wait on the same component gets its own refresh", () => {
  const refreshes = [];
  const once = createRefreshOnce(() => refreshes.push(1));
  once.onRow({ status: "ready" });
  once.onRow({ status: "ready" });
  once.reset();
  once.onRow({ status: "ready" });
  assert.equal(refreshes.length, 2);
});

test("the page hands the reader its pending state and its row, and the reader watches the TRANSCRIPT row of THIS source, and only while it is waiting", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  // this is not this one: CHANGED ON PURPOSE (11 Nov 2026, "too short" is not a failure): the transcript is read WITH its run's chapters outcome, embedded
  // through the foreign key, so the page can tell the three empty-Chapters reasons apart without another round trip.
  assert.match(page, /select\("segments, chapters, status, generation_runs\(chapters_outcome\)"\)/, "the row's status and its run's chapters outcome are read in the same round trip");
  assert.match(page, /<MediaReaderLive[\s\S]*?sourceId=\{source\.id\}[\s\S]*?pending=\{isTranscriptPending\(transcript\?\.status, source\.status\)\}/);
  const live = read("./MediaReaderLive.tsx");
  assert.match(live, /table: "transcripts"/);
  assert.match(live, /filter: `source_id=eq\.\$\{sourceId\}`/);
  assert.match(live, /enabled: pending/, "a finished transcript is not watched");
  assert.match(live, /router\.refresh\(\)/, "one request to the server, not a second copy of the page's logic in the browser");
  assert.match(live, /onRow: refreshOnce\.onRow/);
  assert.match(read("../app/(app)/sources/[id]/page.tsx"), /<MediaReaderLive/);
  assert.ok(!/<MediaReader\b(?!Live)/.test(page.replace(/import[^\n]*\n/g, "")), "the page no longer renders the reader without the wire");
});

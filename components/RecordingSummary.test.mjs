/**
 * A summary of a recording, as the reader sees it.
 *
 * The standing rule: a reader never sees a page number for a recording. These render the real components and fail if
 * a page chip, a page count or the word "page" can reach the screen for an audio source, and check that the time chip
 * is wired to the player.
 */
import { strict as assert } from "node:assert";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CitationChip } from "./CitationChip.tsx";
import { RecordingPartialNotice } from "./RecordingPartialNotice.tsx";
import { mediaPartialTitle, summaryStillWriting, summarySubtitle } from "../lib/summary-copy.ts";
import { SourceHistory } from "./SourceHistory.tsx";
import { chipFor, coveredPages } from "../lib/summary-cite.ts";
import { SOURCE_SEEK_EVENT } from "../lib/source-view.ts";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const render = (el) => renderToStaticMarkup(el);
const TIME = { start_ms: 240_000, end_ms: 360_000 };

test("a recording's section gets a time chip that names its moment, never the word page", () => {
  const html = render(createElement(CitationChip, { cite: TIME, timed: true }));
  assert.match(html, /4:00–6:00/);
  assert.match(html, /aria-label="Play from 4:00"/);
  assert.ok(!/page/i.test(html));
});

test("a page cite on a recording earns NO chip: a page number cannot reach the screen for audio", () => {
  assert.equal(render(createElement(CitationChip, { cite: { page: 3 }, timed: true })), "");
  assert.equal(chipFor({ page: 3 }, true), null);
  assert.equal(chipFor({ page: 3, start_ms: 0, end_ms: 5 }, true) !== null && chipFor({ page: 3 }, true), null);
});

test("a document is unchanged: a page cite is a page chip, and a time cite earns nothing", () => {
  const html = render(createElement(CitationChip, { cite: { page: 7 }, timed: false }));
  assert.match(html, /Page 7/);
  assert.equal(render(createElement(CitationChip, { cite: TIME, timed: false })), "");
  assert.deepEqual(coveredPages([{ cite: { page: 2 } }, { cite: TIME }, { cite: { page: 5 } }]), [2, 5], "a time cite is never counted as a page");
});

test("a recording's partial notice names no count, no range and no page, and still offers a retry where one can work", () => {
  const html = (code) => render(createElement(RecordingPartialNotice, { media: "audio", errorCode: code, onRetry: () => {} }));
  for (const code of ["pages_not_summarised", "pages_without_content", "incomplete_coverage", "generation_rate_limited", "no_credit", null]) {
    const h = html(code);
    assert.ok(!/page/i.test(h), `${code}: ${h}`);
    assert.ok(!/\bof \d+\b|Missing:/.test(h), `${code}: no count or range`);
    assert.ok(h.includes(mediaPartialTitle("audio")));
  }
  assert.match(html("pages_not_summarised"), /Try again/);
  assert.ok(!/Try again/.test(html("pages_without_content")), "nothing a retry could change");
  assert.ok(!/Try again/.test(html("no_credit")));
});

test("a recording's history row counts no pages, finished or partial", () => {
  const row = (status, recording) =>
    render(createElement(SourceHistory, {
      pageCount: recording ? null : 20, media: recording ? "audio" : null, onOpenSummary: () => {}, onStartTool: () => {}, tool: "summary",
      state: { status, errorCode: null, errorMessage: null, overview: "x", sections: [{ heading: "h", body: "b", cite: recording ? TIME : { page: 1 } }], updatedAt: new Date().toISOString(), progressDone: 0, progressTotal: 0, phase: null, phasePages: [] },
    }));
  assert.match(row("partial", true), /Covers part of the audio/);
  assert.ok(!/page/i.test(row("partial", true).replace(/Pages? ·|stage/gi, "")), row("partial", true));
  assert.ok(!/pages/i.test(row("ready", true)));
  assert.match(row("partial", false), /Covers 1 of 20 pages/, "a document's row is unchanged");
});

test("the panel reaches no page for a recording by any other road: one page chip, in one place, and no cite.page", () => {
  const panel = read("./SummaryPanel.tsx");
  assert.equal((panel.match(/<PageChip\b/g) ?? []).length, 0, "the panel renders no page chip of its own");
  assert.equal((read("./CitationChip.tsx").match(/<PageChip\b/g) ?? []).length, 1, "the page chip is rendered only by CitationChip");
  assert.match(panel, /if \(media\) return <RecordingPartialNotice/, "timed media's partial notice is the page-free one");
  assert.ok(!/\.cite\.page/.test(panel), "no code reads a section's page directly");
  assert.ok(!/\.cite\.page/.test(read("./SourceHistory.tsx")));
// CHANGED ON PURPOSE (10 Nov 2026): with a range picked the copy says "that part", so these functions take a `part` flag (false by default: every
  // existing string is unchanged) and the picker takes the range.
  // CHANGED ON PURPOSE (13 Nov 2026, pasted text): the subtitle passes through the unit words (`w`), which is the identity for everything but a pasted text.
  assert.match(panel, /subtitle=\{w\(summarySubtitle\(media, hasPart\(topics\)\)\)\}/);
  assert.ok(!/page/i.test(summarySubtitle("audio") + summaryStillWriting("audio") + mediaPartialTitle("audio")));
});

test("tapping a time chip reaches the player: the chip dispatches the seek event the reader listens for", () => {
  assert.match(read("./TimeRangeChip.tsx"), /seekSourceTime\(startMs\)/);
  assert.match(read("../lib/source-view.ts"), new RegExp(`CustomEvent\\(SOURCE_SEEK_EVENT, \\{ detail: \\{ ms \\} \\}\\)`));
  const reader = read("./MediaReader.tsx");
  assert.match(reader, /addEventListener\(SOURCE_SEEK_EVENT/);
  assert.match(reader, /seek\(ms\)/, "the reader's own seek, the one the transcript chips use");
  assert.match(read("./SourceBody.tsx"), /addEventListener\(SOURCE_SEEK_EVENT, onPage\)/, "on a phone the sheet drops");
  assert.equal(SOURCE_SEEK_EVENT, "grasp:source-seek");
});

/**
 * Pasted text (13 Nov 2026) in the UI: a pasted source has PARTS, so no page number or page word ever reaches its reader. The sweep renders the REAL
 * components inside the unit provider (`SourceBody` provides it for the reader and the panel) and fails on any "page" left, and the same components
 * outside the provider are shown to still say "page", so a document is untouched.
 */
import { strict as assert } from "node:assert";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceUnitProvider } from "./SourceUnit.tsx";
import { PageChip } from "./PageChip.tsx";
import { GetStarted } from "./GetStarted.tsx";
import { SourceHistory } from "./SourceHistory.tsx";
import { PartialNotice } from "./SummaryPanel.tsx";
import { QuizSetup } from "./QuizSetup.tsx";
import { FlashcardSetup } from "./FlashcardSetup.tsx";
import { FlashcardDeckHome } from "./FlashcardDeckHome.tsx";
import { FlashcardAllCards } from "./FlashcardAllCards.tsx";
import { SourceBody } from "./SourceBody.tsx";
import { workingCopy } from "../lib/upload-status.ts";
import { SUMMARY_ART, QUIZ_ART, FLASHCARDS_ART } from "../lib/start-art.ts";
import { summarySubtitle, summaryFailures } from "../lib/summary-copy.ts";
import { quizSubtitle } from "../lib/quiz-setup.ts";
import { flashcardSetupCopy } from "../lib/flashcard-setup.ts";
import { topicOptions } from "../lib/generation-setup.ts";
import {
  CITE_HIGHLIGHT_MS, highlightSourcePart, scrollToSourcePage, sourcePageId,
} from "../lib/source-view.ts";
import { CITE_HIGHLIGHT } from "../lib/highlight.ts";

const visible = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const asText = (el) => visible(renderToStaticMarkup(createElement(SourceUnitProvider, { parts: true }, el)));
const asDocument = (el) => visible(renderToStaticMarkup(el));
const PAGE = /\bpages?\b/i;
// "leave the page" is the browser's page, not one of the source's.
const noPages = (s) => !PAGE.test(s.replace(/leave the page/gi, ""));

const summaryState = (status, errorCode = null) => ({
  status, errorCode, errorMessage: null, overview: "x",
  sections: [{ heading: "h", body: "b", cite: { page: 2 } }, { heading: "h", body: "b", cite: { page: 5 } }],
  updatedAt: new Date().toISOString(), progressDone: 0, progressTotal: 0, phase: null, phasePages: [],
});

const card = (i) => ({
  id: `c${i}`, position: i, question: "q?", answer: "a", explanation: "e", page: i, time: null, evidence: [{ text: "the quoted sentence" }],
  reps: 0, isNew: true, dueAt: null, lastRating: null, state: null,
});

/** Everything a reader of a pasted source can be shown that is built from page wording, through the real components. */
function everything(wrap) {
  const out = [];
  const add = (...xs) => out.push(...xs.flat(Infinity).filter((x) => typeof x === "string"));
  add(wrap(createElement(PageChip, { page: 3 })));
  for (const [heading, subtitle, art] of [
    ["Generate Summary", summarySubtitle(null), SUMMARY_ART],
    ["Generate Quiz", quizSubtitle(null), QUIZ_ART],
    ["Generate Flashcards", flashcardSetupCopy(null).subtitle, FLASHCARDS_ART],
  ]) add(wrap(createElement(GetStarted, { art, heading, subtitle, cta: "Get Started" })));
  for (const status of ["partial", "ready", "processing", "failed"]) {
    add(wrap(createElement(SourceHistory, {
      tool: "summary", pageCount: 9, state: summaryState(status), onOpenSummary: () => {}, onStartTool: () => {},
    })));
  }
  for (const code of [null, "pages_not_summarised", "pages_without_content", "incomplete_coverage", "generation_rate_limited"]) {
    add(wrap(createElement(PartialNotice, { pages: [1, 2, 3, 6, 9], total: 9, errorCode: code, onRetry: () => {} })));
    add(wrap(createElement(PartialNotice, { pages: [1, 2], total: null, errorCode: code, onRetry: () => {} })));
  }
  add(wrap(createElement(QuizSetup, {
    topics: topicOptions([], null), replaces: true, loadCapacity: async () => ({ ok: true, capacity: 8 }), onGenerate: async () => ({ ok: true }),
  })));
  add(wrap(createElement(FlashcardSetup, {
    topics: topicOptions([], null), replaces: true, loadCapacity: async () => ({ ok: true, capacity: 8 }), onGenerate: async () => ({ ok: true }),
  })));
  const sum = { inDeck: 10, dueToday: 4, newCount: 2, learningCount: 3, knownCount: 5, dueTomorrow: 2, nextDueDate: "2027-02-01", nextDueCount: 3, oldestOverdueDays: 0 };
  for (const [summary, hasSessions] of [[null, false], [sum, false], [sum, true], [{ ...sum, dueToday: 0 }, true]]) {
    add(wrap(createElement(FlashcardDeckHome, { summary, hasSessions, today: "2026-11-13" })));
  }
  add(wrap(createElement(FlashcardAllCards, { cards: [card(1), card(2), card(3)], now: Date.now(), tz: "UTC" })));
  for (const f of Object.values(summaryFailures(null))) add(f.title, f.body);
  return out;
}

test("pasted text: no sentence a reader can be shown says page or pages, anywhere the panel or the reader renders", () => {
  const strings = everything(asText);
  assert.ok(strings.length > 25, `the sweep collected ${strings.length} strings`);
  // The raw lib sentences are checked after the words step the components apply, which is what a reader gets.
  const leaks = strings.filter((s) => !noPages(s));
  // summaryFailures() is raw lib text, not rendered; the panel passes it through `w()` (pinned below), so those are not leaks.
  const raw = new Set(Object.values(summaryFailures(null)).flatMap((f) => [f.title, f.body]));
  assert.deepEqual(leaks.filter((s) => !raw.has(s)), []);
});

test("the same components outside a pasted source still say page: a document is untouched", () => {
  const strings = everything(asDocument);
  assert.ok(strings.some((s) => /\bPage 3\b/.test(s)), "the chip");
  assert.ok(strings.some((s) => /pages/i.test(s) && /covers/i.test(s)), "the summary notice");
  assert.ok(strings.some((s) => /showing the page it came from/.test(s)), "a subtitle");
});

test("a citation chip into pasted text reads Part N, and Page N for a document", () => {
  assert.match(asText(createElement(PageChip, { page: 3 })), /Part\s+3/);
  assert.match(asDocument(createElement(PageChip, { page: 3 })), /Page\s+3/);
});

test("the reader labels each place Part N for pasted text, and Page N for a document", () => {
  const pages = [{ page: 1, text: "First paragraph of the first part." }, { page: 2, text: "Second part, with its own words." }];
  const render = (pasted) => visible(renderToStaticMarkup(createElement(SourceBody, {
    title: "T", pageCount: 2, pdfUrl: null, pages, outline: [], summary: null, initialMade: [], initialView: "text", numberedParts: pasted,
  })));
  const html = (pasted) => renderToStaticMarkup(createElement(SourceBody, {
    title: "T", pageCount: 2, pdfUrl: null, pages, outline: [], summary: null, initialMade: [], initialView: "text", numberedParts: pasted,
  }));
  assert.match(render(true), /Part 1/);
  assert.match(render(true), /Part 2/);
  assert.ok(noPages(render(true).replace(/Go to page|Read this source aloud/g, "")), "no page word anywhere in the reader for pasted text");
  assert.match(render(false), /Page 1/);
  assert.ok(html(true).includes('id="text-page-2"'), "a part is reached by the same id a page is");
});

test("every component that says a page word for a document routes it through the unit words (source pins)", () => {
  const pins = {
    "SummaryPanel.tsx": [/useUnitWords/, /w\(failure\.body\)/, /w\(summarySubtitle/, /w\(reason\)/],
    "SourceHistory.tsx": [/w\(summaryMeta\(state, pageCount, media\)\)/],
    "GetStarted.tsx": [/w\(subtitle\)/, /w\(heading\)/],
    "FlashcardAllCards.tsx": [/w\(allCardsLineFor\(media\)\)/],
    "FlashcardDeckHome.tsx": [/w\(deckLine/, /w\(subtitle\)/],
    "FlashcardSetup.tsx": [/w\(COPY\.subtitle\)/],
    "QuizSetup.tsx": [/w\(quizSubtitle\(media, part\)\)/],
    "PageChip.tsx": [/useIsTextSource/, /highlightSourcePart/],
    "SourceBody.tsx": [/SourceUnitProvider parts=\{Boolean\(props\.numberedParts\)\}/, /numberedParts \? "Part" : "Page"/],
  };
  for (const [file, res] of Object.entries(pins)) {
    const src = fs.readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
    for (const re of res) assert.match(src, re, `${file}: ${re}`);
  }
});

/* ------------------------------------------------------- the chip takes the reader there and marks the passage */

function fakeBrowser() {
  const registry = new Map();
  const calls = { scrolled: [], dispatched: [], painted: [] };
  const hosts = {}, labels = {};
  const host = (page) => (hosts[page] = {
    offsetParent: {}, scrollIntoView: (o) => calls.scrolled.push([page, o]),
    querySelector: (q) => (q === "[data-page-label]" ? (labels[page] ??= { label: page }) : null),
  });
  const els = { [sourcePageId("text", 2)]: host(2), [sourcePageId("text", 3)]: host(3) };
  globalThis.document = {
    getElementById: (id) => els[id] ?? null,
    createRange: () => ({ selectNodeContents(n) { this.node = n; }, setStartAfter(n) { this.after = n; } }),
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    dispatchEvent: (e) => calls.dispatched.push(e.detail),
  };
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  globalThis.CSS = { highlights: registry };
  globalThis.Highlight = class { constructor(...ranges) { this.ranges = ranges; calls.painted.push(ranges); } };
  return { registry, calls, hosts, labels };
}
const restore = () => { for (const k of ["document", "window", "CustomEvent", "CSS", "Highlight"]) delete globalThis[k]; };

test("a Part chip scrolls to the right part and marks exactly that part's text, for a moment", async (t) => {
  const env = fakeBrowser();
  t.after(restore);
  assert.equal(scrollToSourcePage(3), true);
  assert.deepEqual(env.calls.scrolled.map((s) => s[0]), [3], "the part asked for, not its neighbour");
  assert.deepEqual(env.calls.dispatched, [{ page: 3 }], "the sheet is told to drop");
  assert.equal(highlightSourcePart(3), true);
  const mark = env.registry.get(CITE_HIGHLIGHT);
  assert.ok(mark, "the passage is marked");
  assert.equal(mark.ranges.length, 1);
  assert.equal(mark.ranges[0].node, env.hosts[3], "the part that was asked for");
  assert.equal(mark.ranges[0].after, env.labels[3], "starting after its label, so the label is not marked");
  assert.equal(mark.priority, 0, "below search and read aloud");
  await new Promise((r) => setTimeout(r, CITE_HIGHLIGHT_MS + 100));
  assert.equal(env.registry.has(CITE_HIGHLIGHT), false, "it clears itself");
});

test("a second chip moves the mark and the timer: the first one's timeout does not clear the second", async (t) => {
  const env = fakeBrowser();
  t.after(restore);
  highlightSourcePart(2);
  await new Promise((r) => setTimeout(r, CITE_HIGHLIGHT_MS - 500));
  highlightSourcePart(3);
  await new Promise((r) => setTimeout(r, 700));
  assert.ok(env.registry.has(CITE_HIGHLIGHT), "still marked: the earlier timer was replaced");
  await new Promise((r) => setTimeout(r, CITE_HIGHLIGHT_MS));
  assert.equal(env.registry.has(CITE_HIGHLIGHT), false);
});

test("a part that is not on screen, or a browser with no highlight API, marks nothing and does not throw", (t) => {
  const env = fakeBrowser();
  t.after(restore);
  assert.equal(highlightSourcePart(9), false);
  delete globalThis.Highlight;
  assert.equal(highlightSourcePart(3), false);
  assert.equal(env.registry.size, 0);
});

test("the chip marks only for pasted text; a document's chip scrolls and marks nothing (source pin)", () => {
  const src = fs.readFileSync(new URL("./PageChip.tsx", import.meta.url), "utf8");
  assert.match(src, /if \(parts\) highlightSourcePart\(page\)/);
  assert.match(src, /scrollToSourcePage\(page\)/);
});

/* ----------------------------------------------------------- the door: the screen, the action, the page */

test("the Paste text pill starts ingestion for text, never extraction, and watches no transcript for it (source pins)", () => {
  const du = fs.readFileSync(new URL("./DocumentUpload.tsx", import.meta.url), "utf8");
  assert.match(du, /kind === "text" \? await startTextIngest\(sourceId\)/);
  assert.match(du, /kind !== "document" && kind !== "text"/, "no transcript is watched for a text");
  // CHANGED ON PURPOSE (22 Nov 2026): the ticket is made by a held `makeTicket` (so Try again reuses the row), from the same title and the same count.
  assert.match(du, /createTextUpload\(fallbackTitle\(new Date\(\)\), text\.length\)/, "the title is the honest fallback, the count is of the tidied text");
  assert.match(du, /if \(!state\.canAdd \|\| state\.text === null\) return;/, "nothing is added that cannot be");
  assert.match(du, /setKind\("text"\);\s+const h: Held = \{/, "the paste is held and sent through the one document path, which sets uploading");
  assert.match(du, /disabled=\{!paste\.canAdd\}|PasteText value=\{pasted\}/);
  const box = fs.readFileSync(new URL("./PasteText.tsx", import.meta.url), "utf8");
  assert.match(box, /disabled=\{!paste\.canAdd\}/, "Add text is off until the text can be added");
  assert.match(box, /bg-bg-weak-50/, "the box is on bg/weak-50 (the 7 Oct ruling), not the frame's white");
  assert.ok(!/border-stroke|border /.test(box.replace(/border-transparent/g, "")), "and has no border");
  // CHANGED ON PURPOSE (14 Nov 2026, Sam): Add text is the DARK primary button, like Browse files; New source is the one orange button (the 7 Oct rule).
  assert.match(box, /<Button variant="primary" disabled=\{!paste\.canAdd\}/, "Add text is the primary variant");
  assert.ok(!/bg-fill-primary|text-on-primary/.test(box.replace(/\/\*[\s\S]*?\*\//g, "")), "and is not orange");
});

test("the server action makes a pasted DOCUMENT with the flag set, refuses a count outside the limits, and stores the text as original.txt (source pins)", () => {
  const a = fs.readFileSync(new URL("../app/(app)/actions.ts", import.meta.url), "utf8");
  const fn = a.slice(a.indexOf("export async function createTextUpload"), a.indexOf("export async function startTextIngest"));
  assert.match(fn, /kind: "document",\s+has_parts: true,/);
  assert.match(fn, /chars > MAX_TEXT_CHARS/);
  assert.match(fn, /chars < MIN_TEXT_CHARS/);
  assert.match(fn, /original\.txt/);
  assert.match(fn, /mime_type: "text\/plain"/);
  assert.match(a, /invoke\("ingest-text"/);
});

test("the source page signs no file for a pasted text and hands the reader the flag (source pins)", () => {
  const p = fs.readFileSync(new URL("../app/(app)/sources/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(p, /created_at, has_parts"/);
  assert.match(p, /!source\.has_parts &&/, "nothing is signed for a pasted text");
  assert.match(p, /source\.kind === "document" && !source\.has_parts \?/, "and no PDF is offered for one");
  assert.match(p, /numberedParts=\{Boolean\(source\.has_parts\)\}/);
});

test("the working screen and the ingest function never say page to a pasted text", () => {
  const fn = fs.readFileSync(new URL("../supabase/functions/ingest-text/index.ts", import.meta.url), "utf8");
  assert.ok(!/\bpages?\b/i.test(fn.replace(/source_pages|page: p\.part|\.\.\/_shared|\/\/.*|\/\*[\s\S]*?\*\//g, "")), "no sentence in ingest-text names a page");
});

test("the two sentences the sweep cannot render pass through the unit words (source pins), and the working screen for text is its own copy", () => {
  const panel = fs.readFileSync(new URL("./SummaryPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /status=\{w\("Reading the pages\.\.\."\)\}/, "the not-ready line");
  assert.match(panel, /\{w\(summaryStalled\(stage, media\)\)\}/, "the stalled notice");
  assert.match(panel, /w\(\s+phaseLine\(\{/, "the line under a summary still being written");
  assert.deepEqual(workingCopy("processing", "text"), { title: "Reading your text", line: "Grasp is reading it through and giving it a name." });
  assert.deepEqual(workingCopy("uploading", "text"), workingCopy("uploading", "document"), "uploading is the same for every kind");
});

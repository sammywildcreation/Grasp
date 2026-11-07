/**
 * What a source is called, to the reader (Sam's ruling, 7 Nov 2026). Grasp's source types are Document, Audio/Video, Record
 * and Link: an UPLOADED file is audio or video, and a RECORDING is made inside Grasp (not built yet). So the word is chosen
 * once, by the source's kind, and an audio source never says "recording", a video never says "audio", a recording never says
 * "audio" or "video", and none of them says "page" or "document".
 *
 * Every sentence a reader can see for timed media is collected here, through the real builders and the real components, and
 * checked for each of the three nouns. A string added later that hard-codes a word fails here, for the kind it is wrong for.
 */
import { strict as assert } from "node:assert";
import fs from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mediaNoun, thingOf, MEDIA_NOUNS } from "../lib/source-noun.ts";
import { partialReasons, PARTIAL_DEFAULT } from "../lib/partial-reasons.ts";
import {
  mediaCovers, mediaPartialTitle, summaryFailures, summaryGenericFailure, summaryOverviewHeading, summaryStalled,
  summaryStillWriting, summarySubtitle, summaryUnreadable,
} from "../lib/summary-copy.ts";
import { capacityLine, quizSubtitle, setupCopy } from "../lib/quiz-setup.ts";
import { quizFailedCopy, quizGeneratingCopy } from "../lib/quiz-view.ts";
import { historySubtitle } from "../lib/panel-view.ts";
import { mediaTopics, countOptions, reconcileCount, canGenerate } from "../lib/generation-setup.ts";
import { mediaReaderCopy } from "../lib/media-reader-copy.ts";
import { workingCopy } from "../lib/upload-status.ts";
import { flashcardCapacityLine, flashcardSetupCopy, scopeLabel } from "../lib/flashcard-setup.ts";
import { flashcardsFailedCopy, flashcardsGeneratingCopy } from "../lib/flashcard-view.ts";
import { deckCopy, deckLine, farLine } from "../lib/flashcard-deck.ts";
import { allCardsLineFor } from "../lib/flashcard-review.ts";
import { RecordingPartialNotice } from "./RecordingPartialNotice.tsx";
import { QuizSetup } from "./QuizSetup.tsx";
import { SourceHistory } from "./SourceHistory.tsx";
import { MediaReader } from "./MediaReader.tsx";

const WRONG = { audio: /recording|video/i, video: /recording|audio/i, recording: /audio|video/i };
const visible = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

/** Every sentence for one noun, built by the real code and rendered by the real components. */
function everything(noun) {
  const out = [];
  const add = (...xs) => out.push(...xs.flat(Infinity).filter((x) => typeof x === "string"));
  const failures = summaryFailures(noun);
  add(Object.values(failures).map((f) => [f.title, f.body]));
  const g = summaryGenericFailure(noun);
  add(g.title, g.body);
  add(summaryStalled("reading", noun), summaryStalled("writing", noun), summaryUnreadable(noun), summaryStillWriting(noun));
  add(summaryOverviewHeading(noun), summarySubtitle(noun), mediaPartialTitle(noun), mediaCovers(noun));
  add(Object.values(partialReasons(noun)).map((r) => r.reason), PARTIAL_DEFAULT.reason);
  const sc = setupCopy(noun);
  add(sc.tooShort, sc.supports(1), sc.supports(2), sc.supports(12), sc.capacityFailed, sc.replaces, quizSubtitle(noun));
  for (let c = 0; c <= 25; c++) add(capacityLine(c, noun) ?? []);
  const gc = quizGeneratingCopy(noun), fc = quizFailedCopy(noun);
  add(gc.heading, gc.subtitle, gc.count(1, 5), gc.cancel, gc.stalled, fc.title, fc.body, fc.retry);
  for (const t of ["summary", "quiz", "flashcards"]) add(historySubtitle(t, noun));
  add(mediaTopics(noun).map((t) => t.label));
  add(Object.values(mediaReaderCopy(noun)));
  for (const s of ["uploading", "processing"]) add(Object.values(workingCopy(s, noun)));
  // The flashcards (7 Nov): the same sweep, because a deck persists and its words are read for as long as it lives.
  const fsc = flashcardSetupCopy(noun);
  add(fsc.subtitle, fsc.tooShort, fsc.supports(1), fsc.supports(2), fsc.supports(12), fsc.capacityFailed, fsc.replaces, fsc.heading, fsc.generate);
  for (let c = 0; c <= 25; c++) add(flashcardCapacityLine(c, noun) ?? []);
  const fg = flashcardsGeneratingCopy(noun), ff = flashcardsFailedCopy(noun);
  add(fg.heading, fg.subtitle, fg.count(1, 5), ff.title, ff.body, ff.retry);
  add(Object.values(deckCopy(noun)).map((v) => (typeof v === "string" ? v : Object.values(v))));
  const sum = { inDeck: 10, dueToday: 4, newCount: 2, learningCount: 3, knownCount: 5, dueTomorrow: 2, nextDueDate: "2027-02-01", nextDueCount: 3, oldestOverdueDays: 0 };
  for (const screen of ["first", "ready", "due", "caught"]) add(deckLine(sum, screen, "2026-11-07", noun));
  add(farLine("2027-02-01", "2026-11-07", noun), allCardsLineFor(noun), scopeLabel(mediaTopics(noun)[0], noun));
  // The real components, rendered.
  for (const code of [null, "pages_not_summarised", "pages_without_content", "incomplete_coverage", "generation_rate_limited", "no_credit"]) {
    add(visible(renderToStaticMarkup(createElement(RecordingPartialNotice, { media: noun, errorCode: code, onRetry: () => {} }))));
  }
  add(visible(renderToStaticMarkup(createElement(QuizSetup, {
    topics: mediaTopics(noun), media: noun, replaces: true,
    loadCapacity: async () => ({ ok: true, capacity: 2 }), onGenerate: async () => ({ ok: true }),
  }))));
  for (const status of ["partial", "ready", "processing", "failed"]) {
    add(visible(renderToStaticMarkup(createElement(SourceHistory, {
      tool: "summary", pageCount: null, media: noun, onOpenSummary: () => {}, onStartTool: () => {},
      state: { status, errorCode: null, errorMessage: null, overview: "x", sections: [{ heading: "h", body: "b", cite: { start_ms: 0, end_ms: 1000 } }], updatedAt: new Date().toISOString(), progressDone: 0, progressTotal: 0, phase: null, phasePages: [] },
    }))));
  }
  for (const chapters of [null, []]) {
    add(visible(renderToStaticMarkup(createElement(MediaReader, { audioUrl: null, durationMs: 1000, segments: [], chapters, noun }))));
  }
  return out;
}

test("the noun is chosen by the source's kind, once, and a document has none", () => {
  assert.equal(mediaNoun("audio"), "audio");
  assert.equal(mediaNoun("video"), "video");
  assert.equal(mediaNoun("recording"), "recording");
  for (const k of ["document", "link", "", null, undefined, "Audio", "audio-video"]) assert.equal(mediaNoun(k), null, String(k));
  assert.equal(thingOf(null), "document");
  assert.equal(thingOf("video"), "video");
  assert.deepEqual([...MEDIA_NOUNS], ["audio", "video", "recording"]);
});

test("an audio source never shows the word 'recording' or 'video'; a video never 'recording' or 'audio'; a recording never 'audio' or 'video'", () => {
  for (const noun of MEDIA_NOUNS) {
    const strings = everything(noun);
    assert.ok(strings.length > 60, `${noun}: the sweep collected ${strings.length} strings, so it is checking something`);
    for (const s of strings) {
      assert.ok(!WRONG[noun].test(s.replace(new RegExp(noun, "gi"), "")), `${noun}: ${s}`);
    }
    // And every kind is named by its OWN word somewhere, so a string that says nothing cannot pass for one that says the right thing.
    assert.ok(strings.some((s) => new RegExp(`\\b${noun}\\b`, "i").test(s)), noun);
  }
});

test("no sentence for timed media says page, pages or document", () => {
  for (const noun of MEDIA_NOUNS) {
    // "leave the page" is the browser's page (Sam's drawn line on the generating screen), not a page of a document.
    for (const s of everything(noun)) assert.ok(!/\bpages?\b|\bdocuments?\b/i.test(s.replace("leave the page", "")), `${noun}: ${s}`);
  }
});

test("the scope option keeps one shape: The whole audio / The whole video / The whole recording", () => {
  assert.deepEqual(MEDIA_NOUNS.map((n) => mediaTopics(n)[0].label), ["The whole audio", "The whole video", "The whole recording"]);
});

test("a document keeps every word it had: the strings the sweep moved are unchanged", () => {
  const f = summaryFailures(null);
  assert.equal(f.no_credit.body, "The service that writes summaries has no credit left on its account. Nothing is wrong with your document — it is still here, and generating will work again once the account is topped up.");
  assert.equal(f.generation_rate_limited.body, "The service that writes summaries is busy. Your document is safe — try again in a minute.");
  assert.equal(f.all_citations_rejected.body, "Every section came back citing a part of the document that does not exist, so none of it could be checked. Rather than show you a summary whose page numbers might be wrong, Grasp threw it away.");
  assert.equal(f.no_text.body, "This source has no extracted text yet.");
  assert.equal(summaryGenericFailure(null).body, "The summary could not be generated. Your document is safe.");
  assert.equal(summaryStalled("reading", null), "Reading this document took longer than the processing job is allowed to run, so it was cut off. Larger documents are the usual cause.");
  assert.equal(summaryStalled("writing", null), "Writing the summary took longer than the generation job is allowed to run, so it was cut off. Larger documents are the usual cause.");
  assert.equal(summaryUnreadable(null), "This document could not be read");
  assert.equal(summaryStillWriting(null), "Still reading the document…");
  assert.equal(summaryOverviewHeading(null), "Document Overview");
  assert.equal(summarySubtitle(null), "A summary of this document, with every point linked back to the page it came from.");
  assert.equal(partialReasons(null).no_credit.reason, "Grasp can’t generate summaries right now. This is on our side, not your document. What’s here is saved.");
  assert.equal(quizSubtitle(null), "Questions written from this document, each one showing the page it came from.");
  assert.equal(quizGeneratingCopy(null).subtitle, "Writing one question for each part of the document. This keeps going if you leave the page.");
  assert.equal(quizFailedCopy(null).body, "Something failed on our side — your document is untouched. This usually works on a second try.");
  assert.equal(historySubtitle("quiz"), "This is the quiz made from this document. Making a new one replaces the last.");
  assert.equal(historySubtitle("flashcards"), "This is the flashcards made from this document.");
  assert.deepEqual(workingCopy("processing", "document"), { title: "Reading your document", line: "Grasp is going through it page by page." });
});

test("the working line for audio is Sam's, with the noun by kind (it reads awkwardly: 'A long audio'; flagged)", () => {
  assert.deepEqual(workingCopy("processing", "audio"), { title: "Listening to your audio", line: "Grasp is writing down every word. A long audio takes a few minutes." });
});

test("the history line says the source's own noun for every tool", () => {
  assert.equal(historySubtitle("quiz", "audio"), "This is the quiz made from this audio. Making a new one replaces the last.");
  assert.equal(historySubtitle("summary", "video"), "This is the summary made from this video. Making a new one replaces the last.");
  assert.equal(historySubtitle("flashcards", "recording"), "This is the flashcards made from this recording.");
});

/* ------------------------------------------------------------- a short file offers what it can */

test("media that can carry two questions offers two; none offers refusal; a document keeps the drawn behaviour", () => {
  assert.deepEqual(countOptions(2, true), [{ value: 2, disabled: false }]);
  assert.deepEqual(countOptions(1, true), [{ value: 1, disabled: false }]);
  assert.deepEqual(countOptions(4, true), [{ value: 4, disabled: false }]);
  assert.deepEqual(countOptions(0, true).map((o) => o.disabled), [true, true, true, true], "none: every count is refused");
  assert.deepEqual(countOptions(5, true).map((o) => o.value), [5, 10, 15, 20], "from five the standard counts return");
  assert.deepEqual(countOptions(2), [5, 10, 15, 20].map((value) => ({ value, disabled: true })), "a document is unchanged");
  assert.equal(reconcileCount(5, 2, true), 2);
  assert.equal(reconcileCount(5, 0, true), null);
  assert.equal(reconcileCount(5, 2), null, "a document too short has no count");
  const ready = (capacity) => ({ status: "ready", capacity });
  assert.equal(canGenerate({ count: 2 }, ready(2), false, true), true);
  assert.equal(canGenerate({ count: 2 }, ready(2), false), false, "a document cannot");
  assert.equal(canGenerate({ count: 3 }, ready(2), false, true), false, "more than it can carry");
  assert.equal(canGenerate({ count: 2 }, ready(0), false, true), false);
});

test("the short-file lines: none is 'too short to make a quiz from', a few says how many, and none reads like machinery", () => {
  assert.equal(setupCopy("audio").tooShort, "This audio is too short to make a quiz from. Try one a few minutes long.");
  assert.equal(setupCopy("video").tooShort, "This video is too short to make a quiz from. Try one a few minutes long.");
  assert.equal(capacityLine(0, "audio"), setupCopy("audio").tooShort);
  assert.equal(capacityLine(2, "audio"), "You can make up to 2 questions from this audio.");
  assert.equal(capacityLine(1, "audio"), "You can make 1 question from this audio.");
  assert.equal(capacityLine(12, "audio"), "You can make up to 12 questions from this audio.");
  assert.equal(capacityLine(20, "audio"), null);
  assert.equal(setupCopy("recording").capacityFailed, "We couldn't work out how many questions this recording can make.");
  assert.ok(!/supports/i.test(Object.values(setupCopy("audio")).map((v) => (typeof v === "function" ? v(3) : v)).join(" ")), "no 'supports'");
});

test("the setup form for a short file shows one honest option, in the right singular", () => {
  const html = (capacity) => renderToStaticMarkup(createElement(QuizSetup, {
    topics: mediaTopics("audio"), media: "audio", replaces: false,
    loadCapacity: async () => ({ ok: true, capacity }), onGenerate: async () => ({ ok: true }),
  }));
  // The static render is the loading state; the options come from the same builder the effect feeds.
  assert.ok(html(2).includes("The whole audio"));
  const src = fs.readFileSync(new URL("./QuizSetup.tsx", import.meta.url), "utf8");
  assert.match(src, /countOptions\(capacity\.capacity, media !== null\)/);
  assert.match(src, /reconcileCount\(c \?\? 5, result\.capacity, media !== null\)/);
  assert.match(src, /canGenerate\(form, capacity, busy, media !== null\)/);
  assert.match(src, /o\.value === 1 \? "Question" : "Questions"/);
});

test("the model is told the source's own noun in the two prompts whose words can reach the reader", () => {
  const src = fs.readFileSync(new URL("../supabase/functions/_shared/transcription.ts", import.meta.url), "utf8");
  assert.match(src, /titleSystemPrompt\(noun: string = "audio"\)/);
  assert.match(src, /chaptersSystemPrompt\(noun: string = "audio"(, range\?: ChapterCountRange)?\)/);
  assert.ok(!/You name a recording|You divide a recording/.test(src));
});

test("the noun reaches every screen from the source's own kind, never from a constant", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.match(page, /const noun = mediaNoun\(source\.kind\);/);
  assert.match(page, /<MediaReader[\s\S]*?noun=\{noun \?\? "audio"\}/, "the player is told the source's noun");
  const panel = read("./SummaryPanel.tsx");
  assert.match(panel, /const media = mediaNoun\(sourceKind\);/, "the panel derives it from the kind it was given");
  for (const f of ["./SummaryPanel.tsx", "./QuizPanel.tsx", "./QuizSetup.tsx", "./SourceHistory.tsx", "./MediaReader.tsx", "./RecordingPartialNotice.tsx"]) {
    // No component hard-codes the word for a source: it comes from `source-noun.ts` through `media`/`noun`.
    assert.ok(!/["'`][^"'`\n]*\brecording\b[^"'`\n]*["'`]/i.test(read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), `${f} hard-codes "recording"`);
  }
});

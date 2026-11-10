/**
 * A range scopes generation (10 Nov 2026, trim part two): what the SCREENS say. The scope picker names the stretch when a part is picked,
 * nothing else on the forms claims the whole file while it does, and a source with no range reads exactly as it always did.
 * What the generators DO with the range is proved through the real functions in `_testing/recording-range.test.ts`.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QuizSetup } from "./QuizSetup.tsx";
import { FlashcardSetup } from "./FlashcardSetup.tsx";
import { MediaReader } from "./MediaReader.tsx";
import { hasPart, mediaTopics } from "../lib/generation-setup.ts";
import { capacityLine, quizName, quizSubtitle, setupCopy } from "../lib/quiz-setup.ts";
import { flashcardCapacityLine, flashcardSetupCopy, scopeLabel } from "../lib/flashcard-setup.ts";
import { summaryFailures, summarySubtitle } from "../lib/summary-copy.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const PART = { startMs: 20_000, endMs: 50_000 };
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const load = async () => ({ ok: true, capacity: 10 });
const quizForm = (topics, media = "audio") =>
  text(renderToStaticMarkup(createElement(QuizSetup, { topics, media, replaces: false, loadCapacity: load, onGenerate: async () => ({ ok: true }) })));
const deckForm = (topics, media = "audio") =>
  text(renderToStaticMarkup(createElement(FlashcardSetup, { topics, media, replaces: false, loadCapacity: load, onGenerate: async () => ({ ok: true }) })));

test("THE PICKER: with no range it reads 'The whole <noun>', exactly as it always did; with a range it NAMES THE STRETCH, and there is still just one option", () => {
  for (const noun of ["audio", "video", "recording"]) {
    assert.deepEqual(mediaTopics(noun), [{ id: "document", label: `The whole ${noun}`, scope: { kind: "document" } }]);
    assert.deepEqual(mediaTopics(noun, null), mediaTopics(noun), "null is no range");
  }
  const named = mediaTopics("audio", PART);
  assert.equal(named.length, 1, "one option: there is one answer to 'what is this built from'");
  assert.equal(named[0].label, "The part from 0:20 to 0:50");
  assert.deepEqual(named[0].scope, { kind: "document" }, "the server reads the part from the source: what is sent is the same");
  assert.equal(named[0].id, "document");
  assert.equal(named[0].rangeKey, "20000-50000");
  assert.equal(mediaTopics("audio", { startMs: 3_729_000, endMs: 3_900_000 })[0].label, "The part from 1:02:09 to 1:05:00", "past an hour, as the fields say it");
  assert.equal(hasPart(mediaTopics("audio", PART)), true);
  assert.equal(hasPart(mediaTopics("audio")), false);
});

test("THE FORMS AGREE WITH THE RANGE: the quiz and flashcard forms show the stretch and say 'the part you picked', and nothing claims the whole file", () => {
  const topics = mediaTopics("audio", PART);
  for (const html of [quizForm(topics), deckForm(topics)]) {
    assert.ok(html.includes("The part from 0:20 to 0:50"), "the picker names the stretch");
    assert.ok(html.includes("the part you picked"), "and the subtitle says the same thing");
    assert.ok(!/The whole audio/.test(html), "no option for the whole file");
    assert.ok(!/this audio/i.test(html), "and no sentence that says this audio while a stretch is named");
  }
});

test("with NO range the forms read exactly as they did: the whole audio, this audio", () => {
  const topics = mediaTopics("audio");
  for (const html of [quizForm(topics), deckForm(topics)]) {
    assert.ok(html.includes("The whole audio"));
    assert.ok(/from this audio/.test(html), "the subtitle is the old one");
    assert.ok(!/the part you picked|That part/.test(html));
  }
});

test("EVERY DEFAULT STRING IS BYTE-IDENTICAL: the `part` flag is off unless asked, for every noun", () => {
  // The copy objects hold functions, which never compare equal by reference: compare what they SAY.
  const said = (c) => JSON.stringify(c, (_k, v) => (typeof v === "function" ? [v(1), v(3), v(10)] : v));
  for (const noun of ["audio", "video", "recording", null]) {
    assert.equal(said(setupCopy(noun)), said(setupCopy(noun, false)));
    assert.equal(quizSubtitle(noun), quizSubtitle(noun, false));
    assert.equal(said(flashcardSetupCopy(noun)), said(flashcardSetupCopy(noun, false)));
    assert.equal(summarySubtitle(noun), summarySubtitle(noun, false));
    assert.equal(JSON.stringify(summaryFailures(noun)), JSON.stringify(summaryFailures(noun, false)));
    for (const c of [0, 1, 3, 5, 10, 20]) {
      assert.equal(capacityLine(c, noun), capacityLine(c, noun, false));
      assert.equal(flashcardCapacityLine(c, noun), flashcardCapacityLine(c, noun, false));
    }
  }
  // And a document ignores the flag altogether: it has no part.
  assert.equal(said(setupCopy(null, true)), said(setupCopy(null)));
  assert.equal(said(flashcardSetupCopy(null, true)), said(flashcardSetupCopy(null)));
  // Pinned strings, written out, so a refactor cannot move the old ones with the tests.
  assert.equal(setupCopy("audio").tooShort, "This audio is too short to make a quiz from. Try one a few minutes long.");
  assert.equal(quizSubtitle("audio"), "Questions written from this audio, each one showing the moment it came from.");
  assert.equal(summarySubtitle("audio"), "A summary of this audio, with every point linked to the moment it came from.");
  assert.equal(summaryFailures("audio").no_text.body, "This source has no transcript yet.");
});

test("a part too short to carry anything is said to be too SHORT, as a part, and one that carries a little says how many", () => {
  const c = setupCopy("audio", true);
  assert.equal(c.tooShort, "That part is too short to make a quiz from. Pick a longer one.");
  assert.equal(c.supports(1), "You can make 1 question from that part.");
  assert.equal(c.supports(3), "You can make up to 3 questions from that part.");
  assert.equal(capacityLine(0, "audio", true), c.tooShort, "none: refused, in the part's words");
  assert.equal(capacityLine(3, "audio", true), c.supports(3), "a few: offered");
  assert.equal(capacityLine(10, "audio", true), c.supports(10), "plenty: the same kind of line the whole file gets, naming the part");
  const d = flashcardSetupCopy("audio", true);
  assert.equal(d.tooShort, "That part is too short to make flashcards from. Pick a longer one.");
  assert.equal(flashcardCapacityLine(0, "audio", true), d.tooShort);
  assert.equal(flashcardCapacityLine(3, "audio", true), d.supports(3));
  for (const s of [c.tooShort, c.capacityFailed, c.supports(3), d.tooShort, d.capacityFailed, d.supports(3)]) {
    assert.ok(!/this (audio|video|recording)|document|page/i.test(s), s);
  }
});

test("a summary of a part that holds nothing says so truthfully, in the source's own noun, and offers no retry that cannot help", () => {
  for (const noun of ["audio", "video", "recording"]) {
    const f = summaryFailures(noun, true).no_text;
    assert.equal(f.title, "There is no text to summarise");
    assert.equal(f.body, `The part you picked has no words in it. Pick a longer one, or clear it to use the whole ${noun}.`);
    assert.equal(f.retry, false);
    assert.ok(!/transcript yet/.test(f.body), "it is not 'no transcript yet': there is one");
  }
  assert.equal(summarySubtitle("audio", true), "A summary of the part you picked, with every point linked to the moment it came from.");
});

test("a quiz or a deck of a part is NAMED for the part, never for the whole source", () => {
  const topics = mediaTopics("audio", PART);
  const day = new Date(2026, 10, 10);
  assert.equal(quizName("document", topics, "Interview", day), "The part from 0:20 to 0:50 · 10 Nov");
  assert.equal(quizName("document", mediaTopics("audio"), "Interview", day), "Interview · 10 Nov", "a quiz of the whole keeps the source's own title");
  assert.equal(scopeLabel(topics[0], "audio"), "The part from 0:20 to 0:50");
  assert.equal(scopeLabel(mediaTopics("audio")[0], "audio"), "Whole audio", "a deck of the whole is as it was");
});

test("the capacity is asked AGAIN when the part changes: both forms key their question on the range", () => {
  assert.match(read("./QuizSetup.tsx"), /const asked = `\$\{topic\.id\}:\$\{topic\.rangeKey \?\? ""\}:\$\{attempt\}`;/);
  assert.match(read("./FlashcardSetup.tsx"), /const asked = `\$\{JSON\.stringify\(scope\)\}:\$\{topic\.rangeKey \?\? ""\}:\$\{attempt\}`;/);
});

test("the page hands every panel the same topics, so the picker and the player read ONE value, and the page is fetched again after a range is saved", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.match(page, /const pickedPart = noun \? rangeFromColumns\(source\.range_start_ms, source\.range_end_ms\) : null;/);
  assert.match(page, /const topics = noun \? mediaTopics\(noun, pickedPart\) : topicOptions\(indexEntries, source\.page_count\);/, "a document has no part");
  assert.equal([...page.matchAll(/topics=\{topics\}/g)].length >= 1, true);
  const live = read("./MediaReaderLive.tsx");
  assert.equal([...live.matchAll(/if \(saved\.ok\) router\.refresh\(\);/g)].length, 2, "after Select Part and after Clear");
  assert.ok(!/refresh/.test(read("./MediaRange.tsx") + read("./MediaMenu.tsx")), "the view files never fetch");
});

test("the Chapters tab's timestamp chip hugs its text: it no longer stretches the width of the row", () => {
  const src = read("./MediaReader.tsx");
  const chip = src.slice(src.indexOf("function TimeChip"));
  assert.match(chip, /className="self-start rounded-6 bg-bg-weak-50 px-2 py-1/, "one class, on the chip");
  // Chapter rows are a column; without it the chip fills the column's width. Transcript rows are items-start already.
  const html = renderToStaticMarkup(
    createElement(MediaReader, { audioUrl: null, durationMs: 80_000, noun: "audio", segments: [{ id: 0, text: "x", start_ms: 0, end_ms: 4000 }], chapters: [{ title: "T", start_ms: 0, end_ms: 4000, description: "d" }] }),
  );
  assert.ok(/<li[^>]*class="flex flex-col gap-2"[^>]*><button[^>]*class="self-start /.test(html), "in the Chapters tab");
  const transcript = renderToStaticMarkup(
    createElement(MediaReader, { audioUrl: null, durationMs: 80_000, noun: "audio", initialTab: "transcripts", segments: [{ id: 0, text: "x", start_ms: 0, end_ms: 4000 }], chapters: null }),
  );
  assert.ok(/<li[^>]*class="flex flex-col items-start gap-1.5"[^>]*><button[^>]*class="self-start /.test(transcript), "and in the Transcripts tab, where it already hugged");
});

test("THE DOCUMENT PATH IS UNTOUCHED by all of it: no document function, form or panel mentions a part", () => {
  for (const f of ["./PdfDocument.tsx", "./DocumentText.tsx", "./SourceBody.tsx", "./DocumentUpload.tsx"]) assert.ok(!/rangeKey|hasPart|pickedPart|scope_start_ms/.test(read(f)), f);
  const gen = read("../lib/generation-setup.ts");
  assert.match(gen, /export function topicOptions\(/, "a document's topics are still its own sections");
  assert.ok(!/rangeKey/.test(gen.slice(gen.indexOf("export function topicOptions"))), "and carry no range");
});

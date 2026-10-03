import { strict as assert } from "node:assert";
import test from "node:test";
import {
  PAGE_JOINER,
  alignedWordSpans,
  occurrenceOf,
  readingUnits,
  sentenceSpans,
  spokenText,
  unitAtOffset,
  wordIndexAt,
  wordSpans,
  statusLabel,
} from "./reading.ts";

const PARA =
  "Impact measurement is how a venture proves its claims. An output is what you " +
  "produce. An outcome is what changes for the people you produced it for.";

/** Every span must be findable again at the offsets it claims. */
function assertOffsetsExact(text, spans) {
  for (const s of spans) {
    assert.equal(text.slice(s.start, s.end), s.text, `offsets wrong for ${s.text}`);
  }
}

test("sentences split on their terminators, offsets exact", () => {
  const spans = sentenceSpans(PARA);
  assert.equal(spans.length, 3);
  assert.equal(spans[0].text, "Impact measurement is how a venture proves its claims.");
  assert.equal(spans[1].text, "An output is what you produce.");
  assertOffsetsExact(PARA, spans);
});

test("text after the last terminator is still a sentence", () => {
  // Most pages do not end on a full stop. Dropping the tail would leave the
  // last paragraph of every document unhighlightable.
  const text = "One complete sentence. And a trailing fragment with no stop";
  const spans = sentenceSpans(text);
  assert.equal(spans.length, 2);
  assert.equal(spans[1].text, "And a trailing fragment with no stop");
  assertOffsetsExact(text, spans);
});

test("a terminator with a closing quote or bracket stays with its sentence", () => {
  const text = `He said "it is measurable." Then he left.`;
  const spans = sentenceSpans(text);
  assert.equal(spans.length, 2);
  assert.ok(spans[0].text.endsWith(`measurable."`), spans[0].text);
});

test("a blank line ends a sentence even with no full stop before it", () => {
  // The bug this pins, measured in a browser: headings are rarely punctuated,
  // so on terminators alone the first unit of a page is the heading welded to
  // the whole paragraph under it — a band over six lines where the frame draws
  // one. It broke the word mark too: rendered text has no separator between
  // two elements, so "Introduction" and "Impact" arrive as one word and the
  // word counts stop agreeing.
  const text =
    "Introduction\n\nImpact measurement is how a venture proves that the change " +
    "it claims to create is actually happening.";
  const spans = sentenceSpans(text);
  assert.equal(spans.length, 2);
  assert.equal(spans[0].text, "Introduction");
  assert.ok(spans[1].text.startsWith("Impact measurement"));
  assertOffsetsExact(text, spans);
});

test("a blank line after a full stop does not produce an empty sentence", () => {
  const text = "First paragraph ends here.\n\nSecond one starts here.";
  const spans = sentenceSpans(text);
  assert.equal(spans.length, 2);
  assert.equal(spans[0].text, "First paragraph ends here.");
  assert.equal(spans[1].text, "Second one starts here.");
});

test("a single newline does not break — that is the heading rule's job", () => {
  // Telling a heading from a wrapped line needs lib/document-text.ts's rule,
  // and a second copy of it here is a second thing to disagree with.
  const text = "a line that simply\nwrapped mid-thought and carried on";
  assert.equal(sentenceSpans(text).length, 1);
});

test("several blank lines in a row are one break", () => {
  const text = "One\n\n\n\nTwo";
  const spans = sentenceSpans(text);
  assert.deepEqual(spans.map((s) => s.text), ["One", "Two"]);
  assertOffsetsExact(text, spans);
});

test("an ellipsis is one break, not three", () => {
  const spans = sentenceSpans("It trailed off... Then it resumed.");
  assert.equal(spans.length, 2);
  assert.equal(spans[0].text, "It trailed off...");
});

test("no span is empty, and none carries surrounding whitespace", () => {
  for (const text of [PARA, "a.  \n\n  b.", "   spaced   out   ", "x", "?!", ". . ."]) {
    for (const s of sentenceSpans(text)) {
      assert.notEqual(s.text.trim(), "", `empty span in ${JSON.stringify(text)}`);
      assert.equal(s.text, s.text.trim(), "span carries whitespace");
      assertOffsetsExact(text, [s]);
    }
  }
});

test("whitespace-only text has no sentences", () => {
  for (const blank of ["", "   ", "\n\n\t "]) {
    assert.deepEqual(sentenceSpans(blank), []);
  }
});

test("a sentence never spans a page, which is the whole point of per-page units", () => {
  const pages = [
    { page: 1, text: "Page one ends mid-thought and" },
    { page: 2, text: "page two begins." },
  ];
  const units = readingUnits(pages);
  assert.deepEqual(
    units.map((u) => u.page),
    [1, 2],
  );
  assert.equal(units[0].text, "Page one ends mid-thought and");
  assert.equal(units[1].text, "page two begins.");
});

test("unit offsets line up with the text actually handed to the speaker", () => {
  // The bug this pins: spokenText and readingUnits joining pages differently
  // puts every highlight after page one in the wrong place.
  const pages = [
    { page: 1, text: PARA },
    { page: 2, text: "A second page. With two sentences on it." },
    { page: 3, text: "And a third." },
  ];
  const spoken = spokenText(pages);
  for (const unit of readingUnits(pages)) {
    assert.equal(
      spoken.slice(unit.start, unit.end),
      unit.text,
      `unit on page ${unit.page} does not sit where it claims`,
    );
  }
});

test("page-local offsets are exact too, so a hit can be found in one page", () => {
  const pages = [
    { page: 1, text: PARA },
    { page: 2, text: "A second page. With two sentences on it." },
  ];
  for (const unit of readingUnits(pages)) {
    const page = pages.find((p) => p.page === unit.page);
    assert.equal(page.text.slice(unit.pageStart, unit.pageEnd), unit.text);
  }
});

test("an empty page contributes no units but still shifts the ones after it", () => {
  const pages = [
    { page: 1, text: "First." },
    { page: 2, text: "   " },
    { page: 3, text: "Third." },
  ];
  const spoken = spokenText(pages);
  const units = readingUnits(pages);
  assert.deepEqual(units.map((u) => u.page), [1, 3]);
  assert.equal(spoken.slice(units[1].start, units[1].end), "Third.");
});

test("every offset in the document maps to a unit and back", () => {
  const pages = [
    { page: 1, text: PARA },
    { page: 2, text: "A second page. With two sentences on it." },
  ];
  const units = readingUnits(pages);
  for (let i = 0; i < units.length; i++) {
    assert.equal(unitAtOffset(units, units[i].start), i, `unit ${i} start`);
    assert.equal(unitAtOffset(units, units[i].end - 1), i, `unit ${i} end`);
  }
});

test("an offset between sentences reports the one coming, not the one finished", () => {
  const units = readingUnits([{ page: 1, text: PARA }]);
  const gap = units[0].end; // the space after the full stop
  assert.equal(unitAtOffset(units, gap), 1);
});

test("an offset in the page joiner lands on the next page's first sentence", () => {
  const pages = [
    { page: 1, text: "First." },
    { page: 2, text: "Second." },
  ];
  const units = readingUnits(pages);
  const joiner = pages[0].text.length + Math.floor(PAGE_JOINER.length / 2);
  assert.equal(units[unitAtOffset(units, joiner)].page, 2);
});

test("offsets outside the document are clamped rather than throwing", () => {
  const units = readingUnits([{ page: 1, text: PARA }]);
  assert.equal(unitAtOffset(units, -50), 0);
  assert.equal(unitAtOffset(units, 10_000), units.length - 1);
  assert.equal(unitAtOffset([], 3), -1);
});

test("words align when the rendered text split a word across spans", () => {
  // pdf.js really does this, and the concatenation has no separator, so the
  // word arrives whole and the counts still agree.
  const raw = "impact measurement is honest";
  const rendered = "impact measurement is honest"; // "measure"+"ment" concatenated
  const spans = alignedWordSpans(raw, rendered);
  assert.equal(spans.length, 4);
  assert.equal(rendered.slice(...spans[1]), "measurement");
});

test("words refuse to align when a space was lost between spans", () => {
  // The drift that makes a word highlight worse than none: one word fewer,
  // and every index after it is wrong. The caller falls back to the sentence.
  assert.equal(alignedWordSpans("impact measurement is honest", "impactmeasurement is honest"), null);
});

test("alignment survives different whitespace, which is the common case", () => {
  const spans = alignedWordSpans("one two three", "one\n two   three");
  assert.deepEqual(spans, [[0, 3], [5, 8], [11, 16]]);
});

test("an empty sentence aligns to nothing rather than to everything", () => {
  assert.equal(alignedWordSpans("", "anything"), null);
  assert.equal(alignedWordSpans("   ", "anything"), null);
});

test("wordIndexAt finds the word an offset is in", () => {
  const text = "one two three";
  assert.equal(wordIndexAt(text, 0), 0);
  assert.equal(wordIndexAt(text, 2), 0);
  assert.equal(wordIndexAt(text, 4), 1);
  assert.equal(wordIndexAt(text, 8), 2);
  // In the space between words: the word coming, same rule as unitAtOffset.
  assert.equal(wordIndexAt(text, 3), 1);
  // Past the end clamps rather than returning nothing.
  assert.equal(wordIndexAt(text, 500), 2);
});

test("wordSpans ignores every kind of whitespace", () => {
  assert.deepEqual(wordSpans("  a\tb\nc  "), [[2, 3], [4, 5], [6, 7]]);
  assert.deepEqual(wordSpans("   "), []);
});

test("a break inside a welded run splits it into two words", () => {
  // pdf.js ends a line with <br>, which is no text node: "number," + "and"
  // arrive as "number,and". The break offset is where the weld is.
  assert.deepEqual(wordSpans("number,and more", [7]), [[0, 7], [7, 10], [11, 15]]);
});

test("a break at a run's edge or beside real whitespace changes nothing", () => {
  assert.deepEqual(wordSpans("one two", [0, 3, 4, 7]), wordSpans("one two"));
});

test("no breaks is identical to today", () => {
  assert.deepEqual(wordSpans("a bc  d"), wordSpans("a bc  d", []));
});

test("several breaks in one run split it at each", () => {
  assert.deepEqual(wordSpans("abcdef", [2, 4]), [[0, 2], [2, 4], [4, 6]]);
});

test("alignment recovers a wrapped sentence once the breaks are given", () => {
  const raw = "the number, and the rest";
  const rendered = "the number,and the rest";
  assert.equal(alignedWordSpans(raw, rendered), null);
  const spans = alignedWordSpans(raw, rendered, [11]);
  assert.equal(spans.length, 5);
  assert.equal(rendered.slice(...spans[1]), "number,");
  assert.equal(rendered.slice(...spans[2]), "and");
});

test("a break that does not fix the count still refuses to align", () => {
  assert.equal(alignedWordSpans("a b c d", "a bc d", [2]), null);
});

test("occurrenceOf says which copy of a repeated sentence this is", () => {
  const page = "Introduction. Some body. Introduction. More body.";
  const second = page.lastIndexOf("Introduction.");
  assert.equal(occurrenceOf(page, "Introduction.", 0), 0);
  assert.equal(occurrenceOf(page, "Introduction.", second), 1);
  assert.equal(occurrenceOf(page, "missing", 100), 0);
  assert.equal(occurrenceOf(page, "", 100), 0);
});

test("a real unit reports its own occurrence on a page that repeats it", () => {
  const text = "Worked example. A literacy programme. Worked example. A second one.";
  const units = readingUnits([{ page: 1, text }]);
  const repeats = units.filter((u) => u.text === "Worked example.");
  assert.equal(repeats.length, 2);
  assert.equal(occurrenceOf(text, repeats[0].text, repeats[0].pageStart), 0);
  assert.equal(occurrenceOf(text, repeats[1].text, repeats[1].pageStart), 1);
});

test("the status says what the frame says, in both of its readings", () => {
  assert.equal(statusLabel(false, 2, 46), "Reading · sentence 2 of 46");
  assert.equal(
    statusLabel(true, 12, 46),
    "Reading from your selection · sentence 12 of 46",
  );
});

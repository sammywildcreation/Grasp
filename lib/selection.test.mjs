/**
 * Turning a selection into offsets in the spoken document.
 *
 * Each case is a way the rendered text and the stored text disagree, because
 * that disagreement is the whole difficulty — see lib/selection.ts.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { PAGE_JOINER } from "./reading.ts";
import { pageBases, spokenRange } from "./selection.ts";

const P1 =
  "Introduction\n\nImpact measurement is how a venture proves that the\n" +
  "change it claims to create is actually happening. Impact is not activity.";
const P2 =
  "Outputs, outcomes and impact\n\nAn output is what you produce. " +
  "An outcome is what changes for them, and impact is the share you can claim.";
const PAGES = [
  { page: 1, text: P1 },
  { page: 2, text: P2 },
];

/** What the Text view shows: line breaks gone, and a label above the text. */
const R1 = "Page 1" + P1.replace(/\n\n/g, "\n").replace(/\n/g, " ");
const R2 = "Page 2" + P2.replace(/\n\n/g, "\n").replace(/\n/g, " ");

/** A side of the selection covering `from`..`to` of `rendered`'s `needle`. */
function side(page, rendered, needle, which, nth = 0) {
  let at = -1;
  for (let i = 0; i <= nth; i++) at = rendered.indexOf(needle, at + 1);
  assert.ok(at >= 0, `"${needle}" is not in the rendered text`);
  return {
    page,
    rendered,
    offset: which === "start" ? at : at + needle.length,
  };
}

const between = (page, rendered, a, b, nth = 0) => [
  side(page, rendered, a, "start", nth),
  side(page, rendered, b, "end", nth),
];

test("a selection that straddles a line break is found at both ends", () => {
  // "proves that the\nchange" is one line in the render and two in the text.
  const [s, e] = between(1, R1, "venture proves", "change it claims");
  const range = spokenRange(PAGES, s, e);
  assert.ok(range);
  assert.equal(range.from, P1.indexOf("venture"));
  assert.equal(range.to, P1.indexOf("change it claims") + "change it claims".length);
});

test("a selection that begins mid-word is read from the start of that word", () => {
  const [s, e] = between(1, R1, "ment is how", "venture");
  const range = spokenRange(PAGES, s, e);
  assert.ok(range);
  assert.equal(range.from, P1.indexOf("measurement"));
});

test("a selection that ends mid-word is read to the end of that word", () => {
  const [s, e] = between(1, R1, "Impact measurement is how", "ventu");
  const range = spokenRange(PAGES, s, e);
  assert.ok(range);
  assert.equal(range.to, P1.indexOf("venture") + "venture".length);
});

test("the copy of a repeated phrase that was selected is the one found", () => {
  // "Impact" opens the paragraph and "Impact is not activity" ends it.
  const [s, e] = between(1, R1, "Impact is not", "activity", 0);
  const range = spokenRange(PAGES, s, e);
  assert.ok(range);
  assert.equal(range.from, P1.lastIndexOf("Impact is not"));
});

test("a selection across two pages carries each page's own base", () => {
  const start = side(1, R1, "Impact is not activity", "start");
  const end = side(2, R2, "what you produce", "end");
  const range = spokenRange(PAGES, start, end);
  assert.ok(range);
  const bases = pageBases(PAGES);
  assert.equal(range.from, bases.get(1) + P1.lastIndexOf("Impact is not activity"));
  // The full stop is part of the word it is attached to, so the read ends after
  // it: a voice that stops one character short of a full stop sounds cut off.
  assert.equal(range.to, bases.get(2) + P2.indexOf("what you produce.") + "what you produce.".length);
  assert.equal(bases.get(2), P1.length + PAGE_JOINER.length);
});

test("a marker that is on screen and not in the text is skipped, not searched for", () => {
  // A bullet glyph the extraction normalised: rendered has it, stored does not.
  const rendered = R2.replace("An output", "\u2022 An output");
  const start = side(2, rendered, "\u2022 An output", "start");
  const end = side(2, rendered, "what you produce", "end");
  const range = spokenRange(PAGES, start, end);
  assert.ok(range);
  assert.equal(range.from, pageBases(PAGES).get(2) + P2.indexOf("An output"));
});

test("a one-word selection is placed by how many copies came before it", () => {
  // "impact" occurs twice in page 2's render; select the second.
  const [s, e] = between(2, R2, "impact", "impact", 1);
  const range = spokenRange(PAGES, s, e);
  assert.ok(range);
  assert.equal(range.from, pageBases(PAGES).get(2) + P2.lastIndexOf("impact"));
  assert.equal(range.to, range.from + "impact".length);
});

test("words that are not in the stored text yield null, not a guess", () => {
  const rendered = "Page 1 Something that was never in the document at all";
  const range = spokenRange(
    PAGES,
    { page: 1, rendered, offset: 7 },
    { page: 1, rendered, offset: rendered.length },
  );
  assert.equal(range, null);
});

test("an empty selection yields null", () => {
  const range = spokenRange(
    PAGES,
    { page: 1, rendered: R1, offset: 20 },
    { page: 1, rendered: R1, offset: 20 },
  );
  assert.equal(range, null);
});

test("a page the document does not have yields null", () => {
  const range = spokenRange(
    PAGES,
    { page: 9, rendered: R1, offset: 0 },
    { page: 9, rendered: R1, offset: 10 },
  );
  assert.equal(range, null);
});

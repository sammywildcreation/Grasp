import { strict as assert } from "node:assert";
import test from "node:test";
import { findMatches, normalise, normaliseQuery, snippetFor } from "./search.ts";

const page = (page, text) => ({ page, text });
const found = (matches, pages) =>
  matches.map((m) => pages.find((p) => p.page === m.page).text.slice(m.start, m.end));

test("a phrase broken across a line break is still found", () => {
  // The reason this module exists. A PDF breaks lines where the page broke
  // them, so a plain indexOf misses roughly one phrase in ten, silently.
  const pages = [page(1, "the impact\nmeasurement problem")];
  const m = findMatches(pages, "impact measurement");
  assert.equal(m.length, 1);
  assert.deepEqual(found(m, pages), ["impact\nmeasurement"]);
});

test("a run of whitespace matches a single space, and the reverse", () => {
  const pages = [page(1, "outputs   and \n\n  outcomes")];
  assert.equal(findMatches(pages, "outputs and outcomes").length, 1);
  assert.equal(findMatches(pages, "outputs    and\noutcomes").length, 1);
});

test("matching ignores case but the recovered text keeps it", () => {
  const pages = [page(1, "The Counterfactual matters")];
  const m = findMatches(pages, "the counterfactual");
  assert.deepEqual(found(m, pages), ["The Counterfactual"]);
});

test("offsets point at the match, not past it", () => {
  const pages = [page(1, "alpha beta gamma")];
  const [m] = findMatches(pages, "beta");
  assert.equal(pages[0].text.slice(m.start, m.end), "beta");
  // The commonest bug here is an end that swallows the following space.
  assert.equal(pages[0].text[m.end], " ");
});

test("a match ending at a line break does not swallow the break", () => {
  const pages = [page(1, "outputs\noutcomes")];
  const [m] = findMatches(pages, "outputs");
  assert.equal(pages[0].text.slice(m.start, m.end), "outputs");
});

test("matches come back in reading order, across pages", () => {
  const pages = [page(3, "impact"), page(1, "impact"), page(2, "impact")];
  assert.deepEqual(
    findMatches(pages, "impact").map((m) => m.page),
    [1, 2, 3],
  );
});

test("every occurrence on a page is found, not just the first", () => {
  const pages = [page(1, "impact, impact and impact")];
  assert.equal(findMatches(pages, "impact").length, 3);
});

test("matches do not overlap", () => {
  // "aa" in "aaaa" is two hits to a reader stepping through them, not three.
  assert.equal(findMatches([page(1, "aaaa")], "aa").length, 2);
});

test("an empty or whitespace-only query finds nothing", () => {
  const pages = [page(1, "anything at all")];
  for (const q of ["", "   ", "\n", "\t"]) {
    assert.deepEqual(findMatches(pages, q), [], `matched ${JSON.stringify(q)}`);
  }
});

test("a query is trimmed, so a stray trailing space still matches", () => {
  assert.equal(findMatches([page(1, "impact measurement")], "impact ").length, 1);
  assert.equal(normaliseQuery("  impact   measurement \n"), "impact measurement");
});

test("the limit caps the work and stops cleanly", () => {
  const pages = [page(1, "x ".repeat(1000))];
  assert.equal(findMatches(pages, "x", 10).length, 10);
});

test("normalise maps every character back to where it came from", () => {
  const source = "a  \n b";
  const { text, map } = normalise(source);
  assert.equal(text, "a b");
  assert.equal(map.length, text.length);
  // The space stands for the whole run and points at its first character.
  assert.equal(source[map[0]], "a");
  assert.equal(source[map[1]], " ");
  assert.equal(map[1], 1);
  assert.equal(source[map[2]], "b");
});

test("hyphenation across a line is deliberately NOT joined", () => {
  // Joining would let "measurement" match "measure-\nment", and would also
  // turn "well-\nknown" into "wellknown" so "well-known" stopped matching.
  // Guessing which hyphens are real is invention; this is the documented
  // limit, asserted so it cannot change by accident.
  assert.equal(findMatches([page(1, "measure-\nment")], "measurement").length, 0);
  assert.equal(findMatches([page(1, "well-\nknown")], "well-known").length, 0);
});

test("a snippet shows the match in its sentence, with the match located", () => {
  const text = "Impact measurement is how a venture proves that the change it claims is happening.";
  const [m] = findMatches([page(1, text)], "venture");
  const s = snippetFor(text, m, 20);
  assert.equal(s.text.slice(s.start, s.end), "venture");
  assert.ok(s.text.includes("…"), "a truncated snippet should be elided");
});

test("a snippet at the very start is not elided at the start", () => {
  const text = "Impact measurement is how it works.";
  const [m] = findMatches([page(1, text)], "impact");
  const s = snippetFor(text, m, 20);
  assert.equal(s.text.startsWith("…"), false);
  assert.equal(s.text.slice(s.start, s.end), "Impact");
});

test("a snippet flattens a line break inside the match", () => {
  const text = "the impact\nmeasurement problem";
  const [m] = findMatches([page(1, text)], "impact measurement");
  const s = snippetFor(text, m, 10);
  assert.equal(s.text.slice(s.start, s.end), "impact measurement");
  assert.equal(s.text.includes("\n"), false);
});

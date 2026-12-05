import { strict as assert } from "node:assert";
import test from "node:test";
import {
  INDEX_LABEL,
  INDEX_NOTE,
  activeEntry,
  buildIndex,
  inferHeadings,
  parseStoredOutline,
} from "./outline.ts";

const page = (page, text) => ({ page, text });

test("a real outline wins, and is labelled as one", () => {
  const stored = [{ title: "Introduction", page: 1, level: 0 }];
  const index = buildIndex(stored, [page(1, "Introduction\n\nBody text here.")]);
  assert.equal(index.kind, "outline");
  assert.equal(INDEX_LABEL.outline, "Contents");
  assert.equal(INDEX_NOTE.outline, null, "a real outline needs no caveat");
});

test("no outline falls back to headings, and says so", () => {
  const pages = [page(1, "Outputs and outcomes\n\nAn output is what you produce.")];
  for (const empty of [null, undefined, [], "not an array", 42]) {
    const index = buildIndex(empty, pages);
    assert.equal(index.kind, "headings", `${JSON.stringify(empty)} should fall through`);
  }
  assert.match(INDEX_NOTE.headings, /may be missing/);
});

test("the inferred note names the limit rather than hinting at it", () => {
  // The heading rule is documented as missing single-word headings. A reader
  // who cannot find a section has to be able to tell which possibility it is.
  assert.equal(INDEX_NOTE.headings, "Found in the text. Some headings may be missing.");
});

test("no headings means no sections — NOT a list of page numbers", () => {
  // The page fallback was dropped on 29 Sep 2026. The right pill already
  // navigates pages; a page list labelled "index" claims a structure the
  // document does not have.
  const pages = [
    page(1, "just a sentence that runs on and on, ending in a full stop."),
    page(2, "another one."),
  ];
  const index = buildIndex(null, pages);
  assert.equal(index.kind, "none");
  assert.deepEqual(index.entries, []);
  assert.match(INDEX_NOTE.none, /No sections/);
});

test("an empty index never invents an entry, whatever it is given", () => {
  for (const pages of [[], [page(1, "one flat sentence.")], [page(1, ""), page(2, "  ")]]) {
    assert.deepEqual(buildIndex(null, pages).entries, []);
    assert.deepEqual(buildIndex([], pages).entries, []);
  }
});

test("the three kinds are never labelled the same", () => {
  const labels = Object.values(INDEX_LABEL);
  assert.equal(new Set(labels).size, labels.length);
});

test("stored rows are validated, not trusted — it is jsonb", () => {
  const parsed = parseStoredOutline([
    { title: "Good", page: 3, level: 1 },
    { title: "   ", page: 4, level: 0 },
    { title: "No page", level: 0 },
    { title: "Page zero", page: 0, level: 0 },
    { title: "Negative", page: -2, level: 0 },
    { title: "Not a number", page: "7", level: 0 },
    null,
    "nonsense",
    { title: "Fractional", page: 2.7, level: 0 },
  ]);
  assert.deepEqual(parsed, [
    { title: "Good", page: 3, level: 1 },
    { title: "Fractional", page: 2, level: 0 },
  ]);
});

test("a missing or odd level becomes top level rather than breaking the list", () => {
  assert.deepEqual(parseStoredOutline([{ title: "A", page: 1 }]), [
    { title: "A", page: 1, level: 0 },
  ]);
  assert.deepEqual(parseStoredOutline([{ title: "A", page: 1, level: -3 }]), [
    { title: "A", page: 1, level: 0 },
  ]);
});

test("headings come back in reading order across pages", () => {
  const pages = [
    page(2, "The counterfactual\n\nThe hardest question a funder asks."),
    page(1, "Outputs and outcomes\n\nAn output is what you produce."),
  ];
  assert.deepEqual(
    inferHeadings(pages).map((e) => [e.page, e.title]),
    [
      [1, "Outputs and outcomes"],
      [2, "The counterfactual"],
    ],
  );
});

test("the active entry is the last one at or above the current page", () => {
  const entries = [
    { title: "One", page: 1, level: 0 },
    { title: "Two", page: 5, level: 0 },
    { title: "Three", page: 9, level: 0 },
  ];
  assert.equal(activeEntry(entries, 1), 0);
  assert.equal(activeEntry(entries, 4), 0);
  assert.equal(activeEntry(entries, 5), 1);
  assert.equal(activeEntry(entries, 8), 1);
  assert.equal(activeEntry(entries, 100), 2);
});

test("nothing is active before a page is known, or above the first entry", () => {
  const entries = [{ title: "Two", page: 5, level: 0 }];
  assert.equal(activeEntry(entries, null), -1);
  assert.equal(activeEntry(entries, 2), -1, "page 2 is before the first entry");
  assert.equal(activeEntry([], 3), -1);
});

/* ---- repeated titles are labels, not sections (5 Dec 2026) ---- */
import { REPEATED_TITLE_MIN, dropRepeatedTitles } from "./outline.ts";
const ent = (...titles) => titles.map((title, i) => ({ title, page: i + 1, level: 0 }));

test("a title seen three or more times is dropped, EVERY occurrence; seen twice it is kept (real sections do appear twice)", () => {
  assert.equal(REPEATED_TITLE_MIN, 3);
  assert.deepEqual(dropRepeatedTitles(ent("Interpretation", "Intro", "Interpretation", "Interpretation")).map((e) => e.title), ["Intro"]);
  assert.deepEqual(dropRepeatedTitles(ent("Dark Mode", "Flat UI", "Dark Mode")).map((e) => e.title), ["Dark Mode", "Flat UI", "Dark Mode"], "twice is kept");
});
test("case and spacing do not hide a repeat; numbers do separate sections (Chapter 1 is not Chapter 2)", () => {
  assert.equal(dropRepeatedTitles(ent("Keys to Power", "KEYS  TO POWER", " keys to power ")).length, 0);
  assert.equal(dropRepeatedTitles(ent("Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4")).length, 4);
});
test("order and fields of what is kept are untouched, and an empty list stays empty", () => {
  const kept = dropRepeatedTitles([{ title: "B", page: 9, level: 0 }, { title: "x", page: 1, level: 0 }, { title: "A", page: 2, level: 1 }, { title: "x", page: 3, level: 0 }, { title: "x", page: 4, level: 0 }]);
  assert.deepEqual(kept, [{ title: "B", page: 9, level: 0 }, { title: "A", page: 2, level: 1 }]);
  assert.deepEqual(dropRepeatedTitles([]), []);
});
test("the Index drops repeated INFERRED headings only: a real outline keeps its repeats", () => {
  const body = (h) => `${h}\n\nSome body text that is long enough to be a paragraph of its own here.`;
  const pages = [1, 2, 3, 4].map((page) => ({ page, text: body("Interpretation"), headings: [0] }));
  pages.push({ page: 5, text: body("Real Section Title"), headings: [0] });
  const inferred = buildIndex(null, pages);
  assert.deepEqual(inferred.entries.map((e) => e.title), ["Real Section Title"], "the label is gone from the inferred Index, the real section stays");
  const stored = [1, 2, 3, 4].map((page) => ({ title: "Notes", page, level: 0 }));
  assert.equal(buildIndex(stored, pages).entries.length, 4, "the author's own bookmarks are not filtered");
});
test("an Index that is ALL labels becomes 'none', never an empty list labelled Headings", () => {
  const pages = [1, 2, 3].map((page) => ({ page, text: "Interpretation\n\nSome body text that is long enough to be a paragraph of its own.", headings: [0] }));
  assert.equal(inferHeadings(pages).length, 3, "the fixture really has three headings");
  assert.equal(buildIndex(null, pages).kind, "none");
});

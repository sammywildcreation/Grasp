/**
 * A degenerate outline is rejected, and an entry that cannot open anything is not a control (5 Dec 2026, Sam).
 * A real 454-page book had 56 bookmarks that all pointed at page 2, a page with no text: an Index of chapters that open nothing.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceIndex } from "./SourceIndex.tsx";
import { buildIndex } from "../lib/outline.ts";
import { judgeOutline } from "../supabase/functions/_shared/outline.ts";

const e = (...pages) => pages.map((page, i) => ({ title: `T${i}`, page, level: 0 }));
const rows = (n, skip = []) => Array.from({ length: n }, (_, i) => i + 1).filter((p) => !skip.includes(p));
const rejected = (v) => (v.ok ? null : v.reason);

test("THE REAL CASE: 56 bookmarks all on page 2, a page with no row, in a 454-page book, is rejected, and says why in numbers", () => {
  const v = judgeOutline(e(...Array(56).fill(2)), rows(454, [1, 2, 7]), 454);
  assert.equal(rejected(v), "one_page");
  assert.match(v.detail, /all 56 entries point at page 2, which has no text, in a 454-page document/);
});
test("one_page: all on a page that HAS text is still rejected in a long document; a short document may keep all its sections on one page", () => {
  assert.equal(rejected(judgeOutline(e(3, 3, 3), rows(20), 20)), "one_page");
  assert.equal(judgeOutline(e(1, 1, 1), rows(1), 1).ok, true, "a one-page document");
  assert.equal(judgeOutline(e(2, 2, 2), rows(4), 4).ok, true, "a four-page document");
  assert.equal(rejected(judgeOutline(e(2, 2, 2), rows(5), 5)), "one_page", "five pages is where it starts");
});
test("a smaller outline is never judged, however concentrated or dead", () => {
  assert.equal(judgeOutline(e(2, 2), rows(100, [2]), 100).ok, true);
  assert.equal(judgeOutline([], rows(10), 10).ok, true);
});
test("no_row: MORE THAN HALF on pages with no row is rejected; exactly half, or a few dead entries in a good outline, is not", () => {
  assert.equal(rejected(judgeOutline(e(1, 2, 3, 4, 5), rows(10, [3, 4, 5]), 10)), "no_row", "3 of 5");
  assert.equal(judgeOutline(e(1, 2, 3, 4), rows(10, [3, 4]), 10).ok, true, "2 of 4 is half, not most");
  assert.equal(judgeOutline(e(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), rows(20, [4]), 20).ok, true, "one dead entry in ten");
  assert.match(judgeOutline(e(1, 2, 3, 4, 5), rows(10, [3, 4, 5]), 10).detail, /3 of 5 entries point at pages with no text/);
});
test("a small legitimate outline that is concentrated is kept (three entries on two pages)", () => {
  assert.equal(judgeOutline(e(1, 1, 2), rows(30), 30).ok, true);
});
test("no rows at all is no evidence, so nothing is rejected on it", () => {
  assert.equal(judgeOutline(e(2, 5, 9), [], 10).ok, true);
});

test("buildIndex drops a degenerate stored outline and falls back to inferred headings (so an already-extracted source needs no re-upload)", () => {
  const stored = Array.from({ length: 6 }, (_, i) => ({ title: `Chapter ${i}`, page: 2, level: 0 }));
  const pages = Array.from({ length: 8 }, (_, i) => ({ page: i + 3, text: `Section number ${"abcdefgh"[i]} heading\n\nAn output is what you produce.` }));
  const index = buildIndex(stored, pages);
  assert.equal(index.kind, "headings");
  assert.ok(index.entries.length > 0);
  const none = buildIndex(stored, [{ page: 3, text: "just one long sentence that is not a heading at all and goes on and on for a while, honestly." }, ...pages.slice(1).map((p) => ({ ...p, text: "plain body text, nothing special here at all, a sentence." }))]);
  assert.ok(["headings", "none"].includes(none.kind), "never the dead outline");
  assert.notEqual(buildIndex(stored, pages).kind, "outline");
});
test("a healthy outline is untouched", () => {
  const stored = [{ title: "A", page: 1, level: 0 }, { title: "B", page: 4, level: 0 }, { title: "C", page: 7, level: 1 }];
  assert.equal(buildIndex(stored, rows(9).map((page) => ({ page, text: "x" }))).kind, "outline");
});

const render = (outline, pages) =>
  renderToStaticMarkup(createElement(SourceIndex, { outline, pages, currentPage: 1, view: "text" }));
test("an entry whose page has no row is shown but is NOT a button; one with a row is", () => {
  const stored = [{ title: "Live one", page: 1, level: 0 }, { title: "Dead one", page: 2, level: 0 }, { title: "Live two", page: 3, level: 0 }, { title: "Live three", page: 4, level: 0 }];
  const pages = [1, 3, 4, 5, 6].map((page) => ({ page, text: "x" }));
  const html = render(stored, pages);
  assert.equal((html.match(/<button/g) ?? []).length, 3, "three live entries are controls");
  assert.ok(html.includes("Dead one"), "the dead entry is still listed");
  const dead = html.slice(html.indexOf("Dead one") - 300, html.indexOf("Dead one") + 20);
  assert.ok(!/<button/.test(dead.slice(dead.lastIndexOf("<li"))), "and is not inside a button");
});
test("source pin: the dead-entry branch is keyed on the rows, and the click handler is only on the button", () => {
  const src = readFileSync(new URL("./SourceIndex.tsx", import.meta.url), "utf8");
  assert.match(src, /new Set\(pages\.map\(\(p\) => p\.page\)\)/);
  assert.match(src, /!openable\.has\(entry\.page\)/);
});
test("source pin: extract-document rejects through the shared judge, logs the reason and counts, and stores none", () => {
  const src = readFileSync(new URL("../supabase/functions/extract-document/index.ts", import.meta.url), "utf8");
  assert.match(src, /judgeOutline\(outline, rows\.map\(\(r\) => r\.page\), totalPages\)/);
  assert.match(src, /the outline was rejected: \$\{verdict\.detail\}/);
  assert.match(src, /outline = \[\];\s*\n\s*\}/);
});

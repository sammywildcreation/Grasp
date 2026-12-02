import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseHeadings, parsePageText } from "./document-text.ts";
import { buildIndex, inferHeadings } from "./outline.ts";

const TEXT = "Introduction\n\nThis is the first paragraph of the document and it goes on.\n\n1. CONTENT\n\nThe content section begins here with real prose.\n\nShort line\n\nMore prose follows after the short line.";

test("a judged page: the marked lines are headings, even one word, even '1. CONTENT'; no other line is promoted", () => {
  const blocks = parsePageText(TEXT, [0, 4]);
  assert.deepEqual(blocks.filter((b) => b.type === "heading").map((b) => b.text), ["Introduction", "1. CONTENT"]);
  assert.ok(!blocks.some((b) => b.type === "bullets"), "'1. CONTENT' is a heading, not item 1");
  assert.ok(blocks.some((b) => b.type === "paragraph" && b.text === "Short line"), "'Short line' is not promoted by the old rule once the extractor has judged the page");
});

test("a judged page with NO headings ([]) means none: the old rule does not run", () => {
  const blocks = parsePageText("Two Word Heading\n\nA paragraph of real sentences goes here and goes on.", []);
  assert.ok(!blocks.some((b) => b.type === "heading"));
});

test("an UNJUDGED page (null or absent) behaves exactly as it always did", () => {
  const old = parsePageText(TEXT);
  assert.deepEqual(parsePageText(TEXT, null), old);
  assert.deepEqual(parsePageText(TEXT, undefined), old);
  assert.ok(!old.some((b) => b.type === "heading" && b.text === "Introduction"), "the old rule still misses a one-word heading (it is tight on purpose)");
});

test("pasted text and Word parts are untouched: nothing in them is ever marked, so a one-line paragraph is never a heading", () => {
  const pasted = "A line\n\nAnother short one\n\nA real paragraph with a sentence.";
  assert.deepEqual(parsePageText(pasted, null), parsePageText(pasted));
  const src = fs.readFileSync(new URL("../supabase/functions/ingest-text/index.ts", import.meta.url), "utf8");
  assert.ok(!/headings/.test(src), "ingest-text writes no heading marker");
  const link = fs.readFileSync(new URL("../supabase/functions/ingest-link/index.ts", import.meta.url), "utf8");
  assert.ok(!/headings/.test(link), "ingest-link writes none either");
});

test("parseHeadings: only a list of non-negative whole numbers is a judgement; anything else is 'not judged'", () => {
  assert.deepEqual(parseHeadings([0, 3]), [0, 3]);
  assert.deepEqual(parseHeadings([]), []);
  for (const bad of [null, undefined, "x", {}, [1.5], [-1], ["1"], [0, null]]) assert.equal(parseHeadings(bad), null);
});

test("the Index uses the marker: a one-word heading reaches it, and a page nobody judged still falls back", () => {
  const entries = inferHeadings([
    { page: 1, text: TEXT, headings: [0, 4] },
    { page: 2, text: "Some Heading Here\n\nProse follows here and keeps going on.", headings: null },
  ]);
  assert.deepEqual(entries.map((e) => [e.title, e.page]), [["Introduction", 1], ["1. CONTENT", 1], ["Some Heading Here", 2]]);
  assert.equal(buildIndex([], [{ page: 1, text: TEXT, headings: [0] }]).kind, "headings");
  assert.equal(buildIndex([{ title: "Real", page: 1, level: 0 }], [{ page: 1, text: TEXT, headings: [0] }]).kind, "outline", "a real outline still wins");
});

test("the wiring: the page selects the column, parses it, and hands it to the reader and the index", () => {
  const page = fs.readFileSync(new URL("../app/(app)/sources/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /\.select\("page, text, headings"\)/);
  assert.equal((page.match(/headings: parseHeadings\(p\.headings\)/g) ?? []).length, 2, "the index's pages and the reader's pages");
  assert.match(fs.readFileSync(new URL("../components/SourceBody.tsx", import.meta.url), "utf8"), /<DocumentText text=\{p\.text\} headings=\{p\.headings\} \/>/);
  const migration = fs.readFileSync(new URL("../supabase/migrations/20261202082706_source_pages_headings.sql", import.meta.url), "utf8");
  assert.match(migration, /alter table source_pages add column headings jsonb;/);
});

import { parsePageText } from "./document-text.ts";
import assert from "node:assert/strict";

let pass = 0, fail = 0;
const t = (name, fn) => {
  try { fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
};

t("a heading followed by a paragraph", () => {
  const b = parsePageText("Outputs, outcomes and impact\nAn output is what you produce. An outcome is what changes.");
  assert.deepEqual(b.map(x => x.type), ["heading", "paragraph"]);
  assert.equal(b[0].text, "Outputs, outcomes and impact");
});

t("numbered headings count", () => {
  const b = parsePageText("1.2 Outputs and outcomes\nBody text follows here.");
  assert.equal(b[0].type, "heading");
});

t("a sentence is never a heading, however short", () => {
  const b = parsePageText("It is not activity reporting.");
  assert.deepEqual(b.map(x => x.type), ["paragraph"]);
});

t("a wrapped sentence stays one paragraph, not a heading plus body", () => {
  const b = parsePageText("Impact measurement is how you prove change is real\nand nothing else");
  assert.deepEqual(b.map(x => x.type), ["paragraph"]);
  assert.equal(b[0].text, "Impact measurement is how you prove change is real and nothing else");
});

t("bullets are grouped", () => {
  const b = parsePageText("Key points\n• first point\n• second point\n• third point");
  assert.deepEqual(b.map(x => x.type), ["heading", "bullets"]);
  assert.deepEqual(b[1].items, ["first point", "second point", "third point"]);
});

t("dash and numeric markers are bullets too", () => {
  const b = parsePageText("- alpha\n- beta\n1. one\n2) two");
  const items = b.filter(x => x.type === "bullets").flatMap(x => x.items);
  assert.deepEqual(items, ["alpha", "beta", "one", "two"]);
});

t("a hyphenated word is not a bullet", () => {
  const b = parsePageText("-ish results were seen throughout the programme.");
  assert.equal(b[0].type, "paragraph");
});

t("blank lines separate paragraphs", () => {
  const b = parsePageText("First para line one.\nline two.\n\nSecond para.");
  assert.deepEqual(b.map(x => x.type), ["paragraph", "paragraph"]);
  assert.equal(b[0].text, "First para line one. line two.");
});

t("wrapped lines rejoin into one paragraph", () => {
  const b = parsePageText("Impact measurement is how you prove the change\nyou claim is real, and it is not reporting.");
  assert.equal(b.length, 1);
  assert.match(b[0].text, /prove the change you claim/);
});

t("empty input is no blocks, not one empty block", () => {
  assert.deepEqual(parsePageText(""), []);
  assert.deepEqual(parsePageText("   \n  \n"), []);
});

t("page furniture is not a heading", () => {
  const b = parsePageText("7");
  assert.equal(b[0].type, "paragraph");
});


t("a run of equals signs becomes a rule, not text", () => {
  const b = parsePageText("Intro text here.\n========================\nMore text here.");
  assert.deepEqual(b.map(x => x.type), ["paragraph", "rule", "paragraph"]);
});

t("em dash and underscore runs too", () => {
  for (const sep of ["\u2014\u2014\u2014\u2014\u2014", "_________", "* * * *", "-=-=-=-=-"]) {
    const b = parsePageText(`Before.\n${sep}\nAfter.`);
    assert.deepEqual(b.map(x => x.type), ["paragraph", "rule", "paragraph"], `failed for ${sep}`);
  }
});

t("real text using those characters is left alone", () => {
  for (const line of ["C++ and C--", "--", "\u2014", "a - b", "1 + 1 = 2"]) {
    const b = parsePageText(line);
    assert.ok(!b.some(x => x.type === "rule"), `wrongly ruled: ${line}`);
  }
});

t("consecutive separators collapse to one", () => {
  const b = parsePageText("Before.\n=====\n-----\n=====\nAfter.");
  assert.deepEqual(b.map(x => x.type), ["paragraph", "rule", "paragraph"]);
});

t("separators fencing a page are dropped entirely", () => {
  const b = parsePageText("==========\nOnly real content.\n==========");
  assert.deepEqual(b.map(x => x.type), ["paragraph"]);
});

t("a page of nothing but separators yields nothing", () => {
  assert.deepEqual(parsePageText("=====\n-----\n____"), []);
});

t("a separator does not become a heading or a bullet", () => {
  const b = parsePageText("Before.\n- - - - -\nAfter.");
  assert.deepEqual(b.map(x => x.type), ["paragraph", "rule", "paragraph"]);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

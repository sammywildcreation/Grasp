import test from "node:test";
import assert from "node:assert/strict";
import { chunkPages } from "./citations.ts";
import { BREAK_RATIO, describeLayout, layoutPages, linesOf } from "./pdf-layout.ts";

const VIEW = [0, 0, 600, 800];
/** A page from [text, y, height, bold] rows, as pdf.js would hand them over: one item per line, each ending a line. */
const page = (rows) => ({ view: VIEW, items: rows.map(([str, y, height = 10, bold = false]) => ({ str, y, height, hasEOL: true, bold })) });
/** `n` body lines at a 14-unit pitch from y=700. */
const body = (n, start = 700, pitch = 14, label = "body line") => Array.from({ length: n }, (_, i) => [`${label} ${i + 1} of the paragraph text`, start - i * pitch, 10]);
const lines = (p) => p.text.split("\n");
const words = (t) => t.split(/\s+/).filter(Boolean);

test("A: a gap over 1.5x the line pitch is a paragraph break; the line pitch itself is not", () => {
  const rows = [...body(4), ...body(4, 700 - 3 * 14 - 14 * 2, 14, "second")]; // a 2-line gap before "second"
  const { pages, report } = layoutPages([page(rows)]);
  const l = lines(pages[0]);
  assert.equal(l.filter((x) => x === "").length, 1, "exactly one blank line");
  assert.equal(l[4], "");
  assert.equal(report.breaksAdded, 1);
  // exactly at the ratio is not a break; over it is
  const edge = (gap) => layoutPages([page([...body(4), ["next", 700 - 3 * 14 - gap, 10], ...body(3, 700 - 3 * 14 - gap - 14)])]).pages[0].text.includes("\n\n");
  assert.equal(BREAK_RATIO, 1.5);
  assert.equal(edge(21), false, "1.5x exactly is not a break");
  assert.equal(edge(21.5), true);
});

test("A: no blank line for a column jump (y goes UP) or when the pitch cannot be known", () => {
  const up = layoutPages([page([...body(3), ["column two", 700, 10], ...body(2, 686, 14, "c2")])]).pages[0];
  assert.ok(!up.text.includes("\n\n"), "a jump back up the page is not a gap");
  const one = layoutPages([page([["only line", 700, 10]])]).pages[0];
  assert.equal(one.text, "only line");
});

test("B: a line 1.2x the body size is a heading, however short: one word is enough", () => {
  const rows = [["Introduction", 740, 15], ...body(8, 700)];
  const { pages, report } = layoutPages([page(rows)]);
  assert.deepEqual(pages[0].headings, [0]);
  assert.equal(lines(pages[0])[0], "Introduction");
  assert.equal(lines(pages[0])[1], "", "a blank line after it isolates it");
  assert.equal(report.headingsFound, 1);
});

test("B: a heading gets a blank line before it, even when the gap above is only a line", () => {
  const rows = [...body(4), ["Methods", 700 - 3 * 14 - 16, 15], ...body(4, 700 - 3 * 14 - 16 - 16)];
  const p = layoutPages([page(rows)]).pages[0];
  const i = lines(p).indexOf("Methods");
  assert.equal(lines(p)[i - 1], "");
  assert.equal(lines(p)[i + 1], "");
  assert.deepEqual(p.headings, [i]);
});

test("B: bold at body size is a heading ONLY when it stands alone; a bold label inside a paragraph is not", () => {
  const alone = [...body(3), ["Scope", 700 - 3 * 14 - 30, 10, true], ...body(3, 700 - 3 * 14 - 30 - 28)];
  assert.equal(layoutPages([page(alone)]).pages[0].headings.length, 1);
  const inline = [...body(3), ["Note", 700 - 3 * 14, 10, true], ...body(3, 700 - 4 * 14)];
  const r = layoutPages([page(inline)]);
  assert.equal(r.report.headingsFound, 0, "no gap above or below: a run-in label, not a heading");
  assert.equal(r.pages[0].headings, null, "and nothing stood out, so the page is not judged at all");
});

test("B: a line that ends like a sentence, has no letters, or is far too long is never a heading", () => {
  const rows = [["This is large but ends like a sentence.", 740, 15], ["12345", 720, 15], ["x ".repeat(30).trim() + " large", 760, 15], ["Real Heading", 780, 15], ...body(6)];
  const p = layoutPages([page(rows)]).pages[0];
  assert.equal(p.headings.length, 1);
  assert.equal(lines(p)[p.headings[0]], "Real Heading");
});

test("B: a heading that wraps onto two lines is ONE heading, joined with a space (the words are the same)", () => {
  const rows = [["A Very Long Title That Wraps", 760, 18], ["Onto A Second Line", 738, 18], ...body(6)];
  const p = layoutPages([page(rows)]).pages[0];
  assert.equal(lines(p)[0], "A Very Long Title That Wraps Onto A Second Line");
  assert.deepEqual(p.headings, [0]);
});

test("B: when no line stands out the page is NOT JUDGED (null), so the reader's old inference still runs", () => {
  const { pages, report } = layoutPages([page(body(6)), page(body(6))]);
  assert.equal(pages[0].headings, null);
  assert.equal(pages[1].headings, null);
  assert.match(report.headingsNotJudged, /no line stood out/);
});

test("B: judged means [] on a page with none, and a list on a page with some", () => {
  const { pages } = layoutPages([page([["Heading One", 740, 16], ...body(5)]), page(body(5))]);
  assert.deepEqual(pages[0].headings, [0]);
  assert.deepEqual(pages[1].headings, []);
});

test("B: if a quarter of the document's lines look like headings the fonts are saying nothing: judge none", () => {
  const rows = Array.from({ length: 10 }, (_, i) => [`Big line ${i}`, 780 - i * 40, 16]);
  const { pages, report } = layoutPages([page([...rows, ...body(10, 360)])]);
  assert.equal(pages[0].headings, null);
  assert.match(report.headingsNotJudged, /look(ed)? like headings/);
});

test("B: the same heading-shaped line on many pages is a RUNNING HEADER and is left as text", () => {
  const mk = (extra) => page([["ACME Confidential", 770, 14, true], ...(extra ? [[extra, 740, 16]] : []), ...body(6, 700)]);
  const { pages, report } = layoutPages([mk("Chapter One"), mk(), mk(), mk(), mk()]);
  assert.equal(report.runningHeadersLeft, 5, "one per page that carries it");
  assert.ok(pages[1].text.includes("ACME Confidential"), "the words are still there");
  assert.deepEqual(pages[0].headings.map((i) => lines(pages[0])[i]), ["Chapter One"]);
});

test("C: a number alone in the bottom margin equal to its page number is dropped, and COUNTED, once three pages agree", () => {
  const mk = (n) => page([...body(6), [String(n), 40, 8.5]]);
  const { pages, report } = layoutPages([mk(1), mk(2), mk(3), mk(4)]);
  for (const p of pages) assert.ok(!/(^|\n)\d\s*$/.test(p.text), "the number is gone");
  assert.equal(report.furnitureDropped, 4);
  assert.equal(report.furnitureOffset, 0);
  assert.match(describeLayout(report), /4 lines dropped/);
});

test("C: a constant offset (the numbering starts at 3) is found; a number that disagrees is left alone", () => {
  const mk = (n) => page([...body(6), [String(n), 40, 8.5]]);
  const { pages, report } = layoutPages([mk(3), mk(4), mk(5), mk(99)]);
  assert.equal(report.furnitureOffset, 2);
  assert.equal(report.furnitureDropped, 3);
  assert.ok(pages[3].text.endsWith("99"), "page 4 says 99: not its number, so it stays");
});

test("C: two pages agreeing is not enough; nothing is dropped and the report says none found", () => {
  const mk = (n) => page([...body(6), [String(n), 40, 8.5]]);
  const { pages, report } = layoutPages([mk(1), mk(2)]);
  assert.equal(report.furnitureDropped, 0);
  assert.ok(pages[0].text.endsWith("1"));
  assert.match(describeLayout(report), /page numbers: none found/);
});

test("C: a number in the MIDDLE of the page, or mixed with words, is never furniture", () => {
  const mk = (n) => page([...body(3), [String(n), 300, 10], ["Page " + n, 40, 8.5], ...body(3, 600)]);
  const { report, pages } = layoutPages([mk(1), mk(2), mk(3), mk(4)]);
  assert.equal(report.furnitureDropped, 0);
  assert.ok(pages[0].text.includes("Page 1"));
});

test("C: at most one line per page, even if two margin numbers carry the offset", () => {
  const mk = (n) => page([[String(n), 780, 8], ...body(4), [String(n), 40, 8]]);
  const { report } = layoutPages([mk(1), mk(2), mk(3)]);
  assert.equal(report.furnitureDropped, 3);
});

test("THE INVARIANT: over random pages the new words are the old words in order, minus lines of only digits, and nothing is added", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let run = 0; run < 300; run++) {
    const nPages = 1 + Math.floor(rnd() * 6);
    const ps = Array.from({ length: nPages }, (_, pi) => {
      const rows = [];
      let y = 760;
      const n = 1 + Math.floor(rnd() * 14);
      for (let i = 0; i < n; i++) {
        y -= 8 + Math.floor(rnd() * 40);
        const kind = rnd();
        const text = kind < 0.1 ? String(Math.floor(rnd() * 999)) : kind < 0.2 ? `Heading ${i}` : `word${Math.floor(rnd() * 99)} another ${i} line, ends here${rnd() < 0.5 ? "." : ""}`;
        rows.push([text, Math.max(20, y), rnd() < 0.15 ? 16 : 10, rnd() < 0.2]);
      }
      if (rnd() < 0.7) rows.push([String(pi + 1), 30, 8]);
      return page(rows);
    });
    const old = ps.map((p) => linesOf(p.items).map((l) => l.text).join("\n"));
    const { pages, report } = layoutPages(ps);
    let removed = 0;
    pages.forEach((p, i) => {
      const ow = words(old[i]);
      const nw = words(p.text);
      let j = 0;
      const left = [];
      for (const w of ow) (j < nw.length && nw[j] === w) ? j++ : left.push(w);
      assert.equal(j, nw.length, `run ${run} page ${i}: the new text has something the old does not`);
      assert.ok(left.every((w) => /^\d+$/.test(w)), `run ${run}: only digits may be removed`);
      removed += left.length;
      for (const h of p.headings ?? []) assert.ok(h >= 0 && h < p.text.split("\n").length && p.text.split("\n")[h] !== "", "a heading index points at a real line");
    });
    // Words that are only digits may legitimately also come from body lines that were never furniture, so what is checked is the direction: every removal is counted as furniture.
    assert.equal(removed, report.furnitureDropped, `run ${run}: every removed word is a counted furniture line`);
  }
});

test("CITATIONS: a chunk's page is its row's page, and the layout leaves the same chunks on the same pages (a blank line is whitespace to the chunker)", () => {
  const rows = (p) => [["Introduction", 760, 16], ...Array.from({ length: 30 }, (_, i) => [`Sentence ${p}-${i} says something fairly long about the topic at hand. It continues.`, 730 - i * 20, 10])];
  const ps = [1, 2, 3, 4].map((p) => page([...rows(p), [String(p), 40, 8]]));
  const old = ps.map((p) => linesOf(p.items).map((l) => l.text).join("\n"));
  const laid = layoutPages(ps).pages.map((p) => p.text);
  const co = chunkPages(old.map((text, i) => ({ page: i + 1, text })));
  const cn = chunkPages(laid.map((text, i) => ({ page: i + 1, text })));
  assert.deepEqual(cn.map((c) => c.page), co.map((c) => c.page), "the page of every chunk, in order");
});

/* ------------------------------------------------------------------ applyLayout: it must never cost the document */
import { applyLayout } from "./pdf-layout.ts";

test("applyLayout: if reading or laying out THROWS, the plain text goes in unchanged, nothing is judged, and it says so", async () => {
  const plain = ["page one text", "page two text"];
  const boom = await applyLayout(plain, async () => { throw new Error("pdf.js fell over"); });
  assert.deepEqual(boom.texts, plain);
  assert.deepEqual(boom.headings, [null, null]);
  assert.equal(boom.failed, true);
  assert.match(boom.note, /layout: FAILED \(Error: pdf\.js fell over\), plain text used/);
  const said = [];
  await applyLayout(plain, async () => { throw new Error("x"); }, undefined, (l) => said.push(l));
  assert.equal(said.length, 1, "a failure is logged, once");
  assert.match(said[0], /FAILED \(Error: x\)/);
  const bad = await applyLayout(plain, async () => ({ pages: [page(body(3)), page(body(3))], weightlessPages: 0 }), () => { throw new TypeError("layout bug"); });
  assert.deepEqual(bad.texts, plain);
  assert.match(bad.note, /FAILED \(TypeError: layout bug\)/);
});

test("applyLayout: a disagreement in page counts is not trusted: plain text, and it says so", async () => {
  const said = [];
  const r = await applyLayout(["a", "b", "c"], async () => ({ pages: [page(body(3))], weightlessPages: 0 }), undefined, (l) => said.push(l));
  assert.equal(said.length, 1);
  assert.equal(r.failed, true);
  assert.match(r.note, /SKIPPED \(page counts disagree: 1 against 3\)/);
  assert.deepEqual(r.texts, ["a", "b", "c"]);
});

test("applyLayout: success returns the laid-out text, the headings, and a note that counts what was done and what could not be weighed", async () => {
  const r = await applyLayout(["x", "y", "z"], async () => ({ pages: [1, 2, 3].map((n) => page([[`Heading number ${["one", "two", "three"][n - 1]}`, 760, 16], ...body(5), [String(n), 40, 8]])), weightlessPages: 2 }));
  assert.equal(r.failed, false);
  assert.match(r.note, /^layout: page numbers: 3 lines dropped.*headings: 3 on 3 pages.*; 2 pages read by size only$/);
  assert.deepEqual(r.headings, [[0], [0], [0]]);
});

/* ------------------------------------------------------------------ boundaries, in plain numbers (each closes a mutant that survived the first pass) */
const heads = (p) => (p.headings ?? []).map((i) => lines(p)[i]);
const item = (str, y, height, bold = false, hasEOL = false) => ({ str, y, height, bold, hasEOL });

test("B: 1.1x the body size is NOT a heading; 1.2x is", () => {
  assert.equal(layoutPages([page([["Slightly Big", 740, 11], ...body(8)])]).report.headingsFound, 0);
  assert.equal(layoutPages([page([["Big Enough", 740, 12], ...body(8)])]).report.headingsFound, 1);
});

test("B: bold SMALLER than the body (a caption, a footnote) is never a heading, even alone", () => {
  assert.equal(layoutPages([page([...body(3), ["Fig caption", 700 - 3 * 14 - 30, 8, true], ...body(3, 700 - 3 * 14 - 58)])]).report.headingsFound, 0);
});

test("B: bold at body size needs space ABOVE and BELOW; either alone is not enough", () => {
  const onlyAbove = [...body(3), ["Lonely", 642, 10, true], ...body(3, 628)];
  const onlyBelow = [...body(3), ["Lonely", 658, 10, true], ...body(3, 628)];
  assert.equal(layoutPages([page(onlyAbove)]).report.headingsFound, 0, "space above only");
  assert.equal(layoutPages([page(onlyBelow)]).report.headingsFound, 0, "space below only");
});

test("B: a line only partly bold is not a bold line (a bold word inside a sentence)", () => {
  const mixed = { view: VIEW, items: [item("A single ", 740, 10, false), item("bold", 740, 10, true), item(" word among many plain ones here", 740, 10, false, true), ...body(8).map(([s, y, h]) => item(s, y, h, false, true))] };
  assert.equal(layoutPages([mixed]).report.headingsFound, 0);
  const allBold = { view: VIEW, items: [item("Whole Line Bold", 740 - 0, 10, true, true), ...[0, 1, 2].map((i) => item(`body ${i} of the paragraph text`, 700 - i * 14, 10, false, true)), item("Another Bold Line", 600, 10, true, true), item("last body line of the paragraph", 570, 10, false, true), ...Array.from({ length: 12 }, (_, i) => item(`trailing body ${i} text`, 556 - i * 14, 10, false, true))] };
  assert.ok(layoutPages([allBold]).report.headingsFound >= 1, "a wholly bold standing-alone line is");
});

test("B: a long line is not a heading: 12 words of nine letters is over 100 characters", () => {
  const long = Array.from({ length: 12 }, () => "Wonderful").join(" ");
  assert.ok(long.length > 100 && long.split(" ").length <= 12);
  assert.equal(layoutPages([page([[long, 740, 16], ...body(8)])]).report.headingsFound, 0);
});

test("B: two consecutive big lines of DIFFERENT sizes are two headings, not one wrapped heading", () => {
  const p = layoutPages([page([["Chapter Title", 760, 20], ["Subtitle Here", 738, 14], ...body(8)])]);
  assert.equal(p.report.headingsFound, 2);
  assert.deepEqual(heads(p.pages[0]), ["Chapter Title", "Subtitle Here"]);
});

test("B: a wrapped heading that joins to more than 14 words is refused whole, and its words stay as plain text", () => {
  const ten = (w) => Array.from({ length: 10 }, (_, i) => `${w}${i}`).join(" ");
  const p = layoutPages([page([[ten("a"), 760, 18], [ten("b"), 738, 18], ...body(8)])]);
  assert.equal(p.report.headingsFound, 0);
  assert.ok(p.pages[0].text.includes("a0") && p.pages[0].text.includes("b9"));
});

test("B: a heading on 3 of 20 pages is a heading; the same line on 3 of 5 is a running header", () => {
  const mk = (n, has) => page([...(has ? [["Recurring Title", 750, 16]] : []), ...body(6), [String(n), 40, 8]]);
  const spread = layoutPages(Array.from({ length: 20 }, (_, i) => mk(i + 1, i < 3)));
  assert.equal(spread.report.runningHeadersLeft, 0, "3 of 20 is 15%: real headings");
  assert.equal(spread.report.headingsFound, 3);
  const dense = layoutPages(Array.from({ length: 5 }, (_, i) => mk(i + 1, i < 3)));
  assert.equal(dense.report.runningHeadersLeft, 3);
  assert.match(describeLayout(dense.report), /3 running headers left as text/);
});

test("C: a number mid-page high up (not in a margin) is not furniture", () => {
  const mk = (n) => page([...body(4), [String(n), 300, 10], ...body(3, 250)]);
  assert.equal(layoutPages([mk(1), mk(2), mk(3), mk(4)]).report.furnitureDropped, 0);
});

test("C: only 1 to 4 digits: a five-digit number in the margin is not a page number", () => {
  const mk = (n) => page([...body(6), [String(12344 + n), 40, 8]]);
  const r = layoutPages([mk(1), mk(2), mk(3), mk(4)]);
  assert.equal(r.report.furnitureDropped, 0);
  assert.ok(r.pages[0].text.endsWith("12345"));
});

test("A: the pitch of a page with only a couple of gaps comes from the DOCUMENT, so a lone paragraph gap is still seen", () => {
  const steady = page(body(10));
  const sparse = page([["first line here", 700, 10], ["second line here", 672, 10]]);
  const { pages } = layoutPages([steady, sparse]);
  assert.equal(lines(pages[1]).length, 3, "a 30-unit gap against a 14-unit document pitch is a paragraph break");
});

test("A: gaps between lines of DIFFERENT sizes do not set the pitch (a heading's gap is not the line spacing)", () => {
  const steady = page(body(4));
  const alternating = page([["small one", 700, 10], ["BIGGER ONE", 670, 16], ["small two", 640, 10], ["BIGGER TWO", 610, 16], ["small three", 580, 10], ["BIGGER THREE", 550, 16]]);
  const { pages } = layoutPages([steady, alternating]);
  assert.ok(lines(pages[1]).includes(""), "30-unit gaps against the document's 14 are breaks");
});

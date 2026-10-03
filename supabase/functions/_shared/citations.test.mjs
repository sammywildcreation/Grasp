import { groupSweepPages, resolveSweepReply, batchAt, chunkPages, pagesCovered, renderChunks, resolveCitations, sectionsForBatch } from "./citations.ts";
import assert from "node:assert/strict";

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

console.log("chunking");
t("a chunk never spans a page", () => {
  const pages = [
    { page: 1, text: "Alpha one. Alpha two." },
    { page: 2, text: "Beta one. Beta two." },
  ];
  const chunks = chunkPages(pages, 1200);
  for (const c of chunks) {
    const onPage = pages.find(p => p.page === c.page).text;
    assert.ok(onPage.includes(c.text.split(" ")[0]), `chunk ${c.id} text not from page ${c.page}`);
  }
  assert.equal(new Set(chunks.map(c => c.page)).size, 2);
});

t("a long page yields several chunks, all same page", () => {
  const long = Array.from({length: 40}, (_,i)=>`Sentence number ${i} about impact measurement.`).join(" ");
  const chunks = chunkPages([{ page: 7, text: long }], 200);
  assert.ok(chunks.length > 1, "expected multiple chunks");
  assert.ok(chunks.every(c => c.page === 7));
  assert.ok(chunks.every(c => c.text.length <= 200), "chunk over maxChars");
});

t("a single sentence longer than a chunk is hard split", () => {
  const chunks = chunkPages([{ page: 3, text: "x".repeat(500) }], 200);
  assert.equal(chunks.length, 3);
  assert.ok(chunks.every(c => c.page === 3));
});

t("blank pages produce no chunks", () => {
  const chunks = chunkPages([{ page: 1, text: "   " }, { page: 2, text: "Real text." }]);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].page, 2);
});

t("ids are sequential and carry no page information", () => {
  const chunks = chunkPages([{ page: 11, text: "A." }, { page: 99, text: "B." }]);
  assert.deepEqual(chunks.map(c => c.id), ["c001", "c002"]);
  for (const c of chunks) assert.ok(!c.id.includes(String(c.page)), `id ${c.id} leaks page ${c.page}`);
});

console.log("citation resolution");
const chunks = chunkPages([
  { page: 4, text: "Impact measurement is how you prove change." },
  { page: 9, text: "An output is what you produce." },
]);

t("a valid chunk id maps to its real page", () => {
  const r = resolveCitations([{ heading: "H", body: "B", chunk_id: "c002" }], chunks);
  assert.equal(r.accepted.length, 1);
  assert.deepEqual(r.accepted[0].cite, { page: 9 });
  assert.equal(r.rejectionRate, 0);
});

t("an invented chunk id is rejected", () => {
  const r = resolveCitations([{ heading: "H", body: "B", chunk_id: "c999" }], chunks);
  assert.equal(r.accepted.length, 0);
  assert.equal(r.rejected[0].reason, "unknown chunk_id");
  assert.equal(r.rejectionRate, 1);
});

t("a model writing a page number instead of a chunk id is rejected", () => {
  const r = resolveCitations([{ heading: "H", body: "B", chunk_id: "page 9" }], chunks);
  assert.equal(r.accepted.length, 0);
  assert.equal(r.rejected[0].reason, "unknown chunk_id");
});

t("a missing chunk id is rejected, not defaulted", () => {
  for (const bad of [undefined, null, "", 4, {}]) {
    const r = resolveCitations([{ heading: "H", body: "B", chunk_id: bad }], chunks);
    assert.equal(r.accepted.length, 0, `accepted chunk_id=${JSON.stringify(bad)}`);
  }
});

t("rejection rate is a real fraction", () => {
  const r = resolveCitations([
    { heading: "A", body: "B", chunk_id: "c001" },
    { heading: "C", body: "D", chunk_id: "c404" },
    { heading: "E", body: "F", chunk_id: "c002" },
    { heading: "G", body: "H", chunk_id: "nope" },
  ], chunks);
  assert.equal(r.accepted.length, 2);
  assert.equal(r.rejected.length, 2);
  assert.equal(r.rejectionRate, 0.5);
});

t("empty model output is not a division by zero", () => {
  const r = resolveCitations([], chunks);
  assert.equal(r.rejectionRate, 0);
});

t("prompt shows ids and text only", () => {
  const out = renderChunks(chunks);
  assert.ok(out.includes("[c001]"));
  assert.ok(!/page/i.test(out), "prompt leaks the word page");
});


console.log("batching");
const many = chunkPages(
  Array.from({ length: 12 }, (_, i) => ({ page: i + 1, text: `Page ${i + 1} sentence one. Page ${i + 1} sentence two.` })),
);

t("chunking is deterministic, so a cursor is enough to resume", () => {
  const again = chunkPages(
    Array.from({ length: 12 }, (_, i) => ({ page: i + 1, text: `Page ${i + 1} sentence one. Page ${i + 1} sentence two.` })),
  );
  assert.deepEqual(again.map(c => c.id + ":" + c.page), many.map(c => c.id + ":" + c.page));
});

t("batches tile the document with no gaps or overlaps", () => {
  const size = 5;
  const seen = [];
  for (let cursor = 0; cursor < many.length; cursor += size) {
    seen.push(...batchAt(many, cursor, size).map(c => c.id));
  }
  assert.deepEqual(seen, many.map(c => c.id));
});

t("a section resolves to a real page in a later batch", () => {
  const batch = batchAt(many, 5, 5);
  const target = batch[2];
  const r = resolveCitations([{ heading: "H", body: "B", chunk_id: target.id }], batch);
  assert.equal(r.accepted.length, 1);
  assert.deepEqual(r.accepted[0].cite, { page: target.page });
});

t("citing a chunk from another batch is rejected, not silently resolved", () => {
  const batch = batchAt(many, 5, 5);
  const elsewhere = many[0]; // real chunk, but not in this batch
  const r = resolveCitations([{ heading: "H", body: "B", chunk_id: elsewhere.id }], batch);
  assert.equal(r.accepted.length, 0, "a chunk the model never saw must not resolve");
  assert.equal(r.rejected[0].reason, "unknown chunk_id");
});

t("pagesCovered counts distinct pages, for scaling the ask", () => {
  assert.equal(pagesCovered(batchAt(many, 0, 5)), 5);
  assert.equal(pagesCovered([many[0], many[0]]), 1);
});

console.log("sections per batch");
t("never fewer sections than pages — the invariant that broke", () => {
  for (let pages = 1; pages <= 20; pages++) {
    assert.ok(
      sectionsForBatch(pages) >= pages,
      `${pages} pages allowed only ${sectionsForBatch(pages)} sections`,
    );
  }
});

t("a sparse eight-page batch can represent all eight", () => {
  // One chunk per page, BATCH_SIZE 8. The old rule allowed 6.
  assert.equal(sectionsForBatch(8), 8);
});

t("the 1.5x ratio still governs dense batches", () => {
  assert.equal(sectionsForBatch(2), 3);
  assert.equal(sectionsForBatch(3), 5);
  assert.equal(sectionsForBatch(4), 6);
});

t("the ratio is capped at six, the floor is not", () => {
  assert.equal(sectionsForBatch(5), 6);
  assert.equal(sectionsForBatch(6), 6);
  assert.equal(sectionsForBatch(7), 7);
});

t("halving a batch always asks for less", () => {
  // The truncation backstop must actually shrink the request each time.
  let size = 8;
  let previous = Infinity;
  for (;;) {
    const asked = sectionsForBatch(size);
    assert.ok(asked < previous, `${size} pages asked for ${asked}, not less than ${previous}`);
    previous = asked;
    if (size <= 1) break;
    size = Math.max(1, Math.floor(size / 2));
  }
});

t("a single page still gets at least one section", () => {
  assert.equal(sectionsForBatch(1), 2);
  assert.ok(sectionsForBatch(0) >= 1);
});

console.log("sweep grouping");
const sweepChunks = [
  ...[3, 5, 9, 12, 13, 14, 20, 21].map((p, i) => ({ id: `c${i + 1}`, page: p, text: "x" })),
  { id: "c9", page: 9, text: "y" }, { id: "c10", page: 9, text: "z" },
];
t("pages share a call, in page order, up to the page cap", () => {
  const g = groupSweepPages([21, 3, 5, 12], sweepChunks, 3, 99);
  assert.deepEqual(g, [[3, 5, 12], [21]]);
});
t("the chunk cap closes a group before the page cap", () => {
  // page 9 has three chunks; 3 + 9 = 4 chunks, adding 5 (1 more) = 5 > 4
  const g = groupSweepPages([3, 9, 5], sweepChunks, 6, 4);
  assert.deepEqual(g, [[3, 5], [9]]);
});
t("a page is never split, and an oversized page still gets a group", () => {
  const g = groupSweepPages([9, 12], sweepChunks, 6, 2);
  assert.deepEqual(g, [[9], [12]]);
});
t("a page with no chunks is dropped, not asked about", () => {
  assert.deepEqual(groupSweepPages([3, 99], sweepChunks), [[3]]);
});
t("nothing to sweep is no groups", () => {
  assert.deepEqual(groupSweepPages([], sweepChunks), []);
});

console.log("reading a sweep reply");
const rc = [
  { id: "c001", page: 13, text: "a" }, { id: "c002", page: 14, text: "b" },
  { id: "c003", page: 20, text: "c" },
];
const sec = (chunk_id) => ({ heading: "H", body: "B", chunk_id });
t("a page with a section is answered and accepted, citing its own page", () => {
  const out = resolveSweepReply({ pages: [{ page: 13, section: sec("c001") }] }, [13], rc);
  assert.equal(out[0].answered, true);
  assert.equal(out[0].accepted[0].cite.page, 13);
});
t("an explicit null is an answer, with nothing accepted", () => {
  const out = resolveSweepReply({ pages: [{ page: 14, section: null }] }, [14], rc);
  assert.deepEqual([out[0].answered, out[0].accepted.length], [true, 0]);
});
t("a page the model never mentioned is NOT answered", () => {
  const out = resolveSweepReply({ pages: [{ page: 13, section: sec("c001") }] }, [13, 14], rc);
  assert.equal(out[1].answered, false);
  assert.equal(out[1].accepted.length, 0);
});
t("a section citing another page's chunk is rejected, not credited", () => {
  const out = resolveSweepReply({ pages: [{ page: 13, section: sec("c002") }] }, [13], rc);
  assert.deepEqual([out[0].answered, out[0].accepted.length], [true, 0]);
});
t("an invented chunk id is rejected", () => {
  const out = resolveSweepReply({ pages: [{ page: 13, section: sec("c999") }] }, [13], rc);
  assert.equal(out[0].accepted.length, 0);
});
t("unasked page keys are ignored and a repeated key takes its first entry", () => {
  const out = resolveSweepReply({ pages: [
    { page: 99, section: sec("c001") },
    { page: 20, section: sec("c003") }, { page: 20, section: null },
  ] }, [20], rc);
  assert.equal(out.length, 1);
  assert.equal(out[0].accepted.length, 1);
});
t("a malformed reply answers nothing instead of throwing", () => {
  for (const bad of [{}, { pages: "x" }, { pages: [null, 3, "z"] }]) {
    assert.deepEqual(resolveSweepReply(bad, [13], rc).map((o) => o.answered), [false]);
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

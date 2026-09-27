import { batchAt, chunkPages, pagesCovered, renderChunks, resolveCitations, sectionsForBatch } from "./citations.ts";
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

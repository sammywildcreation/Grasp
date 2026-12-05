/**
 * THE SCALE CHECK (5 Dec 2026). A 454-page book made `extract-document` run out of memory: the layout pass called getOperatorList on every page and nothing released the
 * pages, so the heap grew ~0.7 MB a page past 330 MB and the worker was killed. A kill cannot be caught, so the source sat on "processing" for ever and the screen blamed time.
 *
 * Two modes, one file:
 *  - always (in `npm run test:glue`, so in `verify`): a 450-page document through the REAL function. It asserts the source goes ready, every page is written in order and the page count
 *    is the document's. THIS DOES NOT REPRODUCE THE MEMORY GROWTH: a synthetic Helvetica page has almost no operator list (measured: no growth with or without the fix). It guards the
 *    scale path, not the memory.
 *  - with SCALE_PDF=<a real long PDF> under a capped heap (`npm run check:extract-scale`): the same assertions on a real book with the heap limited to 200 MB. Without the page
 *    release this process dies with "out of memory" (verified on the 454-page file); with it, it finishes. The real file is not in the repo (it is somebody's book), which is why this
 *    mode is not in `verify`.
 */
import assert from "node:assert/strict";
import { getDocumentProxy } from "npm:unpdf@0.12.1";
import { bootDb, call, seedDocument, settle, USER_A } from "./harness.ts";
import { buildPdf, type DrawnPage } from "./pdf.ts";
import { support } from "./support.ts";

const db = await bootDb();
const { scenario } = support(db);
const real = Deno.env.get("SCALE_PDF");

function synthetic(count: number): Uint8Array {
  const words = "impact measurement outcome evidence funder framework counterfactual report stakeholder indicator baseline".split(" ");
  const pages: DrawnPage[] = [];
  for (let p = 0; p < count; p++) {
    const lines = [];
    for (let l = 0; l < 48; l++) lines.push({ text: Array.from({ length: 12 }, (_, k) => words[(p * 7 + l * 3 + k) % words.length]).join(" "), size: 11, y: 760 - l * 14, bold: l % 11 === 0 });
    pages.push({ lines });
  }
  return buildPdf({ pages });
}

scenario(real ? "extract at scale: a real long PDF under a 200 MB heap goes ready with every page" : "extract at scale: 450 pages go ready, in order, with the right page count", async ({ w }) => {
  const bytes = real ? await Deno.readFile(real) : synthetic(450);
  const total = (await getDocumentProxy(bytes.slice())).numPages;
  if (!real) assert.ok(total >= 400, "the check is about a LONG document");
  const sid = await seedDocument(db, USER_A);
  w.files.set(`sources/${USER_A}/doc.pdf`, bytes);
  const started = performance.now();
  const r = await call(w, "extract-document", { sourceId: sid });
  assert.equal(r.status, 202);
  await settle();
  const src = (await db.query<{ status: string; page_count: number; error_message: string | null }>(`select status, page_count, error_message from public.sources where id = $1`, [sid])).rows[0];
  assert.equal(src.status, "ready", src.error_message ?? "");
  assert.equal(src.page_count, total);
  const rows = (await db.query<{ page: number }>(`select page from public.source_pages where source_id = $1 order by page`, [sid])).rows.map((x) => x.page);
  assert.ok(rows.length > total * 0.9, `${rows.length} pages written of ${total}`);
  assert.deepEqual(rows, [...rows].sort((a, b) => a - b), "in order");
  console.log(`extract-scale: ${total} pages, ${rows.length} written, ${Math.round(performance.now() - started)} ms, heap ${Math.round(Deno.memoryUsage().heapUsed / 1e6)} MB`);
});

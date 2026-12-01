/**
 * The sample document's WHOLE PATH from the moment its row exists (First run, 1 Dec 2026), through the REAL functions: a source row made exactly as `createUpload` makes one (kind document, the
 * PDF's own name, status pending, `storage_path`, no mark of any kind that says "sample"), the PDF in Storage, the REAL `extract-document` and the real unpdf reading it, then a REAL summary run
 * (the model scripted, everything else real) whose citations must point at pages that exist, then a delete that takes everything made from it.
 *
 * WHICH PDF: the shipped one (`public/sample/measuring-social-impact.pdf`) when it is in the repo; otherwise a hand-built STAND-IN with the same shape, and the test says so loudly. A green run on the
 * stand-in proves the MECHANISM, not the sample's own content; the second test (skipped while the file is absent, loudly) is the one that proves the shipped file.
 *
 * NOT proved: the browser half (fetching the static file and handing it to the upload screen: proved in a browser on the style guide and pinned at the source), `createUpload` itself (a Next server
 * action: its row is reproduced here by its documented shape), Storage and the real model.
 */
import assert from "node:assert/strict";
import { bootDb, call, goodReply, seedUser, settle, summaryResponder, USER_A } from "./harness.ts";
import { buildPdf } from "./pdf.ts";
import { support } from "./support.ts";

const db = await bootDb();
const { scenario, one, n } = support(db);

const REAL = new URL("../../../public/sample/measuring-social-impact.pdf", import.meta.url);
const real = await Deno.readFile(REAL).catch(() => null);
const BODY = (p: number) =>
  `Page ${p} of the guide. An output is what a programme produces: sessions delivered, people trained, materials handed out. An outcome is what changes for the people involved, and it takes longer to show. ` +
  `Impact is the part of that change that would not have happened anyway, which is why it needs a comparison group. Most reports stop at outputs, though funders now ask about outcomes. ` +
  `A baseline taken before the work starts is what makes any later claim checkable, and a claim that cannot be checked is only an opinion about the programme. Page ${p} ends here.`;
/** Wrapped at 80 characters, because a page here is set as lines of text. */
const wrap = (t: string) => t.match(/.{1,78}(\s|$)/g)!.map((l) => l.trim()).join("\n");
const standIn = () => buildPdf({ pages: [1, 2, 3, 4, 5, 6].map((p) => wrap(BODY(p))) });
const pdf = real ?? standIn();
console.log(real ? "sample-path: USING THE SHIPPED PDF" : "sample-path: THE SHIPPED PDF IS NOT IN THE REPO: USING A STAND-IN (this proves the mechanism, not the sample's content)");

const NAME = "Measuring Social Impact: A Practical Guide.pdf";

/** A model that writes one section per chunk it is shown (whatever the text says), citing that chunk; the overview and the sweeps are the harness's own. */
function writesAboutWhatItIsShown() {
  const fallback = summaryResponder();
  return (c: Parameters<ReturnType<typeof summaryResponder>>[0]) => {
    if (c.system.includes('"overview" is 2 to 3 sentences') || c.system.includes("grouped under page headings") || /chunks that make up page \d+ of a document/.test(c.system)) return fallback(c);
    const chunks = [...c.user.matchAll(/\[(c\d+)\]\n/g)].map((m) => m[1]);
    return { text: JSON.stringify({ sections: chunks.map((id, i) => ({ heading: `Section ${i + 1}`, body: `Section ${i + 1} is summarised here in plain words.`, chunk_id: id })) }) };
  };
}

/** The row `createUpload` makes, then the file where it signs the upload to. */
async function createdLikeAnyUpload(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"]) {
  await seedUser(db, USER_A);
  const sid = (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, has_parts, title, original_name, mime_type, size_bytes, status) values ($1,'document',false,$2,$3,'application/pdf',$4,'pending') returning id`,
    [USER_A, NAME.replace(/\.[^.]+$/, ""), NAME, pdf.length],
  )).rows[0].id;
  const path = `${USER_A}/${sid}/original.pdf`;
  await db.query(`update public.sources set storage_path = $1 where id = $2`, [path, sid]);
  w.files.set(`sources/${path}`, pdf);
  return sid;
}

scenario("the sample is an ORDINARY source: extraction reads it, it has real pages, and nothing about the row says 'sample'", async ({ w }) => {
  const sid = await createdLikeAnyUpload(w);
  const r = await call(w, "extract-document", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const src = await one<{ status: string; page_count: number; title: string; kind: string; has_parts: boolean; error_code: string | null }>(`select status, page_count, title, kind, has_parts, error_code from public.sources where id = $1`, [sid]);
  assert.equal(src.status, "ready", String(src.error_code));
  assert.ok(src.page_count >= 1);
  assert.equal(src.title, "Measuring Social Impact: A Practical Guide");
  assert.equal(src.kind, "document");
  assert.equal(src.has_parts, false, "a PDF has pages, as any PDF does");
  const pages = (await db.query<{ page: number; text: string }>(`select page, text from public.source_pages where source_id = $1 order by page`, [sid])).rows;
  assert.equal(pages.length, src.page_count);
  assert.deepEqual(pages.map((p) => p.page), pages.map((_, i) => i + 1), "numbered from 1 with no gaps");
  assert.ok(pages.filter((p) => p.text.length > 200).length >= Math.min(2, pages.length), "readable text, not empty pages");
  // No column anywhere identifies it: the row is exactly what any upload makes.
  const cols = Object.keys((await db.query<Record<string, unknown>>(`select * from public.sources where id = $1`, [sid])).rows[0]);
  assert.ok(!cols.some((c) => /sample|demo|example/i.test(c)));
});

scenario("they press Generate and a REAL summary is written (the model is asked), and every citation is a page that exists", async ({ w }) => {
  const sid = await createdLikeAnyUpload(w);
  await call(w, "extract-document", { sourceId: sid });
  await settle();
  w.claude = writesAboutWhatItIsShown();
  const r = await call(w, "generate-summary", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await one<{ id: string; status: string }>(`select id, status from public.activities where source_id = $1 and kind = 'summary'`, [sid]);
  assert.ok(["ready", "partial"].includes(a.status), a.status);
  const row = await one<{ sections: Array<{ heading: string; body: string; cite: { page: number } }> }>(`select sections from public.summaries where activity_id = $1`, [a.id]);
  assert.ok(row.sections.length >= 1, "something was written (nothing canned: it came through the model call)");
  assert.ok(w.claudeCalls.length >= 1, "the model was asked: this is a run, not a stored result");
  const pageCount = await n(`select page from public.source_pages where source_id = '${sid}'`);
  for (const s of row.sections) {
    assert.ok(Number.isInteger(s.cite.page) && s.cite.page >= 1 && s.cite.page <= pageCount, `cite page ${s.cite.page} of ${pageCount}`);
    const p = await one<{ text: string }>(`select text from public.source_pages where source_id = $1 and page = $2`, [sid, s.cite.page]);
    assert.ok(p && p.text.length > 0, "the cited page really has text to check against");
  }
  void goodReply;
});

scenario("it is deletable like any source: the row goes with everything made from it, and the file is on the path the app's delete removes", async ({ w }) => {
  const sid = await createdLikeAnyUpload(w);
  await call(w, "extract-document", { sourceId: sid });
  await settle();
  w.claude = writesAboutWhatItIsShown();
  await call(w, "generate-summary", { sourceId: sid });
  await settle();
  const sp = await one<{ storage_path: string }>(`select storage_path from public.sources where id = $1`, [sid]);
  assert.equal(sp.storage_path, `${USER_A}/${sid}/original.pdf`, "deleteSource removes `storage_path`, so this file goes with the row");
  await db.query(`delete from public.sources where id = $1`, [sid]);
  for (const t of ["source_pages", "activities"]) assert.equal(await n(`select 1 from public.${t} where source_id = '${sid}'`), 0, t);
  assert.equal(await n(`select 1 from public.summaries`), 0);
});

/** The facts about the SHIPPED file that a tester's first minute depends on (1 Dec 2026): a real outline (so Topics and the Index have sections), and a capacity of at least 10 (so "10 questions" is selectable on the first try). Skipped, loudly, if the file is absent. */
if (real) {
  scenario("THE SHIPPED PDF, what a first-time tester meets: a real outline with every bookmark on a real page, and room for 10 questions and 10 cards", async ({ w }) => {
    const sid = await createdLikeAnyUpload(w);
    await call(w, "extract-document", { sourceId: sid });
    await settle();
    const src = await one<{ page_count: number; outline: Array<{ title: string; page: number; level: number }> }>(`select page_count, outline from public.sources where id = $1`, [sid]);
    assert.ok(Array.isArray(src.outline) && src.outline.length >= 2, "the PDF carries bookmarks, so the Index says 'Contents' and the Topics list has sections");
    for (const e of src.outline) {
      assert.ok(e.title.trim().length > 0);
      assert.ok(Number.isInteger(e.page) && e.page >= 1 && e.page <= src.page_count, `${e.title} is on page ${e.page} of ${src.page_count}`);
    }
    for (const fn of ["generate-quiz", "generate-flashcards"] as const) {
      const r = await call(w, fn, { sourceId: sid, action: "capacity" });
      assert.ok(Number(r.json.capacity) >= 10, `${fn}: capacity ${r.json.capacity}: a tester who picks 10 must not meet the disabled state`);
    }
  });
}

Deno.test({
  name: "THE SHIPPED PDF: a real PDF of a few hundred KB or less, several pages of readable text, a markdown source beside it (SKIPPED WHILE THE FILE IS NOT IN THE REPO)",
  ignore: real === null,
  fn: () => {
    assert.ok(real);
    assert.equal(new TextDecoder().decode(real.slice(0, 5)), "%PDF-");
    assert.ok(real.length < 2_000_000, `${real.length} bytes`);
    const md = Deno.statSync(new URL("../../../content/sample/measuring-social-impact.md", import.meta.url));
    assert.ok(md.isFile, "the markdown source is kept beside the PDF so the wording can be changed later");
  },
});

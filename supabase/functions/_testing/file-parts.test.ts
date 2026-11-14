/**
 * Word and text FILES under test (13 Nov 2026): the REAL `ingest-text/index.ts` reading REAL files from `_testing/fixtures` (a .docx written by macOS's own
 * writer, one by the `docx` library with headings, lists, a table, a footnote, a header and a footer, an old Word 97 file, text in five encodings) and
 * files made hostile on purpose. A .docx is read by the real `npm:mammoth`, never faked, for the reason unpdf is not (extract.test.ts): a reader's faults
 * live in the parsing.
 *
 * THESE TESTS DEPEND ON mammoth'S BEHAVIOUR (pinned to 1.12.3 in docx-text.ts). A red after a bump may be the reader seeing a document differently.
 *
 * A text file is pasted text that arrived as a file, and a Word file is the same once its words are out, so after the bytes are read it is ONE path. These
 * tests hold the differences (what is read, what is refused, which words say so) and then run a Word file through all three generators to show nothing
 * downstream needed a special case.
 */
import assert from "node:assert/strict";
import { zipSync } from "npm:fflate@0.8.2";
import { bootDb, call, seedUser, settle, summaryResponder, USER_A, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { support } from "./support.ts";
import { buildPdf } from "./pdf.ts";
import { QUIZ, CARDS } from "../_shared/run-rig.mjs";
import { readDocx, MAX_DOCUMENT_XML_BYTES } from "../_shared/docx-text.ts";
import { cutParts, FILE_REFUSALS, MAX_DOCX_BYTES, MAX_TXT_BYTES, MAX_FILE_TEXT_CHARS, MAX_TEXT_CHARS, paragraphsOf, normaliseText } from "../_shared/text-parts.ts";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);
const FN = "ingest-text" as const;

const fixture = (name: string) => Deno.readFile(new URL(`./fixtures/${name}`, import.meta.url));
const dec = new TextDecoder();

type Ext = "docx" | "txt";
const pathFor = (ext: Ext) => `${USER_A}/f/original.${ext}`;

/** A document source as `createUpload` leaves a Word or text file: has_parts, an original_name, a file-derived title. */
async function seedFile(ext: Ext, over: { title?: string; originalName?: string | null } = {}) {
  await seedUser(db, USER_A);
  return (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, has_parts, title, original_name, mime_type, status, storage_path)
     values ($1,'document',true,$2,$3,$4,'pending',$5) returning id`,
    [USER_A, over.title ?? "Quarterly report", over.originalName === undefined ? `Quarterly report.${ext}` : over.originalName,
      ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain", pathFor(ext)],
  )).rows[0].id;
}
const src = (sid: string) => one<{ status: string; title: string; page_count: number | null; error_code: string | null; error_message: string | null }>(
  `select status, title, page_count, error_code, error_message from public.sources where id = $1`, [sid]);
const parts = async (sid: string) => (await db.query<{ page: number; text: string }>(`select page, text from public.source_pages where source_id = $1 order by page`, [sid])).rows;

type W = Parameters<Parameters<typeof scenario>[1]>[0]["w"];
async function ingestFile(w: W, ext: Ext, bytes: Uint8Array, over: { title?: string; originalName?: string | null } = {}) {
  const sid = await seedFile(ext, over);
  w.files.set(`sources/${pathFor(ext)}`, bytes);
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return sid;
}
const allText = async (sid: string) => (await parts(sid)).map((p) => p.text).join("\n\n");

/* ---------------------------------------------------------------------------------- Word files that read */

scenario("docx: a file written by macOS's own writer becomes parts: headings, list items, table cells and accents all there, in order", async ({ w }) => {
  const sid = await ingestFile(w, "docx", await fixture("apple-textutil.docx"));
  const s = await src(sid);
  assert.equal(s.status, "ready", String(s.error_message));
  const t = await allText(sid);
  for (const x of ["Measuring Social Impact", "Outputs, outcomes and impact", "Outputs: workshops held", "Impact: livelihoods improved — über café naïve", "Cell one text", "Cell two text", "Row two B", "“Outputs”"]) {
    assert.ok(t.includes(x), `missing: ${x}`);
  }
  assert.ok(t.indexOf("Measuring Social Impact") < t.indexOf("Outputs, outcomes and impact") && t.indexOf("Cell one text") < t.indexOf("A closing paragraph"), "document order");
  assert.equal(s.page_count, (await parts(sid)).length);
});

scenario("docx: a file from another writer (headings, numbered list, table, footnote, header, footer, Yorùbá) is several numbered parts, whole paragraphs, nothing lost", async ({ w }) => {
  const bytes = await fixture("docx-lib.docx");
  const sid = await ingestFile(w, "docx", bytes);
  const s = await src(sid);
  assert.equal(s.status, "ready", String(s.error_message));
  const rows = await parts(sid);
  assert.ok(rows.length >= 3, `about 12,000 characters is several parts, got ${rows.length}`);
  assert.deepEqual(rows.map((r) => r.page), rows.map((_, i) => i + 1), "numbered from 1");
  const t = await allText(sid);
  assert.ok(t.includes("Ẹ káàbọ̀, ọ̀rẹ́ mi. Café naïve — “quoted”."), "tone marks and curly quotes survive");
  assert.ok(t.includes("Section 1: outputs, outcomes and impact") && t.includes("A numbered point") && t.includes("Cell B1 words"));
  // WHAT IS NOT READ, stated in docx-text.ts and pinned here so a change shows: headers, footers and footnotes are not part of the body.
  assert.ok(!t.includes("RUNNING HEADER") && !t.includes("RUNNING FOOTER"), "headers and footers are not read");
  assert.ok(!t.includes("The footnote text itself"), "footnotes are not read");
  // A part never splits a paragraph, and the parts are exactly what the shared cutter makes of what the reader returned.
  const read = await readDocx(bytes);
  assert.ok(read.ok);
  const expected = cutParts(normaliseText(read.text));
  assert.deepEqual(rows.map((r) => r.text), expected.map((p) => p.text));
  const paras = new Set(paragraphsOf(normaliseText(read.text)));
  for (const r of rows) for (const p of r.text.split("\n\n")) assert.ok(paras.has(p), `a part split a paragraph: ${p.slice(0, 50)}`);
});

scenario("docx: a Word file is a DOCUMENT with parts: kind stays document, has_parts stays true, and no page is written anywhere", async ({ w }) => {
  const sid = await ingestFile(w, "docx", await fixture("apple-textutil.docx"));
  const s = await one<{ kind: string; has_parts: boolean }>(`select kind, has_parts from public.sources where id = $1`, [sid]);
  assert.deepEqual(s, { kind: "document", has_parts: true });
  assert.equal(await n(`select 1 from public.source_pages where source_id = '${sid}'`), 1);
});

/* ------------------------------------------------------------------------------ Word files that do not read */

const failed = async (sid: string, code: string, message: string) => {
  const s = await src(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, code);
  assert.equal(s.error_message, message);
  assert.equal(await n(`select 1 from public.source_pages where source_id = '${sid}'`), 0, "nothing is stored for a file that was refused");
  assert.equal(s.page_count, null);
};

scenario("docx: a Word file with no text at all (empty, or only a picture) says so, in its own words", async ({ w }) => {
  await failed(await ingestFile(w, "docx", await fixture("empty.docx")), "docx_no_text", FILE_REFUSALS.docx_empty);
  await db.exec(`delete from public.sources`);
  await failed(await ingestFile(w, "docx", await fixture("image-only.docx")), "docx_no_text", FILE_REFUSALS.docx_empty);
});

scenario("docx: a file that claims to be .docx and is not says so: plain text, a PDF, a zip that is not Word, an image", async ({ w }) => {
  const cases: [string, Uint8Array][] = [
    ["plain text", new TextEncoder().encode("This is just a text file that someone renamed to .docx, long enough to look like content. ".repeat(5))],
    ["a PDF", buildPdf({ pages: ["A real PDF page of text, renamed to .docx. ".repeat(10)] })],
    ["a zip that is not a Word file", zipSync({ "hello.txt": new TextEncoder().encode("hi") })],
    ["a zip with a word folder but no body", zipSync({ "word/styles.xml": new TextEncoder().encode("<x/>") })],
    ["a zip whose body is not XML at all (the reader itself fails)", zipSync({ "word/document.xml": new TextEncoder().encode("this is not xml, <<< at all") })],
    ["a PNG", Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))],
    ["an empty file", new Uint8Array(0)],
  ];
  for (const [what, bytes] of cases) {
    await db.exec(`delete from public.sources`);
    await failed(await ingestFile(w, "docx", bytes), "not_docx", FILE_REFUSALS.not_docx);
    void what;
  }
});

scenario("docx: a REAL old Word file (.doc) renamed .docx is told it is an older or protected Word file, not that it is not Word", async ({ w }) => {
  await failed(await ingestFile(w, "docx", await fixture("renamed-legacy.docx")), "docx_old_format", FILE_REFUSALS.old_word);
});

scenario("docx: a corrupt zip (a real .docx cut short) is refused as not a Word file; nothing crashes and the source is not left processing", async ({ w }) => {
  const good = await fixture("docx-lib.docx");
  await failed(await ingestFile(w, "docx", good.slice(0, Math.floor(good.length / 2))), "not_docx", FILE_REFUSALS.not_docx);
});

scenario("docx: a file whose body would not fit in memory is refused BEFORE it is unpacked, with the HONEST reason (too large to open, not a character count), quickly", async ({ w }) => {
  // The directory declares the size; a real one this big would cost hundreds of megabytes in the reader (measured), so the guard reads the directory only.
  const huge = zipSync({ "word/document.xml": new Uint8Array(MAX_DOCUMENT_XML_BYTES + 1).fill(0x20) });
  const t0 = performance.now();
  await failed(await ingestFile(w, "docx", huge), "docx_too_big", FILE_REFUSALS.too_big);
  assert.ok(performance.now() - t0 < 3000, "a refusal, not an attempt");
});

scenario("docx: the size guard's boundary: a body of exactly the limit is not refused for size, one byte more is", async ({ w }) => {
  const exact = zipSync({ "word/document.xml": new Uint8Array(MAX_DOCUMENT_XML_BYTES).fill(0x20) });
  const sid = await ingestFile(w, "docx", exact);
  assert.notEqual((await src(sid)).error_code, "docx_too_big", "at the limit it is read (and found to be no Word file), not refused for size");
  assert.equal((await src(sid)).status, "failed");
  await db.exec(`delete from public.sources`);
  const over = await ingestFile(w, "docx", zipSync({ "word/document.xml": new Uint8Array(MAX_DOCUMENT_XML_BYTES + 1).fill(0x20) }));
  assert.equal((await src(over)).error_code, "docx_too_big");
});

scenario("docx: the guard reads the DECLARED unpacked size, not the packed one: a body that packs to almost nothing is still refused", async ({ w }) => {
  const packed = zipSync({ "word/document.xml": new Uint8Array(MAX_DOCUMENT_XML_BYTES * 4).fill(0x20) }, { level: 9 });
  assert.ok(packed.length < 20_000, `the file is tiny (${packed.length} bytes) though what it unpacks to is not`);
  const sid = await ingestFile(w, "docx", packed);
  assert.equal((await src(sid)).error_code, "docx_too_big");
});

scenario("docx: a LONG real Word file (620,000 characters, 8,000 paragraphs) is READ, as parts, now that the cap is a million", async ({ w }) => {
  const sid = await ingestFile(w, "docx", await fixture("wordy-small.docx"));
  const s = await src(sid);
  assert.equal(s.status, "ready", String(s.error_message));
  const rows = await parts(sid);
  assert.ok(rows.length > 150, `${rows.length} parts`);
  assert.equal(s.page_count, rows.length);
});

scenario("docx: more than a million characters (a real Word body, light markup, under the memory guard) is refused with the character sentence and the number enforced", async ({ w }) => {
  const big = await tinyDocx("word ".repeat(MAX_FILE_TEXT_CHARS / 5 + 10));
  await failed(await ingestFile(w, "docx", big), "text_too_long", FILE_REFUSALS.too_long);
  assert.ok(FILE_REFUSALS.too_long.includes(MAX_FILE_TEXT_CHARS.toLocaleString("en-US")));
  assert.ok(!FILE_REFUSALS.too_long.includes("100,000"), "not the paste number");
});

scenario("docx: a Word file with a little text (under the floor) is too short, in the file's words, not the paste box's", async ({ w }) => {
  // The Apple fixture's text is 524 characters: pass; build one with a sentence.
  const tiny = await tinyDocx("Just one short sentence.");
  await failed(await ingestFile(w, "docx", tiny), "text_too_short", FILE_REFUSALS.too_short);
});

/** A real, valid, minimal .docx made by editing a real one's body (the zip and every other part are the real writer's). */
async function tinyDocx(text: string): Promise<Uint8Array> {
  const { unzipSync } = await import("npm:fflate@0.8.2");
  const files = unzipSync(await fixture("apple-textutil.docx"));
  files["word/document.xml"] = new TextEncoder().encode(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`);
  return zipSync(files);
}

scenario("docx: a real Word file over 5MB (a large picture inside) is READ: the Word guard is 20MB, not the text guard's 5MB", async ({ w }) => {
  const { unzipSync } = await import("npm:fflate@0.8.2");
  const files = unzipSync(await fixture("apple-textutil.docx"));
  const picture = new Uint8Array(7 * 1024 * 1024);
  for (let i = 0; i < picture.length; i += 65536) crypto.getRandomValues(picture.subarray(i, Math.min(i + 65536, picture.length)));
  files["word/media/photo.png"] = picture;
  const bytes = zipSync(files, { level: 0 });
  assert.ok(bytes.length > MAX_TXT_BYTES && bytes.length < MAX_DOCX_BYTES, `${bytes.length}: over the TEXT guard, under the WORD one`);
  const sid = await ingestFile(w, "docx", bytes);
  assert.equal((await src(sid)).status, "ready", String((await src(sid)).error_message));
  assert.ok((await allText(sid)).includes("Measuring Social Impact"));
});

scenario("docx: the byte guard is the object's real size, not the client's claim: an over-limit object is refused before it is read", async ({ w }) => {
  const sid = await seedFile("docx");
  await db.query(`update public.sources set size_bytes = 1000 where id = $1`, [sid]); // the client said it was tiny
  w.files.set(`sources/${pathFor("docx")}`, new Uint8Array(MAX_DOCX_BYTES + 1));
  assert.equal((await call(w, FN, { sourceId: sid })).status, 202);
  await settle();
  await failed(sid, "docx_too_big", FILE_REFUSALS.too_big);
});

/* ------------------------------------------------------------------------------------------------ text files */

scenario("txt: UTF-8, UTF-8 with a mark, CRLF, UTF-16 in both byte orders and Windows-1252 each become the same parts, accents intact", async ({ w }) => {
  const reference = await (async () => {
    const sid = await ingestFile(w, "txt", await fixture("utf8.txt"));
    return await allText(sid);
  })();
  assert.ok(reference.includes("Ẹ káàbọ̀ from Yorùbá") && reference.includes("café"), "the reference reads right");
  for (const name of ["utf8-bom.txt", "utf8-crlf.txt", "utf16le-bom.txt", "utf16be-bom.txt"]) {
    await db.exec(`delete from public.sources`);
    const sid = await ingestFile(w, "txt", await fixture(name));
    const s = await src(sid);
    assert.equal(s.status, "ready", `${name}: ${s.error_message}`);
    assert.equal(await allText(sid), reference, name);
    assert.ok(!(await allText(sid)).includes("﻿") && !(await allText(sid)).includes("\r"), `${name}: no mark and no carriage return left`);
  }
  await db.exec(`delete from public.sources`);
  const ansi = await ingestFile(w, "txt", await fixture("cp1252.txt"));
  assert.equal((await src(ansi)).status, "ready");
  assert.ok((await allText(ansi)).includes("café in Lagos, a naïve baseline, and “quoted” words —"), "Windows-1252 read as Windows-1252");
});

scenario("txt: a file named .txt that is not text is refused in the file's words: random bytes, a PNG, a PDF, a real .docx", async ({ w }) => {
  const cases: [string, Uint8Array][] = [
    ["random bytes", await fixture("binary.txt")],
    ["a PNG", Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))],
    ["a PDF", buildPdf({ pages: ["A real PDF page of text. ".repeat(20)] })],
    ["a real .docx", await fixture("docx-lib.docx")],
  ];
  for (const [what, bytes] of cases) {
    await db.exec(`delete from public.sources`);
    await failed(await ingestFile(w, "txt", bytes), "text_not_text", FILE_REFUSALS.not_text);
    void what;
  }
});

scenario("txt: the extension the SERVER set decides the reader: a real .docx stored as original.txt is read as text and refused, never opened as Word", async ({ w }) => {
  await failed(await ingestFile(w, "txt", await fixture("apple-textutil.docx")), "text_not_text", FILE_REFUSALS.not_text);
  await db.exec(`delete from public.sources`);
  await failed(await ingestFile(w, "docx", await fixture("utf8.txt")), "not_docx", FILE_REFUSALS.not_docx);
});

scenario("txt: too short, empty and wordless say what is wrong in the FILE's words; paste keeps the paste box's", async ({ w }) => {
  await failed(await ingestFile(w, "txt", new TextEncoder().encode("A few words only.")), "text_too_short", FILE_REFUSALS.too_short);
  await db.exec(`delete from public.sources`);
  await failed(await ingestFile(w, "txt", new Uint8Array(0)), "text_no_letters", FILE_REFUSALS.no_letters);
  await db.exec(`delete from public.sources`);
  await failed(await ingestFile(w, "txt", new TextEncoder().encode("— — — 12345 !!! ".repeat(40))), "text_no_letters", FILE_REFUSALS.no_letters);
  // The same short text PASTED (no original_name) is told the paste box's sentence.
  await db.exec(`delete from public.sources`);
  const pasted = await ingestFile(w, "txt", new TextEncoder().encode("A few words only."), { originalName: null });
  const s = await src(pasted);
  assert.equal(s.error_code, "text_too_short");
  assert.equal(s.error_message, "That is too short for Grasp to work from. Add a few more sentences.");
});

scenario("txt: over 5MB is refused by the object's real size, over a million characters by the cap, and 150,000 characters (over the PASTE cap) is read", async ({ w }) => {
  await failed(await ingestFile(w, "txt", new Uint8Array(MAX_TXT_BYTES + 1).fill(0x61)), "text_too_long", FILE_REFUSALS.too_long);
  await db.exec(`delete from public.sources`);
  await failed(await ingestFile(w, "txt", new TextEncoder().encode("word ".repeat(MAX_FILE_TEXT_CHARS / 5 + 10))), "text_too_long", FILE_REFUSALS.too_long);
  await db.exec(`delete from public.sources`);
  const mid = Array.from({ length: 60 }, (_, i) => `Paragraph ${i} ` + "word ".repeat(500)).join("\n\n"); // about 150,000 characters: refused as a paste, fine as a file
  const sid = await ingestFile(w, "txt", new TextEncoder().encode(mid));
  assert.equal((await src(sid)).status, "ready", String((await src(sid)).error_message));
  assert.ok((await parts(sid)).length > 20);
  // The SAME text pasted (no original_name) is still held to the paste cap, and is told to upload a file.
  await db.exec(`delete from public.sources`);
  const pasted = await ingestFile(w, "txt", new TextEncoder().encode(mid), { originalName: null });
  assert.equal((await src(pasted)).error_code, "text_too_long");
  assert.match(String((await src(pasted)).error_message), /Upload it as a file instead\./);
});

scenario("txt: a long file is several parts that never split a paragraph, exactly as pasted text is", async ({ w }) => {
  const para = (i: number) => `Paragraph ${i} explains that an output is what you produce and an outcome is what changes for people, and why the difference matters. `.repeat(4).trim();
  const text = Array.from({ length: 30 }, (_, i) => para(i + 1)).join("\n\n");
  const sid = await ingestFile(w, "txt", new TextEncoder().encode(text));
  const rows = await parts(sid);
  assert.ok(rows.length > 1);
  assert.equal(rows.map((r) => r.text).join("\n\n"), text);
  assert.deepEqual(rows.map((r) => r.text), cutParts(text).map((p) => p.text));
});

/* ----------------------------------------------------------------------------------------------- the title */

const titleOrSummary = (title: string, base = summaryResponder()) => (c: ClaudeCall): ClaudeReply =>
  c.system.includes("You name a piece of text") ? { text: title } : base(c);

scenario("file title: Grasp names a Word or text file from what it says, replacing the file-derived name; a bad title leaves the file name", async ({ w }) => {
  w.claude = titleOrSummary("Measuring social impact");
  const sid = await ingestFile(w, "docx", await fixture("docx-lib.docx"));
  assert.equal((await src(sid)).title, "Measuring social impact");
  assert.equal(w.claudeCalls.length, 1);

  for (const reply of ["NONE", "Untitled", "one two three four five six seven"]) {
    await db.exec(`delete from public.sources`);
    w.claude = () => ({ text: reply });
    const s2 = await ingestFile(w, "txt", await fixture("utf8.txt"), { title: "Quarterly report" });
    assert.equal((await src(s2)).title, "Quarterly report", reply);
    assert.equal((await src(s2)).status, "ready");
  }
});

scenario("file title: a name someone set while the text was being read is theirs, and the model's title does not replace it", async ({ w }) => {
  const sid = await seedFile("txt");
  w.files.set(`sources/${pathFor("txt")}`, await fixture("utf8.txt"));
  w.claude = () => {
    // The reader renames it between the read and the title landing.
    void db.query(`update public.sources set title = 'My own name' where id = $1`, [sid]);
    return { text: "Model title" };
  };
  assert.equal((await call(w, FN, { sourceId: sid })).status, 202);
  await settle();
  assert.equal((await src(sid)).title, "My own name");
});

/* ---------------------------------------------------- nothing downstream needs a special case: a Word file through all three */

/** A model that answers from what the prompt actually contains (the shared fakes are built on the fixture's "Page N explains" text, which a real file does not have). */
function realTextModel(over: { quiz?: (c: ClaudeCall) => string; cards?: (c: ClaudeCall) => string } = {}) {
  return (c: ClaudeCall): ClaudeReply => {
    if (c.system.includes("You name a piece of text")) return { text: "Measuring social impact" };
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "A plain overview of the whole text." }) };
    if (c.user.includes("=== Slot") && /question|stem/i.test(c.system) && over.quiz) return { text: over.quiz(c) };
    if (c.user.includes("=== Slot") && over.cards) return { text: over.cards(c) };
    // The summary's main pass: one section for each chunk shown, citing it.
    const chunks = [...c.user.matchAll(/\[(c\d+)\]\n([^\n]*)/g)];
    return { text: JSON.stringify({ sections: chunks.map((m, i) => ({ heading: `Topic ${i + 1}`, body: `Topic ${i + 1} is summarised here in plain words.`, chunk_id: m[1] })) }) };
  };
}

scenario("a Word file goes through summary, quiz and flashcards exactly as pasted text does: parts as citations, and the prose guard on", async ({ w }) => {
  w.claude = realTextModel();
  const sid = await ingestFile(w, "docx", await fixture("docx-lib.docx"));
  assert.equal((await src(sid)).status, "ready");
  const count = (await parts(sid)).length;
  assert.ok(count >= 3);

  // SUMMARY: sections cite PART numbers (source_pages.page), every part is covered, no time anywhere.
  assert.equal((await call(w, "generate-summary", { sourceId: sid })).status, 202);
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "ready", String(a.error_message));
  const sum = await one<{ sections: Array<{ cite: { page: number } }> }>(`select sections from public.summaries where activity_id = $1`, [a.id]);
  assert.deepEqual([...new Set(sum.sections.map((x) => x.cite.page))].sort((x, y) => x - y), Array.from({ length: count }, (_, i) => i + 1), "every part is cited");
  for (const x of w.writes.filter((x) => x.table === "summaries")) assert.ok(!/start_ms|end_ms/.test(x.body), "no time on a Word file's citations");

  // QUIZ: a question whose stem names a page number is not stored for a source with parts. The number named is one the cited chunk really contains, so the
  // shared numbers-in-text check cannot be what stops it: only the page-number guard can (and the test asserts no such rejection was recorded).
  let named = 0;
  const naming = (c: ClaudeCall) => {
    const asked = QUIZ.parse(c.user) as Array<{ slot: number; text: string }>;
    const body = JSON.parse(QUIZ.reply(asked, () => "good"));
    for (const q of body.questions) {
      const digit = asked.find((x) => x.slot === q.slot)!.text.match(/\d+/)?.[0];
      if (q.question && digit && q.slot === 2) named++;
      if (q.question && digit && q.slot === 2) q.question.stem = q.question.options ? `On page ${digit}, what does the passage describe?` : `On page ${digit} the passage covers the point.`;
    }
    return JSON.stringify(body);
  };
  w.claude = realTextModel({ quiz: naming });
  assert.equal((await call(w, "generate-quiz", { sourceId: sid, title: "Quiz", count: 5, questionType: "mixed", difficulty: "mixed" })).status, 202);
  await settle();
  assert.ok(named >= 1, "the model DID name a page, so the guard was tested and not skipped");
  const stems = (await db.query<{ stem: string }>(`select stem from public.quiz_questions`)).rows.map((r) => r.stem);
  assert.ok(stems.length >= 3, `the quiz was written: ${JSON.stringify(stems)}`);
  assert.ok(stems.every((x) => !/\bpage\s*\d/i.test(x)), JSON.stringify(stems));
  assert.equal(await n(`select 1 from public.quiz_rejections where reason in ('numbers_not_in_text','hypothetical')`), 0, "the page-number guard stopped it, not another check");
  const cite = await one<{ cite: { page: number } }>(`select cite from public.quiz_questions order by position limit 1`);
  assert.ok(cite.cite.page >= 1 && cite.cite.page <= count, "a quiz question cites a part number");

  // FLASHCARDS: same, on the explanation (Grasp's own words, which live as long as the deck does).
  let namedCards = 0;
  const explaining = (c: ClaudeCall) => {
    const asked = CARDS.parse(c.user) as Array<{ slot: number; text: string }>;
    const body = JSON.parse(CARDS.reply(asked, () => "good"));
    for (const card of body.cards) if (card.card && card.slot === 2) { card.card.explanation = "As page 3 shows, this matters."; namedCards++; }
    return JSON.stringify(body);
  };
  w.claude = realTextModel({ cards: explaining });
  assert.equal((await call(w, "generate-flashcards", { sourceId: sid, title: "Deck", count: 5 })).status, 202);
  await settle();
  assert.ok(namedCards >= 1, "the model DID name a page in an explanation");
  const exps = (await db.query<{ explanation: string }>(`select explanation from public.flashcards`)).rows.map((r) => r.explanation);
  assert.ok(exps.length >= 3, `the deck was written: ${exps.length}`);
  assert.ok(exps.every((x) => !/\bpage\s*\d/i.test(x)), JSON.stringify(exps));
});

scenario("the PDF path is untouched: extract-document still refuses a Word file and a text file, and ingest-text still refuses a PDF source", async ({ w }) => {
  // A has_parts source is not extract-document's, and a PDF (has_parts false) is not ingest-text's.
  const pdfSource = (await db.query<{ id: string }>(`select 1`).then(() => seedUser(db, USER_A)).then(async () =>
    (await db.query<{ id: string }>(`insert into public.sources (user_id, kind, has_parts, title, status, storage_path) values ($1,'document',false,'A PDF','pending',$2) returning id`, [USER_A, `${USER_A}/p/original.pdf`])).rows[0].id));
  w.files.set(`sources/${USER_A}/p/original.pdf`, buildPdf({ pages: ["Page one text. ".repeat(30)] }));
  assert.equal((await call(w, FN, { sourceId: pdfSource })).status, 400, "ingest-text takes only a source with parts");
  assert.equal((await src(pdfSource)).status, "pending");
  void dec;
});

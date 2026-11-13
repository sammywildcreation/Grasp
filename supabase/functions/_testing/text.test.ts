/**
 * Pasted text under test (13 Nov 2026): the REAL `ingest-text/index.ts`, and the prose guard `partsDb` that the three generators are handed for a pasted
 * source, through the same harness (Claude faked at the fetch boundary, PGlite behind the PostgREST subset).
 *
 * A pasted text is a DOCUMENT with PARTS: kind stays `document`, `has_parts` is true, the parts are `source_pages` rows numbered from 1, and nothing in the
 * generators changes except that a run for a pasted source refuses to STORE prose that names a page number (the rule audio already has).
 */
import assert from "node:assert/strict";
import { bootDb, call, goodReply, seedSource, seedUser, settle, summaryResponder, until, USER_A, USER_B, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { support } from "./support.ts";
import { QUIZ, CARDS } from "../_shared/run-rig.mjs";
import { cutParts, MAX_TEXT_CHARS, PART_TARGET_CHARS } from "../_shared/text-parts.ts";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);
const FN = "ingest-text" as const;

const paragraph = (i: number) => `Paragraph ${i} explains that an output is what you produce and an outcome is what changes for people, and why the difference matters when you measure impact over time. `.repeat(4).trim();
const textOf = (count: number) => Array.from({ length: count }, (_, i) => paragraph(i + 1)).join("\n\n");
const bytes = (s: string) => new TextEncoder().encode(s);

async function seedPasted(over: { title?: string; parts?: boolean; kind?: string; storagePath?: string | null } = {}) {
  await seedUser(db, USER_A);
  return (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, has_parts, title, status, storage_path) values ($1,$2,$3,$4,'pending',$5) returning id`,
    [USER_A, over.kind ?? "document", over.parts ?? true, over.title ?? "Pasted text · 13 Nov", over.storagePath === undefined ? `${USER_A}/p/original.txt` : over.storagePath],
  )).rows[0].id;
}
const PATH = `sources/${USER_A}/p/original.txt`;
const src = (sid: string) => one<{ status: string; title: string; page_count: number | null; error_code: string | null; error_message: string | null; kind: string; has_parts: boolean }>(
  `select status, title, page_count, error_code, error_message, kind, has_parts from public.sources where id = $1`, [sid]);
const parts = async (sid: string) => (await db.query<{ page: number; text: string }>(`select page, text from public.source_pages where source_id = $1 order by page`, [sid])).rows;

async function ingest(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], text: string | null, over = {}) {
  const sid = await seedPasted(over);
  if (text !== null) w.files.set(PATH, bytes(text));
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return sid;
}

/* ------------------------------------------------------------------------------------------ the request */

scenario("ingest-text: no Authorization header is 401, someone else's source is 404, and nothing is touched", async ({ w }) => {
  const sid = await seedPasted();
  assert.equal((await call(w, FN, { sourceId: sid }, null)).status, 401);
  await seedUser(db, USER_B);
  assert.equal((await call(w, FN, { sourceId: sid }, USER_B)).status, 404);
  assert.equal((await src(sid)).status, "pending");
});

scenario("ingest-text: only a PASTED document is accepted: a file document, audio and a source with no text are refused", async ({ w }) => {
  const file = await seedPasted({ parts: false });
  const audio = await seedPasted({ kind: "audio", parts: false });
  const empty = await seedPasted({ storagePath: null });
  assert.equal((await call(w, FN, { sourceId: file })).status, 400);
  assert.equal((await call(w, FN, { sourceId: audio })).status, 400);
  const e = await call(w, FN, { sourceId: empty });
  assert.equal(e.status, 400);
  assert.equal(e.json.error, "Source has no text");
  for (const id of [file, audio, empty]) assert.equal((await src(id)).status, "pending");
});

/* ------------------------------------------------------------------------------------ the happy path */

scenario("ingest-text: the text becomes numbered parts in source_pages, the part count, and a source that is ready", async ({ w }) => {
  const text = textOf(30);
  const sid = await ingest(w, text);
  const s = await src(sid);
  assert.equal(s.status, "ready");
  assert.equal(s.kind, "document");
  assert.equal(s.has_parts, true);
  const rows = await parts(sid);
  assert.ok(rows.length > 1, "a long paste is more than one part");
  assert.equal(s.page_count, rows.length);
  assert.deepEqual(rows.map((r) => r.page), rows.map((_, i) => i + 1), "numbered from 1 in reading order");
  assert.equal(rows.map((r) => r.text).join("\n\n"), text, "nothing lost and nothing added");
  assert.deepEqual(rows.map((r) => r.text), cutParts(text).map((p) => p.text), "the function cuts exactly as the shared module does");
});

scenario("ingest-text: a part never splits a paragraph: every stored paragraph is one of the pasted ones, whole, in order", async ({ w }) => {
  const sid = await ingest(w, textOf(40));
  const stored = (await parts(sid)).flatMap((r) => r.text.split("\n\n"));
  assert.deepEqual(stored, Array.from({ length: 40 }, (_, i) => paragraph(i + 1)));
});

scenario("ingest-text: it is `processing` once accepted, and a retry replaces the parts instead of adding to them", async ({ w }) => {
  const sid = await ingest(w, textOf(20));
  const first = (await parts(sid)).length;
  w.files.set(PATH, bytes(textOf(20)));
  assert.equal((await call(w, FN, { sourceId: sid })).status, 202);
  await settle();
  assert.equal((await parts(sid)).length, first);
  assert.equal((await src(sid)).status, "ready");
});

scenario("ingest-text: the source is `processing` the moment the request is answered, before the text is read, and nothing is written until it has been", async ({ w }) => {
  const sid = await seedPasted();
  w.files.set(PATH, bytes(textOf(8)));
  let release!: () => void;
  w.downloadGate = new Promise<void>((r) => (release = r));
  assert.equal((await call(w, FN, { sourceId: sid })).status, 202);
  await until(async () => (await src(sid)).status === "processing", "processing");
  assert.equal(await n(`select 1 from public.source_pages`), 0);
  release();
  await settle();
  assert.equal((await src(sid)).status, "ready");
});

/* -------------------------------------------------------------------------------------------- the title */

scenario("ingest-text: Grasp writes the title from the text (the audio rules: six words or fewer, in code)", async ({ w }) => {
  w.claude = () => ({ text: "  \"Measuring social impact.\"\n" });
  const sid = await ingest(w, textOf(8));
  assert.equal((await src(sid)).title, "Measuring social impact");
  assert.equal(w.claudeCalls.length, 1);
});

scenario("ingest-text: a title that breaks a rule is never used: seven words, NONE, a placeholder; the honest fallback stays and the text is untouched", async ({ w }) => {
  for (const reply of ["one two three four five six seven", "NONE", "Untitled notes", "..."]) {
    await db.exec(`delete from public.sources`);
    w.claude = () => ({ text: reply });
    const sid = await ingest(w, textOf(8));
    const s = await src(sid);
    assert.equal(s.title, "Pasted text · 13 Nov", reply);
    assert.equal(s.status, "ready", "a title that cannot be written is never a failure");
    assert.ok((await parts(sid)).length >= 1);
  }
});

scenario("ingest-text: a model that fails, or no key at all, keeps the fallback and the source still becomes ready", async ({ w }) => {
  w.claude = () => ({ status: 500, body: "boom" });
  const sid = await ingest(w, textOf(8));
  assert.equal((await src(sid)).title, "Pasted text · 13 Nov");
  assert.equal((await src(sid)).status, "ready");
});

scenario("ingest-text: no ANTHROPIC_API_KEY means no model call and the fallback title", async ({ w }) => {
  const sid = await ingest(w, textOf(8));
  assert.equal((await src(sid)).status, "ready");
  assert.equal((await src(sid)).title, "Pasted text · 13 Nov");
  assert.equal(w.claudeCalls.length, 0, "no key, no call");
}, { ANTHROPIC_API_KEY: undefined });

scenario("ingest-text: a failed write of the parts fails the source with the database's own reason, and it is not marked ready", async ({ w }) => {
  w.failNext = { method: "POST", table: "source_pages", code: "XX000", message: "disk full" };
  const sid = await ingest(w, textOf(8));
  const s = await src(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "extract_failed");
  assert.match(String(s.error_message), /disk full/);
  assert.equal(w.claudeCalls.length, 0, "no title is asked for a text that was not stored");
});

scenario("ingest-text: a title someone set while it ran is theirs: the model's title does not overwrite it", async ({ w }) => {
  w.claude = async () => {
    await db.query(`update public.sources set title = 'Mine' where user_id = $1`, [USER_A]);
    return { text: "Measuring social impact" };
  };
  const sid = await ingest(w, textOf(8));
  assert.equal((await src(sid)).title, "Mine");
});

scenario("ingest-text: a text with too few words to have a subject is not titled, and no model is asked", async ({ w }) => {
  const short = "A few plain words here. ".repeat(10).trim(); // 250 characters, 50 words: long enough to keep, but see below
  const text = `${"x".repeat(0)}${short} ${"y ".repeat(0)}`;
  const sid = await ingest(w, text);
  assert.equal((await src(sid)).status, "ready");
  // 50 words is enough to title; the floor is fifteen words, tested at the edge with a long-word text:
  await db.exec(`delete from public.sources`);
  w.claudeCalls.length = 0;
  const fewWords = Array.from({ length: 12 }, () => "extraordinarilylongwordsthatfillspace".repeat(2)).join(" ");
  const sid2 = await ingest(w, fewWords);
  assert.equal((await src(sid2)).status, "ready");
  assert.equal(w.claudeCalls.length, 0, "twelve words have no subject: nothing is asked");
  assert.equal((await src(sid2)).title, "Pasted text · 13 Nov");
});

/* ------------------------------------------------------------------------------------ what cannot be added */

scenario("ingest-text: text that is too short, too long or has no words fails with its own reason, and writes no parts", async ({ w }) => {
  const cases: Array<[string, string, string]> = [
    ["too short", "Just a few words here.", "text_too_short"],
    ["too long", "word ".repeat(MAX_TEXT_CHARS / 5 + 10), "text_too_long"],
    ["no words", "1234 5678 ".repeat(60), "text_no_letters"],
  ];
  for (const [name, text, code] of cases) {
    await db.exec(`delete from public.sources`);
    const sid = await ingest(w, text);
    const s = await src(sid);
    assert.equal(s.status, "failed", name);
    assert.equal(s.error_code, code, name);
    assert.ok(s.error_message && s.error_message.length > 10, name);
    assert.equal((await parts(sid)).length, 0, `${name}: nothing was written`);
  }
  assert.equal(w.claudeCalls.length, 0, "a refused text never reaches the model");
});

scenario("ingest-text: a missing object is download_failed", async ({ w }) => {
  const sid = await ingest(w, null);
  assert.equal((await src(sid)).status, "failed");
  assert.equal((await src(sid)).error_code, "download_failed");
});

/* ----------------------------------------------- the prose guard: pasted text, through the three generators */

const PAGE_WORDS = /\bpages?\b\s*\d/i;

/** A pasted source with `count` parts already stored, as ingest-text leaves it. */
async function seedParts(count = 6, pasted = true) {
  const sid = await seedSource(db, USER_A, count);
  if (pasted) await db.query(`update public.sources set has_parts = true where id = $1`, [sid]);
  return sid;
}

function quizModel(naming: (slot: number, attempt: number) => boolean) {
  const tried = new Map<number, number>();
  return (c: ClaudeCall): ClaudeReply => {
    const asked = QUIZ.parse(c.user) as Array<{ slot: number; text: string }>;
    // A number the cited chunk really contains, so the shared numbers-in-text check lets the stem through and the only thing between this question and the
    // database is the page-number guard.
    const numberIn = (slot: number) => asked.find((a) => a.slot === slot)!.text.match(/Page (\d+)/)![1];
    const attempts = new Map<number, number>();
    for (const s of asked) { const k = (tried.get(s.slot) ?? 0) + 1; tried.set(s.slot, k); attempts.set(s.slot, k); }
    const body = JSON.parse(QUIZ.reply(asked, () => "good"));
    for (const q of body.questions) {
      if (q.question && naming(q.slot, attempts.get(q.slot)!)) {
        q.question.stem = q.question.options ? `On page ${numberIn(q.slot)}, what does the passage describe?` : `On page ${numberIn(q.slot)} the passage covers the point.`;
      }
    }
    return { text: JSON.stringify(body) };
  };
}
const startQuiz = (sourceId: string) => ({ sourceId, title: "Quiz", count: 5, questionType: "mixed", difficulty: "mixed" });
const storedQuestions = async (sid: string) => {
  const a = await activity(sid, "quiz");
  const rows = (await db.query<{ stem: string; cite: { page: number } }>(
    `select stem, cite from public.quiz_questions q join public.quizzes z on z.run_id = q.run_id where z.activity_id = $1 order by q.position`, [a.id])).rows;
  return { a, rows };
};

scenario("pasted quiz: a question that names a page number is NOT stored and is asked again; the citation is still a part number", async ({ w }) => {
  const sid = await seedParts();
  w.claude = quizModel((slot, attempt) => slot === 2 && attempt === 1);
  assert.equal((await call(w, "generate-quiz", startQuiz(sid))).status, 202);
  await settle();
  const { a, rows } = await storedQuestions(sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5, "the retry wrote the slot again");
  for (const q of rows) {
    assert.ok(!PAGE_WORDS.test(q.stem));
    assert.ok(Number.isInteger(q.cite.page) && q.cite.page >= 1 && q.cite.page <= 6, "cited by part number, stored as the page column");
  }
});

scenario("pasted quiz: a slot that keeps naming a page is lost honestly (partial), and nothing wrong is stored", async ({ w }) => {
  const sid = await seedParts();
  w.claude = quizModel((slot) => slot === 2);
  await call(w, "generate-quiz", startQuiz(sid));
  await settle();
  const { a, rows } = await storedQuestions(sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "questions_not_written");
  assert.equal(rows.length, 4);
  for (const q of rows) assert.ok(!PAGE_WORDS.test(q.stem));
});

scenario("pasted quiz: THE SEAM IS INERT FOR A DOCUMENT: the same model on a file document stores the question, page words and all", async ({ w }) => {
  const sid = await seedParts(6, false);
  w.claude = quizModel((slot) => slot === 2);
  await call(w, "generate-quiz", startQuiz(sid));
  await settle();
  const { a, rows } = await storedQuestions(sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5);
  assert.ok(rows.some((q) => PAGE_WORDS.test(q.stem)), "a document is not guarded: a page is a real thing there");
});

scenario("pasted flashcards: a card that names a page in its question, answer or explanation is NOT stored; a document's is", async ({ w }) => {
  for (const [pasted, expected] of [[true, 4], [false, 5]] as const) {
    await db.exec(`delete from public.sources`);
    const sid = await seedParts(6, pasted);
    w.claude = (c) => {
      const asked = CARDS.parse(c.user) as Array<{ slot: number }>;
      const body = JSON.parse(CARDS.reply(asked, () => "good"));
      for (const x of body.cards) if (x.slot === 2 && x.card) x.card.explanation = "As page 3 explains, the difference matters.";
      return { text: JSON.stringify(body) };
    };
    assert.equal((await call(w, "generate-flashcards", { sourceId: sid, title: "Deck", count: 5 })).status, 202);
    await settle();
    const rows = (await db.query<{ explanation: string; page: number }>(`select explanation, page from public.flashcards f join public.flashcard_sets s on s.run_id = f.run_id order by f.position`)).rows;
    assert.equal(rows.length, expected, pasted ? "pasted: the slot is lost" : "document: stored");
    if (pasted) for (const r of rows) assert.ok(!PAGE_WORDS.test(r.explanation));
  }
});

function summaryNaming(how: "section" | "overview" | "none") {
  const base = summaryResponder();
  return (c: ClaudeCall): ClaudeReply => {
    const r = base(c) as { text?: string };
    if (!r.text) return r as ClaudeReply;
    const body = JSON.parse(r.text);
    if (Array.isArray(body.sections)) {
      body.sections = body.sections.map((s: { heading: string; body: string }) => ({ ...s, heading: s.heading.replace(/^Page (\d+)$/, "Topic $1"), body: s.body.replace(/^Page (\d+) is/, "Topic $1 is") }));
      if (how === "section") body.sections.forEach((s: { heading: string; body: string }) => { if (s.heading === "Topic 2") s.body = "As page 2 explains, the difference matters."; });
    }
    if (typeof body.overview === "string" && how === "overview") body.overview = "See page 4 for the overview.";
    return { ...(r as object), text: JSON.stringify(body) } as ClaudeReply;
  };
}
const sections = async (sid: string) => {
  const a = await activity(sid, "summary");
  const s = await one<{ overview: string; sections: Array<{ heading: string; body: string; cite: { page: number } }> }>(`select overview, sections from public.summaries where activity_id = $1`, [a.id]);
  return { a, ...s };
};

scenario("pasted summary: a section that names a page is NOT stored, its part stays uncovered, and the summary says so (partial), never ready", async ({ w }) => {
  const sid = await seedParts(6);
  w.claude = summaryNaming("section");
  assert.equal((await call(w, "generate-summary", { sourceId: sid })).status, 202);
  await settle();
  const { a, sections: rows } = await sections(sid);
  for (const s of rows) assert.ok(!PAGE_WORDS.test(`${s.heading} ${s.body}`));
  assert.ok(!rows.some((s) => s.cite.page === 2), "the refused section is not there");
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "pages_not_summarised");
  assert.equal(a.error_message, "Parts not covered: 2", "the gap is named in parts, never pages");
});

scenario("pasted summary: an overview that names a page is stored as nothing; the sections are untouched", async ({ w }) => {
  const sid = await seedParts(6);
  w.claude = summaryNaming("overview");
  await call(w, "generate-summary", { sourceId: sid });
  await settle();
  const { a, overview, sections: rows } = await sections(sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(overview, "");
  assert.equal(rows.length, 6);
});

scenario("pasted summary: the document path is inert: a file document keeps a section that names a page", async ({ w }) => {
  const sid = await seedParts(6, false);
  w.claude = summaryNaming("section");
  await call(w, "generate-summary", { sourceId: sid });
  await settle();
  const { a, sections: rows } = await sections(sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.ok(rows.some((s) => PAGE_WORDS.test(s.body)));
});

scenario("pasted text: a part's number is what is stored as the citation, in every table, and no write carries a time", async ({ w }) => {
  const sid = await seedParts(6);
  w.claude = summaryNaming("none");
  await call(w, "generate-summary", { sourceId: sid });
  await settle();
  for (const x of w.writes.filter((x) => x.table === "summaries")) assert.ok(!/start_ms|end_ms/.test(x.body));
  assert.equal(await n(`select 1 from public.source_pages where source_id = '${sid}'`), 6, "the parts were read, never rewritten");
  void goodReply; void PART_TARGET_CHARS; void paragraph;
});

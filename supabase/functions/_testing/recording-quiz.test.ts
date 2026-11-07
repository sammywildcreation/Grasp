/**
 * A QUIZ of a recording, through the real `generate-quiz/index.ts` and the harness the documents use.
 *
 * The quiz machinery is page-shaped and is not changed for audio (see `_shared/transcript-units.ts`); the unit
 * adapter the summary uses is reused as it is. What is pinned here is the same boundary for a different tool: every
 * question is stored with the TIME RANGE of the unit it came from, never a page, the questions spread across the
 * recording the way they spread across a document, nothing that names a page number is stored, and the scope is the
 * whole recording and nothing else. Assertions are on EVERY write, not only the final rows.
 *
 * Proof that these would notice a broken seam: `npm run mutate:glue recording`.
 */
import assert from "node:assert/strict";
import { bootDb, call, seedSource, settle, USER_A, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { support } from "./support.ts";
import { SEGMENT_MS, seedRecording as seedRecordingIn, transcriptOf } from "./recording-fixtures.ts";
import { buildTranscriptUnits } from "../_shared/transcript-units.ts";
import { QUIZ } from "../_shared/run-rig.mjs";

const db = await bootDb();
const { scenario, n, activity } = support(db);
const FN = "generate-quiz" as const;
const COUNT = 60; // ten minutes: five units, two chunks each
const DURATION = COUNT * SEGMENT_MS;
const seed = () => seedRecordingIn(db, transcriptOf(COUNT), DURATION);
const start = (sourceId: string, over: Record<string, unknown> = {}) => ({
  sourceId, title: "Quiz", count: 5, questionType: "mixed", difficulty: "mixed", ...over,
});
const UNITS = buildTranscriptUnits(transcriptOf(COUNT), { durationMs: DURATION });

type Stored = { slot: number; position: number; stem: string; options: Array<{ text: string }>; explanation: string; evidence: Array<{ text: string }>; cite: Record<string, unknown> };
const questions = async (sid: string) => {
  const a = await activity(sid, "quiz");
  const rows = (await db.query<Stored>(
    `select slot, position, stem, options, explanation, evidence, cite from public.quiz_questions q
       join public.quizzes z on z.run_id = q.run_id where z.activity_id = $1 order by q.position`, [a.id])).rows;
  return { a, rows };
};
const writesTo = (w: { writes: Array<{ table: string; body: string }> }, table: string) => w.writes.filter((x) => x.table === table).map((x) => x.body);

/** The fake model: the harness's own quiz replies, with one behaviour per slot and per attempt. */
function model(how: (slot: number, attempt: number) => "good" | "badEvidence" | "page") {
  const tried = new Map<number, number>();
  return (c: ClaudeCall): ClaudeReply => {
    const asked = QUIZ.parse(c.user) as Array<{ slot: number; kind: string; chunkId: string; text: string }>;
    const attempts = new Map<number, number>();
    for (const s of asked) { const k = (tried.get(s.slot) ?? 0) + 1; tried.set(s.slot, k); attempts.set(s.slot, k); }
    const body = JSON.parse(QUIZ.reply(asked, (s: { slot: number }) => (how(s.slot, attempts.get(s.slot)!) === "badEvidence" ? "badEvidence" : "good")));
    for (const q of body.questions) {
      if (q.question && how(q.slot, attempts.get(q.slot)!) === "page") {
        // A number the cited chunk really contains, so the shared numbers-in-text check lets the stem through and the
        // only thing standing between this question and the database is the page-number guard.
        const n = asked.find((s) => s.slot === q.slot)!.text.match(/Segment (\d+)/)![1];
        q.question.stem = q.question.options ? `On page ${n} of the recording, what does the speaker describe?` : `On page ${n} the speaker covers the point.`;
      }
    }
    return { text: JSON.stringify(body) };
  };
}

async function run(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], sid: string, over: Record<string, unknown> = {}) {
  const r = await call(w, FN, start(sid, over));
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return questions(sid);
}

/* ------------------------------------------------------------------------------------------ capacity */

scenario("recording quiz: capacity is answered from the units, free, with no model call", async ({ w }) => {
  const sid = await seed();
  const r = await call(w, FN, { sourceId: sid, action: "capacity" });
  assert.equal(r.status, 200);
  assert.equal(r.json.capacity, 10, "five units, two askable chunks each");
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await n(`select 1 from public.source_pages`), 0, "a recording never gets a row in source_pages");
});

scenario("recording quiz: a recording with no transcript text is no_text, not a quiz of nothing", async ({ w }) => {
  const sid = await seedRecordingIn(db, [], 60_000);
  const r = await call(w, FN, { sourceId: sid, action: "capacity" });
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "no_text");
  assert.equal(w.claudeCalls.length, 0);
});

/* ------------------------------------------------------------------------------------ the happy path */

scenario("recording quiz: every question is stored with the time range of a real unit, never a page", async ({ w }) => {
  const sid = await seed();
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5);
  const boundaries = new Set(UNITS.map((u) => `${u.start_ms}-${u.end_ms}`));
  for (const q of rows) {
    assert.deepEqual(Object.keys(q.cite).sort(), ["end_ms", "start_ms"], "a cite is a time range and nothing else");
    assert.ok(boundaries.has(`${q.cite.start_ms}-${q.cite.end_ms}`), "exactly one unit's range");
    assert.ok((q.cite.start_ms as number) >= 0 && (q.cite.end_ms as number) <= DURATION, "inside the recording");
  }
});

scenario("recording quiz: five questions spread across five units, in the order of the recording", async ({ w }) => {
  const sid = await seed();
  const { rows } = await run(w, sid);
  assert.deepEqual(rows.map((q) => q.cite.start_ms), UNITS.map((u) => u.start_ms),
    "one question from each stretch, first to last, as the slicing spreads questions across a document");
});

scenario("recording quiz: no write the function made ever carries a page or a unit number", async ({ w }) => {
  const sid = await seed();
  // Slot 1 fails its evidence check once, so a rejection row is written too: the other table that held a unit number.
  w.claude = model((slot, attempt) => (slot === 1 && attempt === 1 ? "badEvidence" : "good"));
  const { a } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  for (const body of writesTo(w, "quiz_questions")) assert.ok(!/"page"/.test(body), `a question write carried a page: ${body.slice(0, 160)}`);
  const rejections = writesTo(w, "quiz_rejections");
  assert.ok(rejections.length > 0, "a rejection was recorded, so this checks the table");
  for (const body of rejections) {
    for (const r of [JSON.parse(body)].flat()) assert.equal(r.chunk_page, null, "chunk_page is a unit number, so a recording stores none");
  }
  const rows = (await db.query<{ chunk_page: number | null; chunk_text: string | null }>(`select chunk_page, chunk_text from public.quiz_rejections`)).rows;
  assert.ok(rows.every((r) => r.chunk_page === null && r.chunk_text), "the chunk's own words are kept for the audit, its unit number is not");
  // A quiz's phase_pages holds QUESTION numbers, not units, so the adapter must leave it alone: the heartbeat carries them.
  const numbered = writesTo(w, "activities").flatMap((body) => [JSON.parse(body)].flat()).filter((r) => Array.isArray(r.phase_pages) && r.phase_pages.length > 0);
  assert.ok(numbered.length > 0, "the quiz's own heartbeat still names its slots");
  for (const r of numbered) assert.ok(r.phase_pages.every((x: number) => x >= 1 && x <= 5), "question numbers, one to five");
});

/* ------------------------------------------------------------------- what the model writes in prose */

scenario("recording quiz: a question that names a page number is NOT stored, and is asked again", async ({ w }) => {
  const sid = await seed();
  w.claude = model((slot, attempt) => (slot === 2 && attempt === 1 ? "page" : "good"));
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5, "the retry wrote slot 2 again");
  for (const q of rows) assert.ok(!/\bpage\b/i.test([q.stem, q.explanation, ...q.options.map((o) => o.text)].join(" ")));
  for (const body of writesTo(w, "quiz_questions")) assert.ok(!/on page \d+/i.test(body), "the question never reached the database");
});

scenario("recording quiz: a slot that keeps naming a page is lost honestly: partial, 4 of 5, nothing wrong on screen", async ({ w }) => {
  const sid = await seed();
  w.claude = model((slot) => (slot === 2 ? "page" : "good"));
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "questions_not_written");
  assert.equal(rows.length, 4);
  for (const q of rows) assert.ok(!/\bpage\b/i.test(q.stem));
});

/* ------------------------------------------------------------------------------------------- scope */

scenario("recording quiz: a recording is quizzed as a whole: a section scope is refused, a whole scope or none is accepted", async ({ w }) => {
  const sid = await seed();
  const section = await call(w, FN, start(sid, { scope: { kind: "section", title: "Part", from_page: 1, to_page: 2 } }));
  assert.equal(section.status, 400);
  assert.equal(await n(`select 1 from public.activities`), 0, "nothing was claimed");
  assert.equal(w.claudeCalls.length, 0);
  const whole = await call(w, FN, start(sid, { scope: { kind: "document" } }));
  assert.equal(whole.status, 202, JSON.stringify(whole.json));
  await settle();
});

scenario("recording quiz: a resume fills only the missing slots, in unit order, and stores no question twice", async ({ w }) => {
  const sid = await seed();
  const real = model(() => "good");
  let asked = 0;
  w.claude = (c) => (++asked === 2 ? { status: 429, body: "scripted" } : real(c));
  const first = await run(w, sid, { count: 10 });
  assert.equal(first.a.status, "partial");
  assert.equal(first.a.error_code, "generation_rate_limited");
  const kept = first.rows.length;
  assert.ok(kept > 0 && kept < 10, `some were written before it stopped (${kept})`);

  w.claude = real;
  const r = await call(w, FN, { sourceId: sid, resume: true });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const { a, rows } = await questions(sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 10);
  assert.equal(new Set(rows.map((q) => q.slot)).size, 10, "no slot twice");
  const starts = rows.map((q) => q.cite.start_ms as number);
  assert.deepEqual([...starts].sort((x, y) => x - y), starts, "in the order of the recording");
  assert.ok(rows.every((q) => Object.keys(q.cite).sort().join() === "end_ms,start_ms"));
});

/* ------------------------------------------------------------------- a short file offers what it can */

// One unit of 1780 characters: two chunks over the 200-character floor, so the source can carry exactly two questions.
const SHORT = () => seedRecordingIn(db, transcriptOf(10), 100_000);

scenario("recording quiz: a short file that can carry two questions is OFFERED two, and writes them", async ({ w }) => {
  const sid = await SHORT();
  const cap = await call(w, FN, { sourceId: sid, action: "capacity" });
  assert.equal(cap.json.capacity, 2);
  const { a, rows } = await run(w, sid, { count: 2 });
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 2);
  for (const q of rows) assert.deepEqual(Object.keys(q.cite).sort(), ["end_ms", "start_ms"]);
});

scenario("recording quiz: only the count a source can carry is added: three against two is a 400, five against two is a 422", async ({ w }) => {
  const sid = await SHORT();
  const three = await call(w, FN, start(sid, { count: 3 }));
  assert.equal(three.status, 400, "3 is not what this source can carry (2)");
  const five = await call(w, FN, start(sid, { count: 5 }));
  assert.equal(five.status, 422);
  assert.equal(five.json.capacity, 2);
  assert.equal(await n(`select 1 from public.activities`), 0, "nothing was claimed for either");
  assert.equal(w.claudeCalls.length, 0);
});

scenario("recording quiz: a source that can carry none is still refused, whatever count is sent", async ({ w }) => {
  // One 170-character line: its only chunk is under the floor, so nothing in it is askable.
  const sid = await seedRecordingIn(db, transcriptOf(1), 10_000);
  const cap = await call(w, FN, { sourceId: sid, action: "capacity" });
  assert.equal(cap.json.capacity, 0);
  for (const count of [0, 1, 2, 5]) {
    const r = await call(w, FN, start(sid, { count }));
    assert.ok(r.status === 400 || r.status === 422, `${count}: ${r.status}`);
  }
  assert.equal(w.claudeCalls.length, 0);
});

scenario("recording quiz: a document keeps its counts: 3 against a capacity of 12 is still a 400 (the form offers a short count to media only)", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 12);
  const three = await call(w, FN, start(sid, { count: 3 }));
  assert.equal(three.status, 400);
  assert.equal(await n(`select 1 from public.activities`), 0);
});

scenario("recording quiz: a count equal to the capacity is accepted only BELOW five: 7 of 7 is still a 400", async ({ w }) => {
  const sid = await seedSource(db, USER_A, 7);
  const cap = (await call(w, FN, { sourceId: sid, action: "capacity" })).json.capacity;
  assert.equal(cap, 7, "the document can carry seven");
  const r = await call(w, FN, start(sid, { count: 7 }));
  assert.equal(r.status, 400, "seven is not a standard count and not below five");
  assert.equal(await n(`select 1 from public.activities`), 0);
});

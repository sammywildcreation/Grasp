/**
 * A RANGE SCOPES GENERATION (10 Nov 2026, trim part two), through the real `generate-summary`, `generate-quiz` and `generate-flashcards`.
 *
 * A reader picks a part of an audio source ("Select Part"; `sources.range_start_ms` / `range_end_ms`) and everything made afterwards is
 * generated from THAT STRETCH ONLY. The mechanism is one filter, where the transcript becomes units (`loadRecordingUnits`): segments
 * outside the range never become units, so units, chunks, slots, coverage and citations behave as they always did, over less. These
 * tests hold the consequences a reader depends on:
 *
 *   - a source with no range is cut exactly as it always was;
 *   - a range produces citations only inside it (to within the stated slack), and the model is never SHOWN what lies outside it;
 *   - a segment on the boundary follows the stated rule: wholly inside give or take 1.5 s, never cut;
 *   - a range too short to carry anything refuses honestly, and one that can carry a little offers what it can;
 *   - a resume never continues a run that was cut another way, and a handover cuts as the run it continues did.
 *
 * Proof that these notice a broken seam: `npm run mutate:glue range`.
 */
import assert from "node:assert/strict";
import { bootDb, call, SERVICE_KEY, settle, USER_A, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { support } from "./support.ts";
import { LINE, SEGMENT_MS, seedRecording as seedRecordingIn, transcriptOf } from "./recording-fixtures.ts";
import { buildTranscriptUnits, RANGE_SLACK_MS } from "../_shared/transcript-units.ts";
import { CARDS, QUIZ } from "../_shared/run-rig.mjs";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);

const COUNT = 60; // ten minutes of ten-second segments
const DURATION = COUNT * SEGMENT_MS;
const A = { startMs: 120_000, endMs: 360_000 }; // 2:00 to 6:00: segments 12 to 35, two units, four askable chunks

const seed = (count = COUNT, segments?: unknown[]) => seedRecordingIn(db, segments ?? transcriptOf(count), count * SEGMENT_MS);
const setRange = (sid: string, r: { startMs: number; endMs: number } | null) =>
  db.query(`update public.sources set range_start_ms = $2, range_end_ms = $3 where id = $1`, [sid, r?.startMs ?? null, r?.endMs ?? null]);
const inside = (t: { start_ms: number; end_ms: number }, r = A) => t.start_ms >= r.startMs - RANGE_SLACK_MS && t.end_ms <= r.endMs + RANGE_SLACK_MS;
/** The segment numbers a model was SHOWN, across every call a run made. */
const shown = (w: { claudeCalls: Array<{ user: string }> }) => new Set([...w.claudeCalls.flatMap((c) => [...c.user.matchAll(/Segment (\d+)/g)].map((m) => Number(m[1])))]);

/* ------------------------------------------------------------------------------------------ the fake models */

function summaryModel(): (c: ClaudeCall) => ClaudeReply {
  return (c) => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "A plain overview of the part." }) };
    const blocks = [...c.user.matchAll(/\[(c\d+)\]\n([\s\S]*?)(?=\n\n\[c\d+\]\n|$)/g)];
    return { text: JSON.stringify({ sections: blocks.map((b) => ({ heading: `About ${b[1]}`, body: `${b[1]} is summarised in plain words.`, chunk_id: b[1] })) }) };
  };
}
const quizModel = (): ((c: ClaudeCall) => ClaudeReply) => (c) => {
  const asked = QUIZ.parse(c.user) as Array<{ slot: number }>;
  return { text: QUIZ.reply(asked, () => "good") };
};
const cardModel = (): ((c: ClaudeCall) => ClaudeReply) => (c) => {
  const asked = CARDS.parse(c.user) as Array<{ slot: number }>;
  return { text: CARDS.reply(asked, () => "good") };
};

type W = Parameters<Parameters<typeof scenario>[1]>[0]["w"];
async function summarise(w: W, sid: string) {
  const r = await call(w, "generate-summary", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await activity(sid, "summary");
  const row = await one<{ sections: Array<{ cite: { start_ms: number; end_ms: number } }> }>(`select sections from public.summaries where activity_id = $1`, [a.id]);
  return { a, sections: row?.sections ?? [] };
}
const quizOf = async (sid: string) => {
  const a = await activity(sid, "quiz");
  const rows = (await db.query<{ slot: number; cite: { start_ms: number; end_ms: number } }>(
    `select q.slot, q.cite from public.quiz_questions q join public.quizzes z on z.run_id = q.run_id where z.activity_id = $1 order by q.position`, [a.id])).rows;
  return { a, rows };
};
const cardsOf = async (sid: string) => {
  const a = await activity(sid, "flashcards");
  const rows = (await db.query<{ slot: number; start_ms: number; end_ms: number }>(
    `select c.slot, c.start_ms, c.end_ms from public.flashcards c join public.flashcard_sets z on z.run_id = c.run_id where z.activity_id = $1 order by c.position`, [a.id])).rows;
  return { a, rows };
};
const quizStart = (sourceId: string, over: Record<string, unknown> = {}) => ({ sourceId, title: "Quiz", count: 5, questionType: "mixed", difficulty: "mixed", ...over });
const deckStart = (sourceId: string, over: Record<string, unknown> = {}) => ({ sourceId, title: "Deck", count: 5, ...over });
async function quiz(w: W, sid: string, over: Record<string, unknown> = {}) {
  const r = await call(w, "generate-quiz", quizStart(sid, over));
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return quizOf(sid);
}
async function deck(w: W, sid: string, over: Record<string, unknown> = {}) {
  const r = await call(w, "generate-flashcards", deckStart(sid, over));
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return cardsOf(sid);
}

/* ---------------------------------------------------------------------------------- no range: as it always was */

scenario("range: a source with NO range is cut exactly as it always was, and its activities record the whole file", async ({ w }) => {
  const sid = await seed();
  const whole = buildTranscriptUnits(transcriptOf(COUNT), { durationMs: DURATION });
  assert.equal(whole.length, 5);
  w.claude = summaryModel();
  const s = await summarise(w, sid);
  const stretches = (xs: Array<{ start_ms: number; end_ms: number }>) => [...new Set(xs.map((x) => `${x.start_ms}-${x.end_ms}`))].sort();
  assert.deepEqual(stretches(s.sections.map((x) => x.cite)), stretches(whole), "the same stretches, unit by unit, as the transcript cuts into with no range");
  assert.equal(s.a.scope_start_ms, null);
  assert.equal(s.a.scope_end_ms, null);
  assert.equal([...shown(w)].length, COUNT, "the model was shown every segment");
  w.claude = quizModel();
  assert.equal((await call(w, "generate-quiz", { sourceId: sid, action: "capacity" })).json.capacity, 10, "five units, two askable chunks each: unchanged");
});

scenario("range: a source whose range columns are null behaves the same as one that never had the columns", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, null);
  w.claude = quizModel();
  const { a, rows } = await quiz(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.deepEqual(rows.map((q) => q.cite.start_ms), buildTranscriptUnits(transcriptOf(COUNT), { durationMs: DURATION }).map((u) => u.start_ms));
});

/* -------------------------------------------------------------------------------- a range: only inside it */

scenario("range: a SUMMARY cites only inside the range, and the model is never shown what lies outside it", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, A);
  w.claude = summaryModel();
  const { a, sections } = await summarise(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.ok(sections.length > 0);
  for (const s of sections) assert.ok(inside(s.cite), `a section cited ${s.cite.start_ms}-${s.cite.end_ms}, outside ${A.startMs}-${A.endMs}`);
  const seen = [...shown(w)];
  assert.ok(seen.length > 0 && seen.every((i) => i >= 12 && i <= 35), `segments the model saw: ${seen.sort((x, y) => x - y).join(",")}`);
  assert.equal(a.scope_start_ms, A.startMs, "and the activity records the part it was built from");
  assert.equal(a.scope_end_ms, A.endMs);
});

scenario("range: a QUIZ is offered only what the part can carry, cites only inside it, and is never shown what lies outside", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, A);
  const cap = await call(w, "generate-quiz", { sourceId: sid, action: "capacity" });
  assert.equal(cap.json.capacity, 4, "two units of two chunks: not the ten the whole recording carries");
  assert.equal(w.claudeCalls.length, 0, "and free, as it always was");
  w.claude = quizModel();
  const { a, rows } = await quiz(w, sid, { count: 4 });
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 4);
  for (const q of rows) assert.ok(inside(q.cite), `a question cited ${q.cite.start_ms}-${q.cite.end_ms}`);
  assert.ok([...shown(w)].every((i) => i >= 12 && i <= 35));
  assert.equal(a.scope_start_ms, A.startMs);
  assert.equal(a.scope_end_ms, A.endMs);
});

scenario("range: FLASHCARDS are offered only what the part can carry, cite only inside it, and are never shown what lies outside it", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, A);
  assert.equal((await call(w, "generate-flashcards", { sourceId: sid, action: "capacity" })).json.capacity, 4);
  w.claude = cardModel();
  const { a, rows } = await deck(w, sid, { count: 4 });
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 4);
  for (const c of rows) assert.ok(inside({ start_ms: c.start_ms, end_ms: c.end_ms }), `a card cited ${c.start_ms}-${c.end_ms}`);
  assert.ok([...shown(w)].every((i) => i >= 12 && i <= 35));
  assert.equal(a.scope_start_ms, A.startMs);
});

scenario("range: it scopes generation and NOTHING ELSE: the transcript and the chapters of the source are not touched", async ({ w }) => {
  const sid = await seed();
  await db.query(`update public.transcripts set chapters = $2::jsonb where source_id = $1`, [sid, JSON.stringify([{ title: "All", start_ms: 0, end_ms: DURATION, description: "x" }])]);
  const before = await one<{ segments: unknown[]; chapters: unknown }>(`select segments, chapters from public.transcripts where source_id = $1`, [sid]);
  await setRange(sid, A);
  w.claude = summaryModel();
  await summarise(w, sid);
  const after = await one<{ segments: unknown[]; chapters: unknown }>(`select segments, chapters from public.transcripts where source_id = $1`, [sid]);
  assert.deepEqual(after, before, "every segment and every chapter, as they were");
  assert.equal(after.segments.length, COUNT);
  assert.equal(await n(`select 1 from public.sources`), 1, "no new source");
  const row = await one<{ duration_ms: number }>(`select duration_ms from public.sources where id = $1`, [sid]);
  assert.equal(row.duration_ms, DURATION, "the file is not cut");
});

/* ---------------------------------------------------------------------------- the segment on the boundary */

/** Segments with hand-set times so each edge case is one segment. Text carries a marker the model's prompt would show. */
const edge = (i: number, start: number, end: number) => ({ id: i, text: `Segment ${i} ${LINE}`, start_ms: start, end_ms: end });
const RANGE_E = { startMs: 30_000, endMs: 90_000 };
const EDGE_SEGMENTS = [
  edge(0, 0, 20_000),
  edge(1, 20_000, 28_000), // ends before the range: OUT
  edge(2, 28_000, 36_000), // starts 2.0 s before the range: past the slack, so OUT, whole (never cut to its last 6 s)
  edge(3, 28_500, 36_000), // starts exactly the slack before: IN
  edge(4, 29_000, 40_000), // starts 1.0 s before: IN, whole
  edge(5, 40_000, 60_000),
  edge(6, 60_000, 80_000),
  edge(7, 80_000, 91_500), // ends exactly the slack past: IN
  edge(8, 86_000, 91_501), // ends 1 ms past the slack: OUT
  edge(9, 88_000, 92_000), // ends 2.0 s past: OUT
  edge(10, 92_000, 110_000),
];
const IN_E = [3, 4, 5, 6, 7];

scenario("range: A SEGMENT IS IN OR OUT, NEVER CUT: wholly inside give or take 1.5 s, and the edges are exact", async ({ w }) => {
  const sid = await seedRecordingIn(db, EDGE_SEGMENTS, 110_000);
  await setRange(sid, RANGE_E);
  w.claude = summaryModel();
  const { a, sections } = await summarise(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.deepEqual([...shown(w)].sort((x, y) => x - y), IN_E, "exactly the segments inside, with the slack, and every one of them WHOLE");
  for (const s of sections) assert.ok(inside(s.cite, RANGE_E));
  // The first unit starts at the first segment that is in and the last ends at the last: nothing is cut to the range.
  assert.equal(Math.min(...sections.map((s) => s.cite.start_ms)), 28_500, "the straddler that starts 1.5 s early is kept whole, starting where it starts");
  assert.equal(Math.max(...sections.map((s) => s.cite.end_ms)), 91_500, "and so is the one that ends 1.5 s late");
  assert.ok(Math.min(...sections.map((s) => s.cite.start_ms)) >= RANGE_E.startMs - RANGE_SLACK_MS, "no citation lands more than the slack before the part");
  assert.ok(Math.max(...sections.map((s) => s.cite.end_ms)) <= RANGE_E.endMs + RANGE_SLACK_MS, "or more than the slack after it");
});

/* -------------------------------------------------------------------------------- too short: honest refusal */

scenario("range: a part that holds NO segment is refused as no text, for a quiz and for a deck, with no model call", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, { startMs: 1_000, endMs: 4_000 }); // inside the first segment, which runs 0 to 10 s: it is not wholly in
  for (const fn of ["generate-quiz", "generate-flashcards"] as const) {
    const r = await call(w, fn, { sourceId: sid, action: "capacity" });
    assert.equal(r.status, 409, fn);
    assert.equal(r.json.error, "no_text", fn);
  }
  assert.equal(w.claudeCalls.length, 0);
});

scenario("range: a part with a little text OFFERS what it can, and refuses a bigger ask honestly", async ({ w }) => {
  const sid = await seed();
  const SHORT = { startMs: 0, endMs: 70_000 }; // seven segments: one unit with a little text
  await setRange(sid, SHORT);
  const cap = await call(w, "generate-quiz", { sourceId: sid, action: "capacity" });
  const can = cap.json.capacity as number;
  assert.ok(can >= 1 && can < 5, `a part this short carries a few questions, not five: ${can}`);
  assert.ok(can < 10, "and far fewer than the whole recording's ten");
  const tooMany = await call(w, "generate-quiz", quizStart(sid, { count: 5 }));
  assert.equal(tooMany.status, 422, "five is more than the part supports: refused before any model call");
  assert.equal(tooMany.json.error, "exceeds_capacity");
  assert.equal(tooMany.json.capacity, can, "and it says how many it can");
  assert.equal(w.claudeCalls.length, 0);
  w.claude = quizModel();
  const { a, rows } = await quiz(w, sid, { count: can });
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, can, "it writes what it offered");
  for (const q of rows) assert.ok(inside(q.cite, SHORT));
});

scenario("range: a part whose text is too little for ANY question refuses a quiz with the count it can carry: none", async ({ w }) => {
  // One short sentence: it is in the part, it is text, and it is under the floor for an askable chunk.
  const sid = await seedRecordingIn(db, [{ id: 0, text: "Hello.", start_ms: 0, end_ms: 5_000 }, ...transcriptOf(12).slice(1).map((s) => ({ ...s, start_ms: s.start_ms + 100_000, end_ms: s.end_ms + 100_000 }))], 230_000);
  await setRange(sid, { startMs: 0, endMs: 6_000 });
  const cap = await call(w, "generate-quiz", { sourceId: sid, action: "capacity" });
  assert.ok(cap.status === 409 || cap.json.capacity === 0, `refused: ${cap.status} ${JSON.stringify(cap.json)}`);
  const ask = await call(w, "generate-quiz", quizStart(sid, { count: 5 }));
  assert.ok([409, 422].includes(ask.status), `${ask.status} ${JSON.stringify(ask.json)}`);
  assert.equal(w.claudeCalls.length, 0, "nothing is spent on it");
});

scenario("range: a SUMMARY of a part that holds nothing fails as no text, honestly, and calls no model", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, { startMs: 1_000, endMs: 4_000 });
  w.claude = summaryModel();
  const r = await call(w, "generate-summary", { sourceId: sid });
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "failed", `${r.status} ${JSON.stringify(r.json)}`);
  assert.equal(a.error_code, "no_text");
  assert.equal(w.claudeCalls.length, 0);
});

/* ------------------------------------------------------------------------------------------ resume and handover */

const WIDE = { startMs: 0, endMs: 420_000 }; // 0:00 to 7:00: four units, eight chunks: a quiz of five asks the model twice (four slots a call)
const WIDE_CHANGED = { startMs: 0, endMs: 300_000 };
const BIG = 120; // twenty minutes: ten units, thirty chunks
const RANGE_BIG_A = { startMs: 0, endMs: 1_080_000 }; // 0:00 to 18:00
const RANGE_BIG_B = { startMs: 480_000, endMs: 1_080_000 }; // 8:00 to 18:00: disjoint from what the first batch of A covered

scenario("range: a summary 'Try again' RESUMES when the part is unchanged, and does not repeat the batch that worked", async ({ w }) => {
  const sid = await seed(BIG);
  await setRange(sid, RANGE_BIG_A);
  const real = summaryModel();
  let mains = 0;
  w.claude = (c) => (c.system.includes("You summarise study material") && ++mains === 2 ? { status: 429, body: "scripted" } : real(c));
  const first = await summarise(w, sid);
  assert.equal(first.a.status, "partial");
  assert.equal(first.a.resume_cursor, 8);
  w.claude = real;
  const before = w.claudeCalls.length;
  const second = await summarise(w, sid);
  assert.equal(second.a.status, "ready", String(second.a.error_message));
  const calls = w.claudeCalls.slice(before).filter((c) => c.system.includes("You summarise study material"));
  assert.ok(!calls[0].user.includes("Segment 0 "), "the resume starts at the cursor: the first batch is not asked again");
});

scenario("range: a summary 'Try again' after the part CHANGED starts again over the new part: no section from the old cut is left, none cites outside the new", async ({ w }) => {
  const sid = await seed(BIG);
  await setRange(sid, RANGE_BIG_A);
  const real = summaryModel();
  let mains = 0;
  w.claude = (c) => (c.system.includes("You summarise study material") && ++mains === 2 ? { status: 429, body: "scripted" } : real(c));
  const first = await summarise(w, sid);
  assert.equal(first.a.status, "partial");
  assert.ok(first.sections.some((s) => s.cite.start_ms < RANGE_BIG_B.startMs - RANGE_SLACK_MS), "the partial summary holds sections from the old part, before the new one begins");
  // The reader picks another part, then presses Try again.
  await setRange(sid, RANGE_BIG_B);
  w.claude = real;
  const before = w.claudeCalls.length;
  const second = await summarise(w, sid);
  assert.equal(second.a.status, "ready", String(second.a.error_message));
  for (const s of second.sections) assert.ok(inside(s.cite, RANGE_BIG_B), `a section cites ${s.cite.start_ms}-${s.cite.end_ms}, outside the part picked now`);
  const mainCalls = w.claudeCalls.slice(before).filter((c) => c.system.includes("You summarise study material"));
  assert.ok(mainCalls.length > 0 && mainCalls[0].user.includes("Segment 48 "), "it began again, at the start of the NEW part, not at the old cursor");
  assert.equal(second.a.scope_start_ms, RANGE_BIG_B.startMs, "and now records the new part");
});

scenario("range: removing the range also stops a resume: the old partial was cut another way", async ({ w }) => {
  const sid = await seed(BIG);
  await setRange(sid, RANGE_BIG_A);
  const real = summaryModel();
  let mains = 0;
  w.claude = (c) => (c.system.includes("You summarise study material") && ++mains === 2 ? { status: 429, body: "scripted" } : real(c));
  await summarise(w, sid);
  await setRange(sid, null);
  w.claude = real;
  const before = w.claudeCalls.length;
  const second = await summarise(w, sid);
  assert.equal(second.a.status, "ready", String(second.a.error_message));
  assert.ok(w.claudeCalls.slice(before).find((c) => c.system.includes("You summarise study material"))!.user.includes("Segment 0 "), "from the very start");
  assert.equal(second.a.scope_start_ms, null);
});

scenario("range: a HANDOVER cuts the transcript exactly as the run it continues, even if the part is changed while it runs", async ({ w }) => {
  const sid = await seed(BIG);
  await setRange(sid, RANGE_BIG_A);
  const realNow = Date.now;
  let skew = 0;
  Date.now = () => realNow() + skew;
  const model = summaryModel();
  w.claude = (c) => { if (c.n === 1) skew = 120_000; return model(c); };
  // At the moment a fresh worker is started, the reader picks another part. The continuation must not notice.
  w.onHandover = async () => { await setRange(sid, RANGE_BIG_B); };
  const { a, sections } = await summarise(w, sid);
  assert.equal(w.handovers.length, 1, "the run did hand over");
  assert.equal(a.status, "ready", String(a.error_message));
  for (const s of sections) assert.ok(inside(s.cite, RANGE_BIG_A), `a section cites ${s.cite.start_ms}-${s.cite.end_ms}, outside the part the run was started over`);
  assert.deepEqual(w.handovers[0].body.range, RANGE_BIG_A, "the job carried the part it was started over");
  assert.ok(sections.some((s) => s.cite.start_ms < RANGE_BIG_B.startMs - RANGE_SLACK_MS), "and the early part, which the new range would have dropped, is in the summary");
  assert.equal(a.scope_start_ms, RANGE_BIG_A.startMs, "recorded as what it was built from");
});

scenario("range: a QUIZ resume is refused when the part changed since, and is allowed when it did not", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, WIDE);
  const real = quizModel();
  let asked = 0;
  w.claude = (c) => (++asked === 2 ? { status: 429, body: "scripted" } : real(c));
  const first = await quiz(w, sid, { count: 5 });
  assert.equal(first.a.status, "partial");
  const kept = first.rows.length;
  // Changed: refused, and nothing was touched.
  await setRange(sid, WIDE_CHANGED);
  const refused = await call(w, "generate-quiz", { sourceId: sid, resume: true });
  assert.equal(refused.status, 409);
  assert.equal(refused.json.error, "range_changed");
  assert.equal((await quizOf(sid)).rows.length, kept, "the partial quiz was not touched");
  // Unchanged: resumes, and completes inside the part it was started over.
  await setRange(sid, WIDE);
  w.claude = real;
  const ok = await call(w, "generate-quiz", { sourceId: sid, resume: true });
  assert.equal(ok.status, 202, JSON.stringify(ok.json));
  await settle();
  const done = await quizOf(sid);
  assert.equal(done.a.status, "ready", String(done.a.error_message));
  assert.equal(done.rows.length, 5);
  for (const q of done.rows) assert.ok(inside(q.cite, WIDE));
});

scenario("range: a DECK resume is refused when the part changed since, and is allowed when it did not", async ({ w }) => {
  const sid = await seed();
  await setRange(sid, WIDE);
  const real = cardModel();
  let asked = 0;
  w.claude = (c) => (++asked === 2 ? { status: 429, body: "scripted" } : real(c));
  const first = await deck(w, sid, { count: 5 });
  assert.equal(first.a.status, "partial");
  const kept = first.rows.length;
  await setRange(sid, WIDE_CHANGED);
  const refused = await call(w, "generate-flashcards", { sourceId: sid, resume: true });
  assert.equal(refused.status, 409);
  assert.equal(refused.json.error, "range_changed");
  assert.equal((await cardsOf(sid)).rows.length, kept);
  await setRange(sid, WIDE);
  w.claude = real;
  const ok = await call(w, "generate-flashcards", { sourceId: sid, resume: true });
  assert.equal(ok.status, 202, JSON.stringify(ok.json));
  await settle();
  const done = await cardsOf(sid);
  assert.equal(done.a.status, "ready", String(done.a.error_message));
  assert.equal(done.rows.length, 5);
  for (const c of done.rows) assert.ok(inside({ start_ms: c.start_ms, end_ms: c.end_ms }, WIDE));
});

/* ----------------------------------------------------------------------------------------- the document path */

scenario("range: a DOCUMENT is untouched: its activities record no part, and its chunks are not cut", async ({ w }) => {
  const { seedSource } = await import("./harness.ts");
  const sid = await seedSource(db, USER_A, 12);
  w.claude = summaryModel();
  const r = await call(w, "generate-summary", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.scope_start_ms, null);
  assert.equal(a.scope_end_ms, null);
  assert.ok(w.handovers.every((h) => !("range" in h.body) || h.body.range === undefined), "no job of a document carries a range");
  void SERVICE_KEY;
});

/**
 * A FLASHCARD DECK of timed media, through the real `generate-flashcards/index.ts` and the harness the documents use.
 *
 * Same boundary as the summary and the quiz, for the one tool whose output PERSISTS: a deck lives on with its due dates, so a
 * bad citation written into it stays wrong across sessions. Every card is stored with the TIME RANGE of the unit it came from
 * (`start_ms`, `end_ms`) and a NULL page, never a unit number; a card whose prose names a page is not stored; the scope is the
 * whole source. Assertions are on EVERY write, not only the final rows.
 *
 * Proof that these would notice a broken seam: `npm run mutate:glue recording flashcards`.
 */
import assert from "node:assert/strict";
import { bootDb, call, seedSource, settle, USER_A, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { support } from "./support.ts";
import { SEGMENT_MS, seedRecording as seedRecordingIn, transcriptOf } from "./recording-fixtures.ts";
import { buildTranscriptUnits } from "../_shared/transcript-units.ts";
import { CARDS } from "../_shared/run-rig.mjs";

const db = await bootDb();
const { scenario, n, activity } = support(db);
const FN = "generate-flashcards" as const;
const COUNT = 60; // ten minutes: five units, two chunks each
const DURATION = COUNT * SEGMENT_MS;
const seed = () => seedRecordingIn(db, transcriptOf(COUNT), DURATION);
const start = (sourceId: string, over: Record<string, unknown> = {}) => ({ sourceId, title: "Deck", count: 5, ...over });
const UNITS = buildTranscriptUnits(transcriptOf(COUNT), { durationMs: DURATION });

type Stored = { slot: number; position: number; question: string; answer: string; explanation: string; page: number | null; start_ms: number | null; end_ms: number | null };
const cards = async (sid: string) => {
  const a = await activity(sid, "flashcards");
  const rows = (await db.query<Stored>(
    `select c.slot, c.position, c.question, c.answer, c.explanation, c.page, c.start_ms, c.end_ms from public.flashcards c
       join public.flashcard_sets z on z.run_id = c.run_id where z.activity_id = $1 order by c.position`, [a.id])).rows;
  return { a, rows };
};
const writesTo = (w: { writes: Array<{ table: string; body: string }> }, table: string) => w.writes.filter((x) => x.table === table && x.body).map((x) => x.body);

/** The harness's own card replies, with one behaviour per slot and per attempt. */
function model(how: (slot: number, attempt: number) => "good" | "badEvidence" | "page" | "pageExplanation") {
  const tried = new Map<number, number>();
  return (c: ClaudeCall): ClaudeReply => {
    const asked = CARDS.parse(c.user) as Array<{ slot: number; chunkId: string; text: string }>;
    const attempts = new Map<number, number>();
    for (const s of asked) { const k = (tried.get(s.slot) ?? 0) + 1; tried.set(s.slot, k); attempts.set(s.slot, k); }
    const body = JSON.parse(CARDS.reply(asked, (s: { slot: number }) => (how(s.slot, attempts.get(s.slot)!) === "badEvidence" ? "badEvidence" : "good")));
    for (const e of body.cards) {
      if (e.card && how(e.slot, attempts.get(e.slot)!) === "pageExplanation") {
        const num = asked.find((s) => s.slot === e.slot)!.text.match(/Segment (\d+)/)![1];
        e.card.explanation = `As the speaker says on page ${num}, the idea holds.`;
      }
      if (e.card && how(e.slot, attempts.get(e.slot)!) === "page") {
        // A number the cited chunk really contains, so the shared numbers-in-text check lets it through and only the guard remains.
        const num = asked.find((s) => s.slot === e.slot)!.text.match(/Segment (\d+)/)![1];
        e.card.question = `On page ${num} of the audio, what does the speaker describe?`;
      }
    }
    return { text: JSON.stringify(body) };
  };
}

async function run(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], sid: string, over: Record<string, unknown> = {}) {
  const r = await call(w, FN, start(sid, over));
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return cards(sid);
}

/* ------------------------------------------------------------------------------------------ capacity */

scenario("recording flashcards: capacity is answered from the units, free, with no model call", async ({ w }) => {
  const sid = await seed();
  const r = await call(w, FN, { sourceId: sid, action: "capacity" });
  assert.equal(r.status, 200);
  assert.equal(r.json.capacity, 10, "five units, two askable chunks each");
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await n(`select 1 from public.source_pages`), 0, "timed media never gets a row in source_pages");
});

/* ------------------------------------------------------------------------------------ the happy path */

scenario("recording flashcards: every card is stored with the time range of a real unit and NO page", async ({ w }) => {
  const sid = await seed();
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5);
  const boundaries = new Set(UNITS.map((u) => `${u.start_ms}-${u.end_ms}`));
  for (const c of rows) {
    assert.equal(c.page, null, "a card of timed media stores no page");
    assert.ok(boundaries.has(`${c.start_ms}-${c.end_ms}`), "exactly one unit's range");
    assert.ok(c.start_ms! >= 0 && c.end_ms! <= DURATION, "inside the recording");
  }
  assert.deepEqual(rows.map((c) => c.start_ms), UNITS.map((u) => u.start_ms), "one card from each stretch, first to last");
});

scenario("recording flashcards: no write the function made ever carries a page or a unit number", async ({ w }) => {
  const sid = await seed();
  w.claude = model((slot, attempt) => (slot === 1 && attempt === 1 ? "badEvidence" : "good"));
  const { a } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  for (const body of writesTo(w, "flashcards")) {
    for (const r of [JSON.parse(body)].flat()) if ("page" in r) assert.equal(r.page, null, `a card write carried a page: ${body.slice(0, 160)}`);
  }
  const rejections = writesTo(w, "flashcard_rejections");
  assert.ok(rejections.length > 0, "a rejection was recorded, so this checks the table");
  for (const body of rejections) for (const r of [JSON.parse(body)].flat()) assert.equal(r.chunk_page, null, "chunk_page is a unit number");
  const stored = (await db.query<{ chunk_page: number | null; chunk_text: string | null }>(`select chunk_page, chunk_text from public.flashcard_rejections`)).rows;
  assert.ok(stored.every((r) => r.chunk_page === null && r.chunk_text), "the chunk's words are kept for the audit, its unit number is not");
  const numbered = writesTo(w, "activities").flatMap((b) => [JSON.parse(b)].flat()).filter((r) => Array.isArray(r.phase_pages) && r.phase_pages.length > 0);
  assert.ok(numbered.length > 0, "the deck's own heartbeat still names its slots");
  for (const r of numbered) assert.ok(r.phase_pages.every((x: number) => x >= 1 && x <= 5), "card numbers, one to five");
});

scenario("recording flashcards: a deck built from audio survives a round trip: read back, replaced, and resumed, with its times intact", async ({ w }) => {
  const sid = await seed();
  const first = await run(w, sid);
  const times = first.rows.map((c) => [c.start_ms, c.end_ms]);
  // The review queue the reader's session reads returns the cards with a null page (the times come from the table).
  const session = (await db.query<{ id: string }>(`insert into public.flashcard_sessions (activity_id, user_id) values ($1, $2) returning id`, [first.a.id, USER_A])).rows[0].id;
  assert.ok(session);
  const queue = (await db.query<{ card_id: string; page: number | null }>(`select card_id, page from public.flashcard_review_queue($1, 'UTC', false)`, [first.a.id])).rows;
  assert.equal(queue.length, 5);
  assert.ok(queue.every((q) => q.page === null), "no page comes back for a card of timed media");
  // A replacement writes a new deck and prunes the old; the new one carries times too.
  const replaced = await run(w, sid, { replace: true });
  assert.equal(replaced.rows.length, 5);
  assert.deepEqual(replaced.rows.map((c) => [c.start_ms, c.end_ms]), times, "same recording, same stretches");
  assert.equal(await n(`select 1 from public.flashcards where page is not null`), 0);
  assert.equal(await n(`select 1 from public.flashcards`), 5, "the old deck was pruned");
});

/* ------------------------------------------------------------------- what the model writes in prose */

scenario("recording flashcards: a card that names a page number is NOT stored, and is asked again", async ({ w }) => {
  const sid = await seed();
  w.claude = model((slot, attempt) => (slot === 2 && attempt === 1 ? "page" : "good"));
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5, "the retry wrote slot 2 again");
  for (const c of rows) assert.ok(!/\bpages?\b/i.test(`${c.question} ${c.answer} ${c.explanation}`));
  for (const body of writesTo(w, "flashcards")) assert.ok(!/on page \d+/i.test(body), "the card never reached the database");
});

scenario("recording flashcards: Grasp's own explanation naming a page is refused too, because it is read for as long as the deck lives", async ({ w }) => {
  const sid = await seed();
  w.claude = model((slot, attempt) => (slot === 3 && attempt === 1 ? "pageExplanation" : "good"));
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 5, "asked again and recovered");
  for (const c of rows) assert.ok(!/\bpages?\b/i.test(c.explanation));
  for (const body of writesTo(w, "flashcards")) assert.ok(!/on page \d+/i.test(body));
});

scenario("recording flashcards: a slot that keeps naming a page is lost honestly: partial, 4 of 5", async ({ w }) => {
  const sid = await seed();
  w.claude = model((slot) => (slot === 2 ? "page" : "good"));
  const { a, rows } = await run(w, sid);
  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "cards_not_written");
  assert.equal(rows.length, 4);
});

/* ------------------------------------------------------------------------------------------- scope */

scenario("recording flashcards: timed media is made into cards as a whole: a section scope is refused", async ({ w }) => {
  const sid = await seed();
  const section = await call(w, FN, start(sid, { scope: { kind: "section", title: "Part", from_page: 1, to_page: 2 } }));
  assert.equal(section.status, 400);
  assert.equal(await n(`select 1 from public.activities`), 0, "nothing was claimed");
  assert.equal(w.claudeCalls.length, 0);
  const whole = await call(w, FN, start(sid, { scope: { kind: "document" } }));
  assert.equal(whole.status, 202, JSON.stringify(whole.json));
  await settle();
});

/* ------------------------------------------------------------------- a short file offers what it can */

const SHORT = () => seedRecordingIn(db, transcriptOf(10), 100_000);

scenario("recording flashcards: a short file that can carry two cards is OFFERED two, and writes them", async ({ w }) => {
  const sid = await SHORT();
  assert.equal((await call(w, FN, { sourceId: sid, action: "capacity" })).json.capacity, 2);
  const { a, rows } = await run(w, sid, { count: 2 });
  assert.equal(a.status, "ready", String(a.error_message));
  assert.equal(rows.length, 2);
  for (const c of rows) assert.equal(c.page, null);
});

scenario("recording flashcards: only the count a source can carry is added: three against two is a 400, five against two a 422, none is refused", async ({ w }) => {
  const sid = await SHORT();
  assert.equal((await call(w, FN, start(sid, { count: 3 }))).status, 400);
  const five = await call(w, FN, start(sid, { count: 5 }));
  assert.equal(five.status, 422);
  assert.equal(five.json.capacity, 2);
  const none = await seedRecordingIn(db, transcriptOf(1), 10_000);
  assert.equal((await call(w, FN, { sourceId: none, action: "capacity" })).json.capacity, 0);
  for (const count of [0, 1, 2, 5]) {
    const r = await call(w, FN, start(none, { count }));
    assert.ok(r.status === 400 || r.status === 422, `${count}: ${r.status}`);
  }
  assert.equal(await n(`select 1 from public.activities`), 0);
  assert.equal(w.claudeCalls.length, 0);
});

scenario("recording flashcards: a document keeps its counts: 3 against a capacity of 12, and 7 of 7, are still a 400", async ({ w }) => {
  const doc = await seedSource(db, USER_A, 12);
  assert.equal((await call(w, FN, start(doc, { count: 3 }))).status, 400);
  const seven = await seedSource(db, USER_A, 7);
  assert.equal((await call(w, FN, { sourceId: seven, action: "capacity" })).json.capacity, 7);
  assert.equal((await call(w, FN, start(seven, { count: 7 }))).status, 400);
  assert.equal(await n(`select 1 from public.activities`), 0);
});

scenario("recording flashcards: the schema allows one citation per card: a page, or a time range, never both and never neither", async () => {
  const sid = await seed();
  const act = (await db.query<{ id: string }>(`insert into public.activities (source_id, user_id, kind, status) values ($1, $2, 'flashcards', 'processing') returning id`, [sid, USER_A])).rows[0].id;
  const run_id = (await db.query<{ run_id: string }>(`insert into public.flashcard_sets (run_id, activity_id, title, requested_count, scope, slot_count) values (gen_random_uuid(), $1, 't', 5, '{"kind":"document"}', 5) returning run_id`, [act])).rows[0].run_id;
  const insert = (page: number | null, a: number | null, b: number | null) =>
    db.query(`insert into public.flashcards (activity_id, run_id, position, slot, question, answer, explanation, page, start_ms, end_ms, evidence)
              values ($1, $2, 1, 1, 'q', 'a', 'e', $3, $4, $5, '[{"text":"x","match":"exact"}]'::jsonb)`, [act, run_id, page, a, b]);
  await assert.rejects(insert(3, 0, 1000), /flashcards_one_citation_check/, "both");
  await assert.rejects(insert(null, null, null), /flashcards_one_citation_check/, "neither");
  await assert.rejects(insert(null, 5000, 1000), /flashcards_one_citation_check/, "a range that ends before it starts");
  await insert(3, null, null);
  await db.query(`delete from public.flashcards`);
  await insert(null, 0, 1000);
});

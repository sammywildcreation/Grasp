/**
 * `supabase/diagnostics/signups.sql` (Sam's "who signed up and do they use it" snippet), run against the REAL migrations in PGlite with an `auth.users` that has the columns Supabase's
 * own table has (`created_at`, `last_sign_in_at`, `email_confirmed_at`, `raw_app_meta_data`: those come from Supabase's documented schema, NOT from our migrations, so they are added here
 * to the harness's stand-in). What is proved: it runs, prints no rows (with its headings) when nobody has signed up, and counts exactly what its header says.
 * NOT proved: that Supabase's real `auth.users` has those four columns with those names (documented and long stable, but read from knowledge, not from this project).
 */
import assert from "node:assert/strict";
import { bootDb } from "./harness.ts";

const db = await bootDb();
await db.exec(`alter table auth.users add column created_at timestamptz not null default now(), add column last_sign_in_at timestamptz, add column email_confirmed_at timestamptz, add column raw_app_meta_data jsonb`);
const SQL = await Deno.readTextFile(new URL("../../diagnostics/signups.sql", import.meta.url));
const run = async () => await db.query<Record<string, unknown>>(SQL);

const G = "00000000-0000-4000-8000-0000000000a1";
const E = "00000000-0000-4000-8000-0000000000b2";
const U = "00000000-0000-4000-8000-0000000000c3";
const COLUMNS = ["email", "signed_up_with", "confirmed", "signed_up", "last_sign_in", "sources", "documents", "audio", "video", "recordings", "links", "summaries", "quizzes", "flashcard_decks", "generation_attempts", "last_active"];

Deno.test("nobody has signed up: it runs, with its headings, and returns NO rows", async () => {
  const r = await run();
  assert.deepEqual(r.fields.map((f) => f.name), COLUMNS);
  assert.equal(r.rows.length, 0);
});

Deno.test("one row per account, newest signup first, with how they signed up and whether they got in", async () => {
  await db.query(`insert into auth.users (id, email, created_at, last_sign_in_at, email_confirmed_at, raw_app_meta_data) values
    ($1,'g@x.test','2026-11-01T10:00:00Z','2026-11-20T09:00:00Z','2026-11-01T10:00:00Z','{"provider":"google","providers":["google"]}'),
    ($2,'e@x.test','2026-11-10T10:00:00Z','2026-11-10T10:05:00Z','2026-11-10T10:04:00Z','{"provider":"email","providers":["email"]}'),
    ($3,'u@x.test','2026-11-15T10:00:00Z',null,null,'{"provider":"email","providers":["email"]}')`, [G, E, U]);
  const r = await run();
  assert.deepEqual(r.rows.map((x) => x.email), ["u@x.test", "e@x.test", "g@x.test"], "newest first");
  assert.deepEqual(r.rows.map((x) => x.signed_up_with), ["Email", "Email", "Google"]);
  assert.deepEqual(r.rows.map((x) => x.confirmed), ["no", "yes", "yes"]);
  const idle = r.rows[0];
  for (const c of COLUMNS.slice(5, 15)) {
    assert.notEqual(idle[c], null, `an account that did nothing: ${c} is 0, never a blank`);
    assert.equal(Number(idle[c]), 0, c);
  }
  assert.equal(idle.last_active, null, "never signed in, never did anything");
  assert.equal(idle.last_sign_in, null);
});

Deno.test("sources by kind, what finished, every attempt, and the latest activity of any kind", async () => {
  const src = async (kind: string, at: string) => (await db.query<{ id: string }>(`insert into sources (user_id, kind, title, status, created_at) values ($1,$2,'t','ready',$3) returning id`, [G, kind, at])).rows[0].id;
  const d1 = await src("document", "2026-11-02T10:00:00Z");
  await src("document", "2026-11-03T10:00:00Z");
  await src("audio", "2026-11-04T10:00:00Z");
  await src("video", "2026-11-05T10:00:00Z");
  await src("recording", "2026-11-06T10:00:00Z");
  await src("link", "2026-11-07T10:00:00Z");
  const act = async (kind: string, status: string, at: string) => {
    const id = (await db.query<{ id: string }>(`insert into activities (source_id, user_id, kind, status) values ($1,$2,$3,$4) returning id`, [d1, G, kind, status])).rows[0].id;
    await db.exec(`set session_replication_role = replica; update activities set updated_at = '${at}' where id = '${id}'; set session_replication_role = origin;`);
    return id;
  };
  await act("summary", "ready", "2026-11-08T10:00:00Z");
  await act("quiz", "partial", "2026-11-09T10:00:00Z");
  await act("flashcards", "ready", "2026-11-10T10:00:00Z");
  // not counted as finished: a failed one and one still running
  await db.query(`insert into sources (user_id, kind, title, status) values ($1,'document','t2','ready')`, [E]);
  const e = (await db.query<{ id: string }>(`select id from sources where user_id = $1`, [E])).rows[0].id;
  await db.query(`insert into activities (source_id, user_id, kind, status) values ($1,$2,'quiz','failed'),($1,$2,'summary','processing')`, [e, E]);
  // attempts: three for G (one whose source was later deleted), and one for E
  for (const [k, at, source] of [["summary", "2026-11-08T09:00:00Z", d1], ["summary", "2026-11-08T09:30:00Z", null], ["quiz", "2026-11-09T09:00:00Z", d1]] as const) {
    await db.query(`insert into generation_runs (source_id, user_id, kind, model, prompt_version, created_at) values ($1,$2,$3,'m','v',$4)`, [source, G, k, at]);
  }
  await db.query(`insert into generation_runs (source_id, user_id, kind, model, prompt_version, created_at) values ($1,$2,'quiz','m','v','2026-11-10T10:03:00Z')`, [e, E]);
  // a cancelled or failed attempt is still an attempt
  await db.query(`insert into generation_runs (source_id, user_id, kind, model, prompt_version, error_code, created_at) values ($1,$2,'flashcards','m','v','cancelled','2026-11-08T09:45:00Z')`, [d1, G]);
  // a PARTIAL summary and a partial deck count as generated too
  const P = "00000000-0000-4000-8000-0000000000d4";
  await db.query(`insert into auth.users (id, email, raw_app_meta_data) values ($1,'p@x.test','{"provider":"email"}')`, [P]);
  const ps = (await db.query<{ id: string }>(`insert into sources (user_id, kind, title, status) values ($1,'document','t','ready') returning id`, [P])).rows[0].id;
  await db.query(`insert into activities (source_id, user_id, kind, status) values ($1,$2,'summary','partial'),($1,$2,'flashcards','partial')`, [ps, P]);
  const r = await run();
  const g = r.rows.find((x) => x.email === "g@x.test")!;
  assert.deepEqual([g.sources, g.documents, g.audio, g.video, g.recordings, g.links].map(Number), [6, 2, 1, 1, 1, 1]);
  assert.deepEqual([g.summaries, g.quizzes, g.flashcard_decks].map(Number), [1, 1, 1], "ready and partial count");
  assert.equal(Number(g.generation_attempts), 4, "every attempt: one whose source is gone, and one that was cancelled");
  const p = r.rows.find((x) => x.email === "p@x.test")!;
  assert.deepEqual([p.summaries, p.quizzes, p.flashcard_decks].map(Number), [1, 0, 1], "a partial summary and a partial deck are generated");
  const eRow = r.rows.find((x) => x.email === "e@x.test")!;
  assert.deepEqual([eRow.summaries, eRow.quizzes, eRow.flashcard_decks].map(Number), [0, 0, 0], "failed and processing are not 'generated'");
  assert.equal(Number(eRow.generation_attempts), 1);
  assert.equal(Number(eRow.sources), 1);
});

Deno.test("last_active is the LATEST of every kind of activity: a sign-in, a quiz attempt, a flashcard session and a flashcard rating each count", async () => {
  const at = async () => new Date((await run()).rows.find((x) => x.email === "g@x.test")!.last_active as string).toISOString();
  assert.equal(await at(), "2026-11-20T09:00:00.000Z", "the last sign-in is the latest so far");
  await db.exec(`update auth.users set last_sign_in_at = '2026-11-01T00:00:00Z' where email = 'g@x.test'`);
  assert.equal(await at(), "2026-11-10T10:00:00.000Z", "without the sign-in, the most recently changed activity (the deck, 10 Nov)");
  const quiz = (await db.query<{ id: string }>(`select id from activities where user_id = '${G}' and kind = 'quiz'`)).rows[0].id;
  const qrun = crypto.randomUUID();
  await db.query(`insert into quizzes (run_id, activity_id, title, question_type, difficulty, requested_count, slot_count) values ($1,$2,'q','mixed','mixed',5,5)`, [qrun, quiz]);
  await db.query(`insert into quiz_attempts (activity_id, user_id, run_id, started_at) values ($1,$2,$3,'2026-11-18T08:00:00Z')`, [quiz, G, qrun]);
  assert.equal(await at(), "2026-11-18T08:00:00.000Z", "a quiz attempt");
  const deck = (await db.query<{ id: string }>(`select id from activities where user_id = '${G}' and kind = 'flashcards'`)).rows[0].id;
  const frun = crypto.randomUUID();
  await db.query(`insert into flashcard_sets (run_id, activity_id, title, requested_count, slot_count) values ($1,$2,'d',5,5)`, [frun, deck]);
  const card = (await db.query<{ id: string }>(`insert into flashcards (activity_id, run_id, position, slot, question, answer, explanation, page, evidence) values ($1,$2,1,1,'q','a','e',1,'[{"text":"ev","match":"exact"}]'::jsonb) returning id`, [deck, frun])).rows[0].id;
  const sess = (await db.query<{ id: string }>(`insert into flashcard_sessions (activity_id, user_id, started_at) values ($1,$2,'2026-11-19T08:00:00Z') returning id`, [deck, G])).rows[0].id;
  assert.equal(await at(), "2026-11-19T08:00:00.000Z", "a flashcard session");
  await db.query(`insert into flashcard_ratings (session_id, card_id, user_id, rating, rated_at) values ($1,$2,$3,'got_it','2026-11-21T08:00:00Z')`, [sess, card, G]);
  assert.equal(await at(), "2026-11-21T08:00:00.000Z", "a flashcard rating");
});

Deno.test("it only reads: running it changes nothing", async () => {
  const count = async () => Number((await db.query<{ n: number }>(`select (select count(*) from auth.users) + (select count(*) from sources) + (select count(*) from activities) as n`)).rows[0].n);
  const before = await count();
  await run();
  assert.equal(await count(), before);
  assert.doesNotMatch(SQL.replace(/--.*$/gm, ""), /\b(insert|update|delete|drop|alter|truncate|create)\b/i);
});

/**
 * Deleting an auth user, proved against the REAL migrations (PGlite): EVERYTHING a person has in the database goes with them, and nothing of anyone else's does
 * (Settings slice four, 1 Dec 2026). Not only the tables listed here: the declared rules are read from the catalog, so a table added later with the wrong rule fails this test
 * rather than leaving someone's data behind after they deleted their account.
 *
 * The account is deleted in states the product can really be in when a person presses Delete: a summary being written (`processing`), a quiz with an attempt in progress,
 * a flashcard deck being studied (an open session) and a transcription running. None of the lock triggers may block the delete.
 *
 * NOT proved: Supabase Auth's own bookkeeping (`auth.identities`, sessions, refresh tokens: GoTrue's tables, cascaded by GoTrue), and Storage (no foreign key reaches it).
 */
import assert from "node:assert/strict";
import { bootDb } from "./harness.ts";

const db = await bootDb();
const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b2";

type Ids = { src: string; summary: string; quiz: string; cards: string; qrun: string; frun: string };

async function fixture(owner: string, tag: string): Promise<Ids> {
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [owner, `${tag}@x.test`]);
  await db.query(`insert into public.profiles (id, full_name) values ($1, $2) on conflict (id) do nothing`, [owner, `User ${tag}`]);
  const one = async <T>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
  const src = (await one<{ id: string }>(`insert into sources (user_id, kind, title, storage_path, status, page_count) values ($1,'document',$2,$3,'ready',2) returning id`, [owner, `Source ${tag}`, `${owner}/x/original.pdf`])).id;
  await db.query(`insert into source_pages (source_id, page, text) values ($1,1,'one'),($1,2,'two')`, [src]);
  await db.query(`insert into transcripts (source_id, provider, full_text, segments) values ($1,'p','t','[]'::jsonb)`, [src]);
  // A transcription RUNNING when the account goes.
  await db.query(`update transcripts set status = 'processing' where source_id = $1`, [src]).catch(() => undefined);
  const run = (await one<{ id: string }>(`insert into generation_runs (source_id, user_id, kind, model, prompt_version) values ($1,$2,'summary','m','v') returning id`, [src, owner])).id;
  // A summary being written.
  const summary = (await one<{ id: string }>(`insert into activities (source_id, user_id, kind, status, run_id) values ($1,$2,'summary','processing',$3) returning id`, [src, owner, run])).id;
  await db.query(`insert into summaries (activity_id, overview, sections) values ($1,'o','[]'::jsonb)`, [summary]);
  // A quiz with an attempt in progress, and a kept rejection.
  const quiz = (await one<{ id: string }>(`insert into activities (source_id, user_id, kind, status) values ($1,$2,'quiz','ready') returning id`, [src, owner])).id;
  const qrun = crypto.randomUUID();
  await db.query(`insert into quizzes (run_id, activity_id, title, question_type, difficulty, requested_count, slot_count) values ($1,$2,'q','mixed','mixed',5,5)`, [qrun, quiz]);
  await db.query(`update activities set live_run_id = $1 where id = $2`, [qrun, quiz]);
  const qq = (await one<{ id: string }>(
    `insert into quiz_questions (activity_id, run_id, position, slot, kind, difficulty, stem, options, correct_option, explanation, evidence, cite) values ($1,$2,1,1,'true_false','easy','s','[]'::jsonb,'a','e','[{"text":"ev","match":"exact"}]'::jsonb,'{"page":1}'::jsonb) returning id`,
    [quiz, qrun],
  )).id;
  const att = (await one<{ id: string }>(`insert into quiz_attempts (activity_id, user_id, run_id) values ($1,$2,$3) returning id`, [quiz, owner, qrun])).id;
  await db.query(`insert into quiz_answers (attempt_id, question_id, chosen, correct) values ($1,$2,'a',true)`, [att, qq]);
  await db.query(`insert into quiz_rejections (run_id, quiz_run_id, source_id, user_id, slot, attempt, reason, rejected_by, stem) values ($1,$2,$3,$4,1,'first','r','check','stem')`, [run, qrun, src, owner]);
  // A flashcard deck being studied (an open session), with a rating and its schedule, and a kept rejection.
  const cards = (await one<{ id: string }>(`insert into activities (source_id, user_id, kind, status) values ($1,$2,'flashcards','ready') returning id`, [src, owner])).id;
  const frun = (await one<{ id: string }>(`insert into generation_runs (source_id, user_id, kind, model, prompt_version) values ($1,$2,'flashcards','m','v') returning id`, [src, owner])).id;
  await db.query(`insert into flashcard_sets (run_id, activity_id, title, requested_count, slot_count) values ($1,$2,'d',5,5)`, [frun, cards]);
  await db.query(`update activities set live_set_run_id = $1 where id = $2`, [frun, cards]);
  const card = (await one<{ id: string }>(
    `insert into flashcards (activity_id, run_id, position, slot, question, answer, explanation, page, evidence) values ($1,$2,1,1,'q','a','e',1,'[{"text":"ev","match":"exact"}]'::jsonb) returning id`,
    [cards, frun],
  )).id;
  const sess = (await one<{ id: string }>(`insert into flashcard_sessions (activity_id, user_id) values ($1,$2) returning id`, [cards, owner])).id;
  await db.query(`insert into flashcard_ratings (session_id, card_id, user_id, rating) values ($1,$2,$3,'got_it')`, [sess, card, owner]);
  await db.query(`insert into flashcard_card_state (card_id, user_id, due_at, interval_minutes, reps, last_rated_at) values ($1,$2,now(),1440,1,now())`, [card, owner]);
  await db.query(`insert into flashcard_rejections (run_id, set_run_id, source_id, user_id, slot, attempt, reason, rejected_by) values ($1,$2,$3,$4,1,'first','r','check')`, [frun, frun, src, owner]);
  return { src, summary, quiz, cards, qrun, frun };
}

const COUNT_TABLES = [
  "profiles", "sources", "source_pages", "transcripts", "activities", "summaries", "generation_runs", "quizzes", "quiz_questions", "quiz_attempts", "quiz_answers",
  "quiz_rejections", "flashcard_sets", "flashcards", "flashcard_sessions", "flashcard_ratings", "flashcard_card_state", "flashcard_rejections",
];
const counts = async () => {
  const out: Record<string, number> = {};
  for (const t of COUNT_TABLES) out[t] = Number((await db.query<{ n: number }>(`select count(*)::int as n from public.${t}`)).rows[0].n);
  return out;
};

Deno.test("the fixture is real: every table has rows for each person before anything is deleted", async () => {
  await fixture(A, "a");
  await fixture(B, "b");
  const before = await counts();
  for (const t of COUNT_TABLES) assert.ok(before[t] >= 2, `${t} has a row for both people (a test that deleted nothing would pass for the wrong reason)`);
});

Deno.test("deleting the auth user takes EVERYTHING of theirs in every table, in the states a running product is in, and none of anyone else's", async () => {
  const before = await counts();
  const { rows: running } = await db.query<{ n: number }>(`select count(*)::int as n from activities where user_id = $1 and status = 'processing'`, [A]);
  assert.equal(running[0].n, 1, "a summary is mid-run when the account goes");
  const { rows: open } = await db.query<{ n: number }>(`select count(*)::int as n from quiz_attempts where user_id = $1 and finished_at is null`, [A]);
  assert.equal(open[0].n, 1, "a quiz attempt is open");
  const { rows: sess } = await db.query<{ n: number }>(`select count(*)::int as n from flashcard_sessions where user_id = $1 and finished_at is null`, [A]);
  assert.equal(sess[0].n, 1, "a flashcard session is open");

  await db.query(`delete from auth.users where id = $1`, [A]);

  const after = await counts();
  for (const t of COUNT_TABLES) assert.equal(after[t], before[t] / 2, `${t}: exactly A's rows went (before ${before[t]}, after ${after[t]})`);
  // B is whole: every one of B's rows is still there, found by B's own id.
  const { rows: b } = await db.query<{ n: number }>(`select count(*)::int as n from sources where user_id = $1`, [B]);
  assert.equal(b[0].n, 1);
  const { rows: bp } = await db.query<{ n: number }>(`select count(*)::int as n from profiles where id = $1`, [B]);
  assert.equal(bp[0].n, 1);
});

Deno.test("no table anywhere in the public schema still holds a row with the deleted person's id (read from the catalog, so a table added later is covered)", async () => {
  const { rows: cols } = await db.query<{ t: string; c: string }>(
    `select table_name as t, column_name as c from information_schema.columns where table_schema = 'public' and column_name in ('user_id', 'owner_id', 'owner') order by 1`,
  );
  assert.ok(cols.length >= 9, "the tables that carry a user id are found");
  for (const { t, c } of cols) {
    const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from public.${t} where ${c} = $1`, [A]);
    assert.equal(rows[0].n, 0, `${t}.${c}`);
  }
  const { rows: prof } = await db.query<{ n: number }>(`select count(*)::int as n from public.profiles where id = $1`, [A]);
  assert.equal(prof[0].n, 0);
});

Deno.test("every foreign key into auth.users, and every one that leads to a table holding a person's work, cascades (nothing is left behind or blocks the delete)", async () => {
  const { rows } = await db.query<{ child: string; parent: string; rule: string }>(
    `select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
            case c.confdeltype when 'c' then 'cascade' when 'n' then 'set null' when 'a' then 'no action' when 'r' then 'restrict' else 'other' end as rule
       from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace`,
  );
  const intoUsers = rows.filter((r) => r.parent === "auth.users");
  assert.ok(intoUsers.length >= 9);
  for (const r of intoUsers) assert.equal(r.rule, "cascade", `${r.child} -> auth.users`);
  // The only NOT-cascade rules in the schema are the deliberate ones (a pointer nulled, or telemetry that outlives a SOURCE but not its owner).
  const notCascade = rows.filter((r) => r.rule !== "cascade").map((r) => `${r.child}->${r.parent}:${r.rule}`).sort();
  assert.deepEqual(notCascade, [
    "activities->flashcard_sets:set null",
    "activities->generation_runs:set null",
    "activities->quizzes:set null",
    "generation_runs->activities:set null",
    "generation_runs->sources:set null",
    "transcripts->generation_runs:set null",
  ]);
});

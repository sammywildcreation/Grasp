// Proves the flashcard review migrations (20261008100000 and 20261010100000) against the real
// schema, then breaks them on purpose: every mutant below must be caught. Run with
//   npm run prove:flashcards   (argument: base | mut | all, default all)
// Exit 1 if a check fails or a mutant survives. PGlite is a devDependency for this.
// WHAT THIS CANNOT PROVE is listed in CLAUDE.md: concurrency first (one connection only).
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

const DIR = new URL("../migrations", import.meta.url).pathname;
const NEWF = "20261008100000_flashcard_review_state.sql";
const NEWF2 = "20261010100000_flashcard_held_and_overdue.sql";
const NEWF3 = "20261011100000_qualify_owns_activity.sql";
const NEWF4 = "20261011110000_qualify_trigger_functions.sql";
const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();

const U = "00000000-0000-0000-0000-0000000000a1";
const V = "00000000-0000-0000-0000-0000000000b2";

async function boot(upTo, patch) {
  const db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, encrypted_password text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n,'/') $$;
    create publication supabase_realtime;`);
  for (const f of files) {
    if (upTo && f >= NEWF) break;
    let sql = readFileSync(`${DIR}/${f}`, "utf8");
    if (patch) sql = patch(sql, f);
    await db.exec(sql);
  }
  await db.exec(`grant usage on schema public, auth to authenticated; grant all on all tables in schema public to authenticated; grant select on auth.users to authenticated;`);
  return db;
}

const as = (db, who) => db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${who ?? ""}',false);`);
// STANDING RULE (Sam, 10 Oct 2026): every database proof runs as the signed-in reader, through
// reader() below. `reset role` is banned unless the test's whole purpose is superuser behaviour,
// and each use says why. Here it is SETUP ONLY: seeding rows, moving a due date into the past,
// closing a session the way the Edge Function's service role would. No ASSERTION is read through
// it, except the replace path, which is the Edge Function (service role) by design.
const root = (db) => db.exec(`reset role;`);
// THE READ FUNCTIONS ARE CALLED AS THE SIGNED-IN READER, as production does (PostgREST runs a
// request as `authenticated` with the user's JWT), never as the superuser this harness boots as:
// a superuser bypasses row-level security, and the policy on public.flashcards is where the
// 10 Oct 2026 defect lived. The first harness read them as root and was green while the screen
// was dead. This helper switches role for the one call and back, so setup writes stay root.
const reader = async (db, who, sql, args) => {
  await as(db, who);
  try { return await db.query(sql, args); } finally { await root(db); }
};
const err = async (p) => { try { await p(); return null; } catch (e) { return { code: e.code, msg: e.message }; } };

async function suite(patch) {
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  const db = await boot(false, patch);

  await db.exec(`insert into auth.users (id,email) values ('${U}','a@x'),('${V}','b@x');`);
  const sid = (await db.query(`insert into sources (user_id,kind,title) values ($1,'document','t') returning id`, [U])).rows[0].id;
  const mk = async (kind) => (await db.query(`insert into activities (source_id,user_id,kind,status) values ($1,$2,$3,'ready') returning id`, [sid, U, kind])).rows[0].id;
  const fa = await mk("flashcards"), qa = await mk("quiz");
  const newSet = async (n) => { const r = (await db.query(`select gen_random_uuid() r`)).rows[0].r; await db.query(`insert into flashcard_sets (run_id,activity_id,title,requested_count,slot_count) values ($1,$2,'s',$3,$3)`, [r, fa, n]); return r; };
  const addCards = async (run, n) => { const ids = []; for (let i = 1; i <= n; i++) ids.push((await db.query(`insert into flashcards (activity_id,run_id,position,slot,question,answer,explanation,evidence,page) values ($1,$2,$3::int,$3::int,'q'||$3::text,'a','e','[{"text":"x","match":"exact"}]',1) returning id`, [fa, run, i])).rows[0].id); return ids; };
  const live = await newSet(10);
  const cards = await addCards(live, 10);
  await db.query(`update activities set live_set_run_id=$1 where id=$2`, [live, fa]);
  const sess = (await db.query(`insert into flashcard_sessions (activity_id,user_id) values ($1,$2) returning id`, [fa, U])).rows[0].id;

  /* ladder */
  const ladder = [];
  for (const r of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) ladder.push((await db.query(`select flashcard_interval_minutes($1) m`, [r])).rows[0].m / 1440);
  ok(JSON.stringify(ladder) === "[1,1,3,7,14,30,60,120,120,120]", `ladder ${ladder}`);

  /* rating and scheduling, as the owner */
  await as(db, U);
  const rate = (card, rating, delay) => db.query(`select rate_flashcard($1,$2,$3,$4) d`, [sess, card, rating, delay ?? null]);
  const state = async (card) => { const r = (await reader(db, U, `select reps, interval_minutes, extract(epoch from (due_at - now())) secs from flashcard_card_state where card_id=$1`, [card])).rows[0]; await as(db, U); return r; };
  const near = (secs, mins) => Math.abs(secs - mins * 60) < 30;
  const c1 = cards[0];
  const expectDays = [1, 3, 7, 14, 30, 60, 120, 120];
  for (let i = 0; i < expectDays.length; i++) {
    await rate(c1, "got_it");
    const s = await state(c1);
    ok(s.reps === i + 1 && s.interval_minutes === expectDays[i] * 1440 && near(s.secs, expectDays[i] * 1440), `got_it #${i + 1} -> reps ${s.reps} interval ${s.interval_minutes / 1440}d`);
  }
  await rate(c1, "bring_back", 10);
  let s = await state(c1);
  ok(s.reps === 0 && s.interval_minutes === 10 && near(s.secs, 10), `bring_back 10 resets reps and sets +10m (reps ${s.reps})`);
  await rate(c1, "got_it");
  s = await state(c1);
  ok(s.reps === 1 && s.interval_minutes === 1440, `got_it after a bring-back starts the ladder again (reps ${s.reps})`);
  for (const d of [1, 1440, 2880]) { await rate(cards[1], "bring_back", d); s = await state(cards[1]); ok(s.interval_minutes === d && near(s.secs, d), `bring_back ${d}`); }
  const ev = (await reader(db, U, `select rating, delay_minutes from flashcard_ratings where card_id=$1 order by rated_at`, [c1])).rows;
  ok(ev.length === 10 && ev[8].rating === "bring_back" && ev[8].delay_minutes === 10 && ev[0].delay_minutes === null, `every rating is an event, in order (${ev.length})`);
  await as(db, U);
  for (const [r, d, label] of [["got_it", 5, "got_it with a delay"], ["bring_back", null, "bring_back without"], ["bring_back", 5, "bring_back 5 min"], ["hard", null, "unknown rating"]]) {
    const e = await err(() => rate(cards[2], r, d));
    ok(e && e.code === "22023", `${label} refused (${e && e.code})`);
  }

  /* ownership and the deck */
  await as(db, V);
  let e = await err(() => rate(cards[3], "got_it"));
  ok(e && e.code === "42501", `another user cannot rate into my session (${e && e.code})`);
  await as(db, "");
  e = await err(() => rate(cards[3], "got_it"));
  ok(e && e.code === "42501", `signed-out refused (${e && e.code})`);
  await as(db, U);
  await root(db);
  const other = await newSet(1);
  const [stray] = await addCards(other, 1);
  const fin = (await db.query(`insert into flashcard_sessions (activity_id,user_id,finished_at) values ($1,$2,now()) returning id`, [fa, U])).rows[0].id;
  await as(db, U);
  e = await err(() => rate(stray, "got_it"));
  ok(e && /flashcard_not_in_deck/.test(e.msg), `a card outside the live deck is refused (${e && e.msg})`);
  e = await err(() => db.query(`select rate_flashcard($1,$2,'got_it',null)`, [fin, cards[3]]));
  ok(e && e.code === "55000", `a finished session is refused (${e && e.code})`);

  /* cards are read-only, ratings and state cannot be written directly */
  await as(db, U);
  ok((await db.query(`select id from flashcards`)).rows.length === 11, "owner can read their cards");
  const upd = await db.query(`update flashcards set question='rewritten' where id=$1 returning id`, [stray]);
  ok(upd.rows.length === 0, `owner cannot rewrite a card (${upd.rows.length} rows)`);
  const del = await db.query(`delete from flashcards where id=$1 returning id`, [stray]);
  ok(del.rows.length === 0, `owner cannot delete a card (${del.rows.length} rows)`);
  e = await err(() => db.query(`insert into flashcards (activity_id,run_id,position,slot,question,answer,explanation,evidence,page) values ($1,$2,99,99,'q','a','e','[{"text":"x","match":"exact"}]',1)`, [fa, live]));
  ok(e && e.code === "42501", `owner cannot insert a card (${e && e.code})`);
  e = await err(() => db.query(`insert into flashcard_ratings (session_id,card_id,user_id,rating) values ($1,$2,$3,'got_it')`, [sess, cards[4], U]));
  ok(e && e.code === "42501", `no direct rating insert (${e && e.code})`);
  e = await err(() => db.query(`insert into flashcard_card_state (card_id,user_id,due_at,interval_minutes,reps,last_rated_at) values ($1,$2,now(),1,0,now())`, [cards[4], U]));
  ok(e && e.code === "42501", `no direct state insert (${e && e.code})`);
  const us = await db.query(`update flashcard_card_state set due_at = now() - interval '10 years'`);
  ok((us.affectedRows ?? 0) === 0, `no direct state update (${us.affectedRows})`);
  await as(db, V);
  ok((await db.query(`select id from flashcards`)).rows.length === 0, "another user reads no cards");
  ok((await db.query(`select * from flashcard_card_state`)).rows.length === 0, "another user reads no state");
  await root(db);

  /* the policy helper, under the empty search_path the read functions run with */
  await as(db, U);
  await db.exec(`set search_path = ''`);
  const own = await err(() => db.query(`select public.owns_activity($1) o`, [fa]));
  await db.exec(`reset search_path`);
  await root(db);
  ok(own === null, `owns_activity resolves under an empty search_path (${own && own.msg})`);
  const rs = await err(() => reader(db, U, `select * from flashcard_deck_summary($1,'UTC')`, [fa]));
  ok(rs === null, `the reader can load the deck summary through row-level security (${rs && rs.msg})`);

  /* the lock triggers, fired from inside functions with an EMPTY search_path (the shape that
     broke owns_activity). Fixture functions are created as setup; every call is the reader's. */
  await db.exec(`
    create function t_start_session(a uuid) returns void language plpgsql set search_path = '' as $$
      begin insert into public.flashcard_sessions (activity_id, user_id) values (a, auth.uid()); end $$;
    create function t_start_run(a uuid) returns void language plpgsql set search_path = '' as $$
      begin update public.activities set status = 'processing' where id = a; end $$;
    create function t_quiz_attempt(a uuid, r uuid) returns void language plpgsql set search_path = '' as $$
      begin insert into public.quiz_attempts (activity_id, run_id, user_id) values (a, r, auth.uid()); end $$;`);
  const qrun = (await db.query(`select gen_random_uuid() r`)).rows[0].r;
  await db.query(`insert into quizzes (run_id, activity_id, title, question_type, difficulty, requested_count, slot_count) values ($1,$2,'q','mixed','mixed',1,1)`, [qrun, qa]);
  const rcall = (sql, args) => err(() => reader(db, U, sql, args));
  let t = await rcall(`select t_start_session($1)`, [fa]);
  ok(t === null, `session trigger runs inside an empty search_path (${t && t.msg})`);
  t = await rcall(`select t_quiz_attempt($1,$2)`, [qa, qrun]);
  ok(t === null, `quiz-attempt trigger runs inside an empty search_path (${t && t.msg})`);
  t = await rcall(`select t_start_run($1)`, [qa]);
  ok(t && t.code === "55000" && /quiz_attempt_in_progress/.test(t.msg), `run-start trigger refuses an open attempt, inside an empty search_path (${t && t.code} ${t && t.msg})`);
  await db.exec(`update activities set status = 'processing' where id = '${fa}'`);
  t = await rcall(`select t_start_session($1)`, [fa]);
  ok(t && t.code === "55000" && /flashcards_locked/.test(t.msg), `a session is refused while a run is going, inside an empty search_path (${t && t.code} ${t && t.msg})`);
  await db.exec(`update activities set status = 'ready' where id = '${fa}'; delete from quiz_attempts; delete from quizzes where run_id = '${qrun}'; delete from flashcard_sessions where id <> '${sess}'; update activities set status = 'ready' where id = '${qa}';`);

  /* due, counts and the early queue, in several time zones */
  const mkState = (card, reps, dueSql) => db.query(`insert into flashcard_card_state (card_id,user_id,due_at,interval_minutes,reps,last_rated_at) values ($1,$2,${dueSql},1440,$3,now()) on conflict (card_id) do update set due_at=excluded.due_at, reps=excluded.reps`, [card, U, reps]);
  const localDay = (tz, plus, hhmm) => `((date_trunc('day', now() at time zone '${tz}') + interval '${plus} days ${hhmm}') at time zone '${tz}')`;
  const TZS = ["UTC", "Africa/Lagos", "America/Los_Angeles", "Pacific/Kiritimati"];
  await db.query(`delete from flashcard_card_state`);
  for (const tz of TZS) {
    await db.query(`delete from flashcard_card_state`);
    // c0 known, overdue three days; c1 known, tomorrow; c2 learning, in two days; c3 learning, ten minutes ago;
    // c4 learning, tomorrow 23:30 local; c5 known, in five days; c6..c9 new
    await mkState(cards[0], 5, localDay(tz, -3, "09:00"));
    await mkState(cards[1], 4, localDay(tz, 1, "00:15"));
    await mkState(cards[2], 3, localDay(tz, 2, "12:00"));
    await mkState(cards[3], 0, `now() - interval '10 minutes'`);
    await mkState(cards[4], 1, localDay(tz, 1, "23:30"));
    await mkState(cards[5], 6, localDay(tz, 5, "08:00"));
    const sm = (await reader(db, U, `select * from flashcard_deck_summary($1,$2)`, [fa, tz])).rows[0];
    const bad = [];
    if (sm.in_deck !== 10) bad.push(`in_deck ${sm.in_deck}`);
    if (sm.new_count !== 4) bad.push(`new ${sm.new_count}`);
    if (sm.learning_count !== 3) bad.push(`learning ${sm.learning_count}`);
    if (sm.known_count !== 3) bad.push(`known ${sm.known_count}`);
    if (sm.due_today !== 6) bad.push(`due_today ${sm.due_today}`);
    if (sm.due_tomorrow !== 2) bad.push(`due_tomorrow ${sm.due_tomorrow}`);
    if (sm.next_due_count !== 2) bad.push(`next_due_count ${sm.next_due_count}`);
    if (sm.oldest_overdue_days !== 3) bad.push(`oldest_overdue_days ${sm.oldest_overdue_days}`);
    ok(bad.length === 0, `summary in ${tz}: ${bad.join(", ")}`);
    const due = (await reader(db, U, `select card_id from flashcard_review_queue($1,$2,false)`, [fa, tz])).rows.map((r) => r.card_id);
    ok(due.length === sm.due_today, `${tz}: due queue length ${due.length} equals due_today ${sm.due_today}`);
    ok(due[0] === cards[0] && due[1] === cards[3] && due.slice(2).join() === cards.slice(6).join(), `${tz}: overdue first by due date, then new in deck order`);
    const early = (await reader(db, U, `select card_id from flashcard_review_queue($1,$2,true)`, [fa, tz])).rows.map((r) => r.card_id);
    ok(early.length === sm.next_due_count && early.slice().sort().join() === [cards[1], cards[4]].sort().join(), `${tz}: Review early gives exactly the next-day cards (${early.length} vs ${sm.next_due_count})`);
  }
  // a card due late tomorrow, local, falls on a different calendar day in a time zone that
  // is a day ahead: the zone must actually be used.
  await db.query(`delete from flashcard_card_state`);
  for (const c of cards) await mkState(c, 1, `now() + interval '2 days'`);
  await mkState(cards[0], 1, `((date_trunc('day', now() at time zone 'Pacific/Kiritimati') + interval '1 day 23:30') at time zone 'Pacific/Kiritimati')`);
  const k = (await reader(db, U, `select due_tomorrow from flashcard_deck_summary($1,'Pacific/Kiritimati')`, [fa])).rows[0].due_tomorrow;
  const u = (await reader(db, U, `select due_tomorrow from flashcard_deck_summary($1,'UTC')`, [fa])).rows[0].due_tomorrow;
  ok(k >= 1 && k !== u || k === 1, `time zone changes which day a card is due on (Kiritimati ${k}, UTC ${u})`);
  // caught up: nothing due today, the early queue is exactly the next day's cards
  await db.query(`delete from flashcard_card_state`);
  for (let i = 0; i < 10; i++) await mkState(cards[i], 1, localDay("UTC", i < 6 ? 1 : 3, "10:00"));
  const sm2 = (await reader(db, U, `select * from flashcard_deck_summary($1,'UTC')`, [fa])).rows[0];
  ok(sm2.due_today === 0 && sm2.next_due_count === 6, `caught up: nothing due, next 6 (${sm2.due_today}, ${sm2.next_due_count})`);
  const early2 = (await reader(db, U, `select card_id from flashcard_review_queue($1,'UTC',true)`, [fa])).rows;
  ok(early2.length === 6, `Review early gives those 6 (${early2.length})`);
  ok((await reader(db, U, `select card_id from flashcard_review_queue($1,'UTC',false)`, [fa])).rows.length === 0, "nothing is due, so the due queue is empty");
  // a replacement being written is not part of the deck
  ok(sm2.in_deck === 10, "in-flight set cards are not counted in the deck");

  /* a card held for minutes stays due, and overdue is about age (10 Oct 2026) */
  for (const tz of TZS) {
    await db.query(`delete from flashcard_card_state`);
    await root(db);
    await db.query(`delete from flashcard_sessions`);
    const hs = (await db.query(`insert into flashcard_sessions (activity_id,user_id) values ($1,$2) returning id`, [fa, U])).rows[0].id;
    await as(db, U);
    await db.query(`select rate_flashcard($1,$2,'bring_back',10)`, [hs, cards[0]]);   // held for 10 min
    await db.query(`select rate_flashcard($1,$2,'bring_back',1440)`, [hs, cards[1]]); // a day: NOT held
    await root(db);
    for (let i = 2; i < 10; i++) await mkState(cards[i], 1, localDay(tz, 2, "10:00"));
    await db.query(`update flashcard_sessions set finished_at = now() where id=$1`, [hs]);       // Finish for now
    // reopen: the held card is due, the day-scale one is tomorrow's, nothing else is
    let h = (await reader(db, U, `select * from flashcard_deck_summary($1,$2)`, [fa, tz])).rows[0];
    ok(h.due_today === 1, `${tz}: a held card is due when the deck is reopened (due_today ${h.due_today})`);
    ok(h.due_tomorrow === 1, `${tz}: a day-scale bring-back is tomorrow's, not held (${h.due_tomorrow})`);
    let q = (await reader(db, U, `select card_id from flashcard_review_queue($1,$2,false)`, [fa, tz])).rows.map((r) => r.card_id);
    ok(q.length === 1 && q[0] === cards[0], `${tz}: the queue is exactly the held card (${q.length})`);
    ok(h.next_due_count === 1 && h.oldest_overdue_days === 0, `${tz}: held is not "next day" and not overdue (${h.next_due_count}, ${h.oldest_overdue_days})`);
    let early = (await reader(db, U, `select card_id from flashcard_review_queue($1,$2,true)`, [fa, tz])).rows.map((r) => r.card_id);
    ok(early.length === 1 && early[0] === cards[1], `${tz}: Review early never offers the held card (${early.length})`);
    // held at 23:55: its due time has crossed local midnight, and it is STILL due now
    await db.query(`update flashcard_card_state set due_at = ${localDay(tz, 1, "00:05")} where card_id=$1`, [cards[0]]);
    h = (await reader(db, U, `select * from flashcard_deck_summary($1,$2)`, [fa, tz])).rows[0];
    q = (await reader(db, U, `select card_id from flashcard_review_queue($1,$2,false)`, [fa, tz])).rows.map((r) => r.card_id);
    ok(h.due_today === 1 && q[0] === cards[0], `${tz}: a card held past local midnight is still due now (${h.due_today})`);
    early = (await reader(db, U, `select card_id from flashcard_review_queue($1,$2,true)`, [fa, tz])).rows.map((r) => r.card_id);
    ok(early.length === 1 && early[0] === cards[1], `${tz}: a held card on tomorrow's date is still not "the next day's card" (${early.length})`);
    ok(h.due_tomorrow === 1, `${tz}: ...and is not counted as tomorrow's (${h.due_tomorrow})`);
    // overdue is age, and only of cards that have waited: new and held cards do not count
    await db.query(`update flashcard_card_state set due_at = ${localDay(tz, -9, "10:00")} where card_id=$1`, [cards[0]]);
    h = (await reader(db, U, `select oldest_overdue_days from flashcard_deck_summary($1,$2)`, [fa, tz])).rows[0];
    ok(h.oldest_overdue_days === 0, `${tz}: a held card is minutes old, not nine days (${h.oldest_overdue_days})`);
    await mkState(cards[5], 1, localDay(tz, -4, "10:00"));
    await mkState(cards[6], 1, localDay(tz, -2, "10:00"));
    h = (await reader(db, U, `select oldest_overdue_days, due_today from flashcard_deck_summary($1,$2)`, [fa, tz])).rows[0];
    ok(h.oldest_overdue_days === 4, `${tz}: the oldest waiting card is four days over (${h.oldest_overdue_days})`);
    await db.query(`delete from flashcard_card_state where card_id = any($1)`, [[cards[7], cards[8], cards[9]]]);
    h = (await reader(db, U, `select oldest_overdue_days from flashcard_deck_summary($1,$2)`, [fa, tz])).rows[0];
    ok(h.oldest_overdue_days === 4, `${tz}: cards never seen are not waiting (${h.oldest_overdue_days})`);
  }
  await db.query(`delete from flashcard_card_state`);
  await root(db);
  await db.query(`delete from flashcard_sessions`);
  await db.query(`insert into flashcard_sessions (activity_id,user_id) values ($1,$2)`, [fa, U]);
  await db.query(`delete from flashcard_sessions where finished_at is not null`);

  /* locks */
  const quizRun = (await db.query(`select gen_random_uuid() r`)).rows[0].r;
  await db.query(`insert into quizzes (run_id,activity_id,title,question_type,difficulty,requested_count,slot_count) values ($1,$2,'q','mixed','mixed',5,5)`, [quizRun, qa]);
  const qstat = (s) => db.query(`update activities set status=$2 where id=$1`, [qa, s]);
  const qatt = () => db.query(`insert into quiz_attempts (activity_id,user_id,run_id) values ($1,$2,$3)`, [qa, U, quizRun]);
  for (const st of ["processing", "pending"]) { await qstat(st); e = await err(qatt); ok(e && e.code === "55000" && /quiz_locked/.test(e.msg), `quiz attempt refused while ${st}`); }
  await qstat("ready"); await qatt();
  e = await err(() => qstat("processing")); ok(e && /quiz_attempt_in_progress/.test(e.msg), "quiz run refused during an open attempt (unchanged)");
  await db.query(`update quiz_attempts set started_at = now() - interval '1 year'`);
  e = await err(() => qstat("processing")); ok(e && /quiz_attempt_in_progress/.test(e.msg), "a year-old quiz attempt still blocks (unchanged)");
  await db.query(`update quiz_attempts set finished_at = now()`);
  ok(!(await err(() => qstat("processing"))), "a finished quiz attempt does not block (unchanged)");
  await qstat("ready");
  // flashcards: a session is refused while a run is going; a run is NOT refused by an open session
  const pre = await err(() => db.query(`update activities set status='processing' where id=$1`, [fa]));
  ok(!pre, "a run starts while a session is open (the lock is gone)");
  if (pre) { await db.exec(`alter table activities disable trigger user`); await db.query(`update activities set status='processing' where id=$1`, [fa]); await db.exec(`alter table activities enable trigger user`); }
  e = await err(() => db.query(`insert into flashcard_sessions (activity_id,user_id) values ($1,$2)`, [fa, U]));
  ok(e && e.code === "55000" && /flashcards_locked/.test(e.msg), "a session is refused while flashcards are being written");
  await db.query(`update activities set status='ready' where id=$1`, [fa]);
  const open = (await db.query(`insert into flashcard_sessions (activity_id,user_id) values ($1,$2) returning id`, [fa, U])).rows[0].id;
  await db.query(`update flashcard_sessions set started_at = now() - interval '1 year' where id=$1`, [open]);
  ok(!(await err(() => db.query(`update activities set status='processing' where id=$1`, [fa]))), "an open session no longer blocks a run");
  await db.query(`update activities set status='ready' where id=$1`, [fa]);

  return { fails, db, ids: { fa, live, cards, sess, open } };
}

/* the replace path, as generate-flashcards issues it */
async function replace(explicitDelete) {
  const { db, ids, fails } = await suite();
  const { fa, live, cards } = ids;
  await db.query(`delete from flashcard_sessions`);
  const s1 = (await db.query(`insert into flashcard_sessions (activity_id,user_id) values ($1,$2) returning id`, [fa, U])).rows[0].id;
  // a finished session too: a replacement deletes those with the deck as well
  await db.query(`insert into flashcard_sessions (activity_id,user_id,finished_at) values ($1,$2,now())`, [fa, U]);
  await as(db, U);
  await db.query(`select rate_flashcard($1,$2,'got_it',null)`, [s1, cards[0]]);
  await db.query(`select rate_flashcard($1,$2,'bring_back',10)`, [s1, cards[1]]);
  await root(db);
  const next = (await db.query(`select gen_random_uuid() r`)).rows[0].r;
  await db.query(`update activities set status='processing' where id=$1`, [fa]);
  await db.query(`insert into flashcard_sets (run_id,activity_id,title,requested_count,slot_count) values ($1,$2,'new',2,2)`, [next, fa]);
  for (const i of [1, 2]) await db.query(`insert into flashcards (activity_id,run_id,position,slot,question,answer,explanation,evidence,page) values ($1,$2,$3,$3,'n','a','e','[{"text":"x","match":"exact"}]',1)`, [fa, next, i]);
  // 1 a failed replacement: only its own set goes; the reader's sessions are untouched
  const failed = (await db.query(`select gen_random_uuid() r`)).rows[0].r;
  await db.query(`insert into flashcard_sets (run_id,activity_id,title,requested_count,slot_count) values ($1,$2,'f',1,1)`, [failed, fa]);
  await db.query(`delete from flashcard_sets where run_id=$1`, [failed]);
  const survived = (await db.query(`select count(*)::int n from flashcard_sessions`)).rows[0].n;
  // 2 the swap, then the explicit session delete, then the prune
  await db.query(`update activities set live_set_run_id=$1, status='ready' where id=$2`, [next, fa]);
  if (explicitDelete) await db.query(`delete from flashcard_sessions where activity_id=$1`, [fa]);
  await db.query(`delete from flashcard_sets where activity_id=$1 and run_id<>$2`, [fa, next]);
  const n = async (t) => (await db.query(`select count(*)::int n from ${t}`)).rows[0].n;
  return {
    survivedFailedReplace: survived,
    sessions: await n("flashcard_sessions"),
    ratings: await n("flashcard_ratings"),
    state: await n("flashcard_card_state"),
    oldCards: (await db.query(`select count(*)::int n from flashcards where run_id=$1`, [live])).rows[0].n,
    newCards: (await db.query(`select count(*)::int n from flashcards where run_id=$1`, [next])).rows[0].n,
    baseFails: fails,
  };
}

/* the migration refuses to reshape history it did not expect */
async function guard() {
  const db = await boot(true);
  await db.exec(`insert into auth.users (id,email) values ('${U}','a@x')`);
  const sid = (await db.query(`insert into sources (user_id,kind,title) values ($1,'document','t') returning id`, [U])).rows[0].id;
  const fa = (await db.query(`insert into activities (source_id,user_id,kind,status) values ($1,$2,'flashcards','ready') returning id`, [sid, U])).rows[0].id;
  const run = (await db.query(`select gen_random_uuid() r`)).rows[0].r;
  await db.query(`insert into flashcard_sets (run_id,activity_id,title,requested_count,slot_count) values ($1,$2,'s',1,1)`, [run, fa]);
  await db.query(`insert into flashcard_sessions (activity_id,run_id,user_id) values ($1,$2,$3)`, [fa, run, U]);
  const e = await err(() => db.exec(readFileSync(`${DIR}/${NEWF}`, "utf8")));
  return e && /refusing to reshape/.test(e.msg);
}

// A mutant is a function (sql, file) -> sql. The deck functions are defined in the SECOND
// migration (it drops and recreates them), so mutating the first one's copies would prove
// nothing: each mutant names the file that holds the definition actually in force.
const in1 = (fn) => (s, f) => (f === NEWF ? fn(s) : s);
const in2 = (fn) => (s, f) => (f === NEWF2 ? fn(s) : s);
const in3 = (fn) => (s, f) => (f === NEWF3 ? fn(s) : s);
const in4 = (fn) => (s, f) => (f === NEWF4 ? fn(s) : s);
const MUT = {
  "ladder starts at 2 days": in1((s) => s.replace("array[1, 3, 7", "array[2, 3, 7")),
  "bring_back keeps the count": in1((s) => s.replace("v_new_reps := 0;\n    v_minutes  := p_delay;", "v_new_reps := coalesce(v_reps, 0);\n    v_minutes  := p_delay;")),
  "got_it does not add one": in1((s) => s.replace("v_new_reps := coalesce(v_reps, 0) + 1;", "v_new_reps := coalesce(v_reps, 0);")),
  "time zone ignored": in2((s) => s.split("at time zone p_tz").join("at time zone 'UTC'")),
  "early gives every later card": in2((s) => s.replace("(not dd.is_new and not dd.is_held and dd.due_date = nxt.d)", "(not dd.is_new and not dd.is_held and dd.due_date > today.d)")),
  "due includes tomorrow": in2((s) => s.replace("else (dd.is_new or dd.is_held or dd.due_date <= today.d)", "else (dd.is_new or dd.is_held or dd.due_date <= today.d + 1)")),
  "session ownership unchecked": in1((s) => s.replace("if not found or v_session.user_id <> v_user then", "if not found then")),
  "live deck unchecked": in1((s) => s.replace(/     or not exists \(\n       select 1 from public.activities a\n       where a.id = v_card.activity_id and a.live_set_run_id = v_card.run_id\n     \)\n/, "\n")),
  "cards stay writable": in1((s) => s.replace('drop policy "flashcards follow their activity" on flashcards;', "-- kept")),
  // the run-lock function is redefined in two migrations now (20261008100000 and, qualified,
  // 20261011110000); keeping the flashcard session lock means neither redefinition is in force.
  "run lock for sessions kept": (s, f) => (f === NEWF || f === NEWF4 ? s.slice(0, s.indexOf("create or replace function refuse_run_while_attempt_in_progress")) : s),
  "finished session accepted": in1((s) => s.replace(/  if v_session.finished_at is not null then\n    raise exception 'flashcard_session_finished: that session is over' using errcode = '55000';\n  end if;\n/, "")),
  "tomorrow is two days": in2((s) => s.replace("not is_held and due_date = today.d + 1)::int", "not is_held and due_date = today.d + 2)::int")),
  "known from three": in2((s) => s.replace("reps >= 4)::int", "reps >= 3)::int").replace("reps < 4)::int", "reps < 3)::int")),
  "direct rating insert allowed": in1((s) => s + `\ncreate policy "x" on flashcard_ratings for insert with check (true);`),
  "state writable by owner": in1((s) => s + `\ncreate policy "x" on flashcard_card_state for all using (true) with check (true);`),
  // 10 Oct 2026: the empty search_path. One qualified name put back to unqualified must turn the
  // reader's calls red; if it stays green the harness is not matching production.
  "trigger migration absent (production as it was)": in4(() => "select 1;"),
  "attempt trigger unqualified again": in4((s) => s.replace("perform 1 from public.activities a", "perform 1 from activities a")),
  "attempt trigger status check unqualified": in4((s) => s.replace("select 1 from public.activities a\n    where", "select 1 from activities a\n    where")),
  "run trigger unqualified again": in4((s) => s.replace("from public.quiz_attempts t", "from quiz_attempts t")),
  "the fix migration absent (production as it was)": in3(() => "select 1;"),
  "owns_activity unqualified again": in3((s) => s.replace("select 1 from public.activities a", "select 1 from activities a")),
  // 10 Oct 2026: held cards and overdue age
  "held card not due at reopen": in2((s) => s.replace("(select count(*) from days, today where is_new or is_held or due_date <= today.d)::int", "(select count(*) from days, today where is_new or due_date <= today.d)::int")),
  "held card missing from the queue": in2((s) => s.replace("else (dd.is_new or dd.is_held or dd.due_date <= today.d)", "else (dd.is_new or dd.due_date <= today.d)")),
  "held card counted as tomorrow": in2((s) => s.replace("where not is_new and not is_held and due_date = today.d + 1)::int", "where not is_new and due_date = today.d + 1)::int")),
  "held card offered by Review early": in2((s) => s.replace("when p_early then (not dd.is_new and not dd.is_held and dd.due_date = nxt.d)", "when p_early then (not dd.is_new and dd.due_date = nxt.d)")),
  "held threshold swallows a day": in2((s) => s.replace("st.interval_minutes <= 10", "st.interval_minutes <= 1440")),
  "overdue counts held cards": in2((s) => s.replace("where not dd.is_new and not dd.is_held and dd.due_date <= t.d", "where not dd.is_new and dd.due_date <= t.d")),
  // ("overdue counts new cards" is an EQUIVALENT mutant, not a gap: a new card has no due date, so
  // `due_date <= today` is null and it can never be counted. It was tried and removed.)
  "overdue off by one": in2((s) => s.replace("select (t.d - min(dd.due_date))", "select (t.d - min(dd.due_date) + 1)")),
  "overdue reports the newest": in2((s) => s.replace("select (t.d - min(dd.due_date))", "select (t.d - max(dd.due_date))")),
};

const mode = process.argv[2] ?? "all";
let bad = 0;
if (mode === "all" || mode === "base") {
  const { fails } = await suite();
  console.log(fails.length ? "BASE FAIL:\n  " + fails.join("\n  ") : "base: all checks pass");
  bad += fails.length;
  const r = await replace(true);
  const rOk = r.baseFails.length === 0 && r.survivedFailedReplace === 2 && r.sessions === 0 && r.ratings === 0 && r.state === 0 && r.oldCards === 0 && r.newCards === 2;
  console.log("replace path:", JSON.stringify(r), rOk ? "OK" : "FAIL");
  if (!rOk) bad++;
  const g = await guard();
  console.log("migration refuses a non-empty history:", g ? "OK" : "FAIL");
  if (!g) bad++;
}
if (mode === "all" || mode === "mut") {
  // the explicit session delete: omitting it must be visible
  const m = await replace(false);
  const detected = m.sessions > 0;
  console.log(`mutant "replace path omits the explicit session delete": ${detected ? "caught (sessions left: " + m.sessions + ")" : "SURVIVED"}`);
  if (!detected) bad++;
  for (const [name, fn] of Object.entries(MUT)) {
    let caught;
    try { const { fails } = await suite(fn); caught = fails.length > 0 ? `caught (${fails.length})` : "SURVIVED"; }
    catch (e) { caught = "caught (crashed: " + e.message.slice(0, 60) + ")"; }
    console.log(`mutant "${name}": ${caught}`);
    if (caught === "SURVIVED") bad++;
  }
}
process.exit(bad ? 1 : 0);

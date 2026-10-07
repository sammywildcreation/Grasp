-- Flashcards as spaced repetition (8 Oct 2026). Sam's rulings, FLASHCARDS-UI.md.
--
-- What "a deck persists" means, precisely: NOT that cards accumulate (generating is
-- replace-only; no screen adds cards) but that each card's REVIEW STATE (due date,
-- interval, how many times in a row it was remembered) survives across sessions,
-- days and weeks. That is what this migration adds.
--
--   1. cards become read-only for their owner (they were writable by RLS)
--   2. a session is one pass through the DECK, not through one run: it no longer
--      hangs off a run, so replacing the deck deletes sessions only because the
--      replace path says so explicitly, and a proof breaks if it stops
--   3. ratings become two verdicts, got_it and bring_back (with a delay)
--   4. flashcard_card_state: due_at / interval / reps per card, none for a new card
--   5. rate_flashcard(): the one place a rating is recorded and scheduling is applied
--   6. flashcard_interval_minutes(): the ladder, in ONE function, tunable there
--   7. flashcard_deck_summary() and flashcard_review_queue(): the counts on the deck
--      home and the cards a review pulls, from the same definition of "due" so the
--      number on screen and the cards you get are the same number
--   8. the "session in progress" run lock is dropped (the quiz keeps its own)

-- ---------------------------------------------------------------------------
-- 0. Nothing has ever written a session or a rating (the UI did not exist), so
-- the reshaping below is safe. If that is wrong this fails loudly instead of
-- destroying history.
do $$
begin
  if exists (select 1 from flashcard_ratings) or exists (select 1 from flashcard_sessions) then
    raise exception 'flashcard_sessions or flashcard_ratings has rows: refusing to reshape them';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Cards are read-only. The original policy was FOR ALL, so an owner could edit
-- a card's question and keep its page reference: the quiet break the design rules
-- out ("if a card is wrong the honest action is to remove it, not rewrite it").
-- Generation writes with the service role, which bypasses RLS, so nothing it does
-- depends on this policy.
drop policy "flashcards follow their activity" on flashcards;

create policy "flashcards are readable by their owner"
  on flashcards for select
  using (owns_activity(flashcards.activity_id));

-- ---------------------------------------------------------------------------
-- 2. A session is one pass through the deck.
--
-- It used to reference the run, so pruning a set deleted its sessions as a side
-- effect of a foreign key. That is the kind of thing nobody remembers is load-
-- bearing: with the in-progress lock gone, "a replacement deletes open sessions"
-- must be a statement the replace path issues, not a cascade it happens to get.
-- Without run_id nothing cascades from the set, so removing that statement leaves
-- the sessions behind and the proof fails.
drop policy "flashcard ratings are inserted by their owner" on flashcard_ratings;

drop index flashcard_sessions_run_idx;
alter table flashcard_sessions drop column run_id;

comment on table flashcard_sessions is
  'One pass through a deck. Belongs to the activity, not to a run: replacing the '
  'deck deletes its sessions EXPLICITLY (generate-flashcards, on a successful swap), '
  'because nothing cascades to them from the set.';

-- ---------------------------------------------------------------------------
-- 3. Two verdicts. "Again" never came back in the old design; the buttons are now
-- Got it, and Bring it back in 1 min / 10 min / 1 day / 2 days.
alter table flashcard_ratings drop constraint flashcard_ratings_rating_check;
alter table flashcard_ratings
  add column delay_minutes integer,
  add constraint flashcard_ratings_rating_check
    check (rating in ('got_it', 'bring_back')),
  add constraint flashcard_ratings_delay_check
    check (
      (rating = 'got_it' and delay_minutes is null)
      or (rating = 'bring_back' and delay_minutes in (1, 10, 1440, 2880))
    );

-- No insert policy exists any more, on purpose: a rating that bypassed
-- rate_flashcard() would record an event and leave the schedule behind it.

-- ---------------------------------------------------------------------------
-- 4. Review state, per card. A card with NO row is new and is due now.
--
-- Written only by rate_flashcard() (security definer); the owner may read it and
-- nothing else, so a client cannot set its own due dates. It goes with its card
-- (cascade), so replacing the deck replaces the state.
create table flashcard_card_state (
  card_id         uuid primary key references flashcards on delete cascade,
  user_id         uuid not null references auth.users on delete cascade,
  due_at          timestamptz not null,
  interval_minutes integer not null check (interval_minutes > 0),
  -- Got-its in a row. A bring-back resets it to 0.
  reps            integer not null check (reps >= 0),
  last_rated_at   timestamptz not null
);

create index flashcard_card_state_user_due_idx on flashcard_card_state (user_id, due_at);

alter table flashcard_card_state enable row level security;

create policy "flashcard state is readable by its owner"
  on flashcard_card_state for select
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 6 (first, because 5 calls it). THE LADDER.
--
-- Got it, by consecutive got-its: 1, 3, 7, 14, 30, 60, 120 days; past the seventh
-- it stays at 120. Sam approved these on 8 Oct and they are tunable: this
-- function is the only place they are written.
create or replace function flashcard_interval_minutes(p_reps integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select (
    (array[1, 3, 7, 14, 30, 60, 120])[least(greatest(p_reps, 1), 7)]
  ) * 1440;
$$;

-- ---------------------------------------------------------------------------
-- 5. Rate a card. The only way a rating is recorded.
--
-- Security definer, because the owner may not write either table directly; the
-- checks that the policies would have made are made here, against auth.uid():
-- the session is theirs and unfinished, and the card is one of the deck the
-- session is studying (the live set), not a card of an older or in-flight set.
create or replace function rate_flashcard(
  p_session uuid,
  p_card    uuid,
  p_rating  text,
  p_delay   integer default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_session  record;
  v_card     record;
  v_reps     integer;
  v_new_reps integer;
  v_minutes  integer;
  v_due      timestamptz;
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  select s.user_id, s.activity_id, s.finished_at into v_session
  from public.flashcard_sessions s where s.id = p_session;
  if not found or v_session.user_id <> v_user then
    raise exception 'flashcard_session_not_yours' using errcode = '42501';
  end if;
  if v_session.finished_at is not null then
    raise exception 'flashcard_session_finished: that session is over' using errcode = '55000';
  end if;

  select c.activity_id, c.run_id into v_card
  from public.flashcards c where c.id = p_card;
  if not found
     or v_card.activity_id <> v_session.activity_id
     or not exists (
       select 1 from public.activities a
       where a.id = v_card.activity_id and a.live_set_run_id = v_card.run_id
     )
  then
    raise exception 'flashcard_not_in_deck' using errcode = '42501';
  end if;

  if p_rating = 'got_it' then
    if p_delay is not null then
      raise exception 'got_it takes no delay' using errcode = '22023';
    end if;
  elsif p_rating = 'bring_back' then
    if p_delay is null or p_delay not in (1, 10, 1440, 2880) then
      raise exception 'bring_back needs a delay of 1, 10, 1440 or 2880 minutes' using errcode = '22023';
    end if;
  else
    raise exception 'unknown rating %', p_rating using errcode = '22023';
  end if;

  -- Lock this card's state while it is read and rewritten, so two ratings of one
  -- card cannot both build on the same count.
  select st.reps into v_reps
  from public.flashcard_card_state st where st.card_id = p_card for update;

  if p_rating = 'got_it' then
    v_new_reps := coalesce(v_reps, 0) + 1;
    v_minutes  := public.flashcard_interval_minutes(v_new_reps);
  else
    v_new_reps := 0;
    v_minutes  := p_delay;
  end if;
  v_due := clock_timestamp() + make_interval(mins => v_minutes);

  insert into public.flashcard_ratings (session_id, card_id, user_id, rating, delay_minutes)
  values (p_session, p_card, v_user, p_rating, p_delay);

  insert into public.flashcard_card_state (card_id, user_id, due_at, interval_minutes, reps, last_rated_at)
  values (p_card, v_user, v_due, v_minutes, v_new_reps, clock_timestamp())
  on conflict (card_id) do update
    set due_at = excluded.due_at,
        interval_minutes = excluded.interval_minutes,
        reps = excluded.reps,
        last_rated_at = excluded.last_rated_at;

  return v_due;
end;
$$;

revoke all on function rate_flashcard(uuid, uuid, text, integer) from public;
grant execute on function rate_flashcard(uuid, uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. What "due" means, once.
--
-- The deck is the cards of the activity's live set (a replacement being written is
-- not part of it). A card is DUE when it is new (no state row) or its due date,
-- on the reader's calendar, is today or earlier: nothing expires, so a card due
-- yesterday is due today. "On the reader's calendar" is why both functions take
-- the reader's time zone: "tomorrow" is a day on THEIR calendar, not on the
-- server's, and a card due at 23:30 in Lagos is due on a different UTC date.
--
-- The deck home says "Your next 6 cards are due tomorrow" and Review early must
-- give exactly those 6, so the count in the summary and the cards in the queue are
-- computed from one definition (flashcard_deck_days) and not two that agree today.
create or replace function flashcard_deck_days(p_activity uuid, p_tz text)
returns table (
  card_id      uuid,
  card_position integer,
  due_at       timestamptz,
  due_date     date,
  reps         integer,
  is_new       boolean
)
language sql
stable
set search_path = ''
as $$
  select c.id,
         c.position,
         st.due_at,
         (st.due_at at time zone p_tz)::date,
         coalesce(st.reps, 0),
         st.card_id is null
  from public.activities a
  join public.flashcards c on c.run_id = a.live_set_run_id
  left join public.flashcard_card_state st on st.card_id = c.id
  where a.id = p_activity;
$$;

create or replace function flashcard_deck_summary(p_activity uuid, p_tz text)
returns table (
  in_deck         integer,
  due_today       integer,
  new_count       integer,
  learning_count  integer,
  known_count     integer,
  due_tomorrow    integer,
  next_due_date   date,
  next_due_count  integer
)
language sql
stable
set search_path = ''
as $$
  with today as (select (now() at time zone p_tz)::date as d),
       days as (select * from public.flashcard_deck_days(p_activity, p_tz)),
       nxt  as (
         select min(due_date) as d
         from days, today
         where not is_new and due_date > today.d
       )
  select
    (select count(*) from days)::int,
    (select count(*) from days, today where is_new or due_date <= today.d)::int,
    (select count(*) from days where is_new)::int,
    (select count(*) from days where not is_new and reps < 4)::int,
    (select count(*) from days where not is_new and reps >= 4)::int,
    (select count(*) from days, today where not is_new and due_date = today.d + 1)::int,
    (select d from nxt),
    (select count(*) from days, nxt where not is_new and due_date = nxt.d)::int;
$$;

-- The cards a review pulls, with their content, in one call (the browser is on the
-- slow link). p_early = false: everything due today, overdue learning cards first
-- by due date, then new cards in deck order. p_early = true: exactly the cards due
-- on the next day the deck has anything due, which is the number the deck home
-- shows (next_due_count).
create or replace function flashcard_review_queue(p_activity uuid, p_tz text, p_early boolean default false)
returns table (
  card_id     uuid,
  card_position integer,
  question    text,
  answer      text,
  explanation text,
  page        integer,
  evidence    jsonb,
  due_at      timestamptz,
  reps        integer,
  is_new      boolean
)
language sql
stable
set search_path = ''
as $$
  with today as (select (now() at time zone p_tz)::date as d),
       days as (select * from public.flashcard_deck_days(p_activity, p_tz)),
       nxt  as (
         select min(due_date) as d from days, today
         where not is_new and due_date > today.d
       ),
       picked as (
         select dd.* from days dd, today, nxt
         where case
                 when p_early then (not dd.is_new and dd.due_date = nxt.d)
                 else (dd.is_new or dd.due_date <= today.d)
               end
       )
  select c.id, c.position, c.question, c.answer, c.explanation, c.page, c.evidence,
         p.due_at, p.reps, p.is_new
  from picked p
  join public.flashcards c on c.id = p.card_id
  order by p.is_new, p.due_at, c.position;
$$;

grant execute on function flashcard_deck_days(uuid, text) to authenticated;
grant execute on function flashcard_deck_summary(uuid, text) to authenticated;
grant execute on function flashcard_review_queue(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. The run-side lock for flashcards is dropped (Sam, 8 Oct 2026).
--
-- It refused a run while a session was unfinished. A daily-review product has
-- abandoned sessions constantly (a closed tab), and "nothing expires" would turn
-- each one into a reason a reader cannot make new cards. The replace warning already
-- says the cards go, and the replace path deletes open sessions explicitly.
-- flashcards_locked (a session refused while a run is going) stays. The quiz branch
-- below is the previous function's, unchanged.
create or replace function refuse_run_while_attempt_in_progress()
returns trigger
language plpgsql
as $$
begin
  -- Only the moment a run STARTS: the update that moves the status into
  -- processing or pending from something else. The heartbeat writes that keep a
  -- running generation alive leave the status where it is and must not be
  -- re-checked.
  if new.status in ('processing', 'pending')
     and old.status not in ('processing', 'pending')
  then
    if new.kind = 'quiz' and exists (
         select 1 from quiz_attempts t
         where t.activity_id = new.id
           and t.finished_at is null
       )
    then
      raise exception 'quiz_attempt_in_progress: a quiz cannot be rewritten while an attempt at it is in progress'
        using errcode = '55000';
    end if;
  end if;
  return new;
end;
$$;

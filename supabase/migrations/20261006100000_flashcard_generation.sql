-- Flashcard generation: what a set is, how a new one replaces an old one, and
-- what is recorded when someone studies it.
--
-- This is the quiz's shape (20261003120000), applied to flashcards. Read that
-- file's header for why a run owns its content and why a replacement is written
-- beside the live set and swapped in on success.
--
-- The first flashcard tables (20260922090100) predate every decision made since:
-- `front`/`back`/`cite`, no run, no slot, no evidence, no explanation, and an
-- SM-2 review table. Nothing has ever written to them and nothing in the code
-- references them, so they are rebuilt rather than migrated. The guards below
-- make that claim fail loudly instead of silently destroying a row if it is
-- ever wrong.

do $$
begin
  if exists (select 1 from flashcards) then
    raise exception 'flashcards is not empty; this migration rebuilds it and has nothing to carry rows into';
  end if;
  if exists (select 1 from flashcard_reviews) then
    raise exception 'flashcard_reviews is not empty';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Sets, and the pointer to the one the reader can open.

create table flashcard_sets (
  -- The generation_runs id of the attempt that made this set. Not a foreign
  -- key, for the same reason as quizzes.run_id: generation_runs is telemetry
  -- that outlives its source and must not be tied to this row's lifetime.
  run_id          uuid primary key,
  activity_id     uuid not null references activities on delete cascade,
  title           text not null,
  requested_count integer not null check (requested_count > 0),
  -- How many cards were actually owed: the count asked for, clamped to what the
  -- text supports. Delivered-versus-owed is the honest coverage claim, and a
  -- failed run's restore of an older set needs it. (The quiz added this in a
  -- later migration; a set is born with it.)
  slot_count      integer not null check (slot_count > 0),
  -- {"kind": "document"} or
  -- {"kind": "section", "title": text, "from_page": int, "to_page": int}
  -- Scopes within this source only. There are no cross-source sets.
  scope           jsonb not null default '{"kind":"document"}'::jsonb,
  created_at      timestamptz not null default now()
);

create index flashcard_sets_activity_idx on flashcard_sets (activity_id, created_at desc);

alter table flashcard_sets enable row level security;

create policy "flashcard sets follow their activity"
  on flashcard_sets for all
  using (owns_activity(flashcard_sets.activity_id))
  with check (owns_activity(flashcard_sets.activity_id));

-- Each kind has its own pointer. live_run_id is a foreign key to quizzes, so a
-- flashcard run cannot be stored there, and weakening that key on a path a
-- person has verified to save a column was refused.
alter table activities
  add column live_set_run_id uuid references flashcard_sets (run_id) on delete set null;

comment on column activities.live_set_run_id is
  'Flashcards only. The run whose cards are readable. status describes the '
  'newest attempt; this says what exists. Quizzes use live_run_id.';

-- live_run_id reads as generic and is not.
comment on column activities.live_run_id is
  'Quiz only: it references quizzes (run_id). It is NOT a generic "live run" '
  'pointer. Each kind has its own: flashcards use live_set_run_id. status '
  'describes the newest attempt; the pointer says what is readable.';

-- ---------------------------------------------------------------------------
-- 2. Cards.

alter table flashcards
  drop column front,
  drop column back,
  drop column cite,
  add column run_id      uuid    not null references flashcard_sets (run_id) on delete cascade,
  -- Which equal slice of the document this card was drawn from, assigned in
  -- code, so coverage is a measured property of the set.
  add column slot        integer not null,
  add column question    text    not null,
  add column answer      text    not null,
  -- Grasp's own words, and NOT checked against the document: it is what the
  -- model says the cited sentences mean. It is stored apart from `evidence` so
  -- nothing can render it as a quotation.
  add column explanation text    not null,
  -- Derived from the chunk the card cites, never chosen by the model.
  add column page        integer not null,
  -- One to three verbatim sentences, [{text, match}], checked against the cited
  -- chunk exactly as a quiz question's are.
  add column evidence    jsonb   not null,
  add constraint flashcards_evidence_list_check
    check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) between 1 and 3),
  -- Positions are per run, so a replacement can be written beside the live set.
  add constraint flashcards_run_position_key unique (run_id, position),
  add constraint flashcards_run_slot_key unique (run_id, slot);

create index flashcards_run_idx on flashcards (run_id);

-- ---------------------------------------------------------------------------
-- 3. Study sessions, and the rating event log.
--
-- flashcard_reviews held SM-2 scheduling state (ease, interval, due date), one
-- row per card. It was designed deliberately on 22 Sep and is being dropped, not
-- forgotten: with no scheduler built, a state table is a table nobody writes,
-- and one row per card cannot say how a card was answered over time. The rating
-- log below is a superset. SM-2 state can be DERIVED from a log of ratings; a
-- log cannot be recovered from SM-2 state. Cross-session scheduling is a
-- deliberate later feature, and this data is collected for it on purpose.
drop table flashcard_reviews;

-- One pass through a set. Mirrors quiz_attempts: pruning a set takes its
-- sessions and, through them, their ratings — a rating of a card that no longer
-- exists is not history.
create table flashcard_sessions (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities on delete cascade,
  run_id      uuid not null references flashcard_sets (run_id) on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);

create index flashcard_sessions_activity_idx on flashcard_sessions (activity_id, started_at desc);
create index flashcard_sessions_run_idx on flashcard_sessions (run_id);

alter table flashcard_sessions enable row level security;

create policy "flashcard sessions are readable by their owner"
  on flashcard_sessions for select
  using (auth.uid() = user_id);

create policy "flashcard sessions are inserted by their owner"
  on flashcard_sessions for insert
  with check (auth.uid() = user_id and owns_activity(flashcard_sessions.activity_id));

create policy "flashcard sessions are updated by their owner"
  on flashcard_sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "flashcard sessions are deleted by their owner"
  on flashcard_sessions for delete
  using (auth.uid() = user_id);

-- One row per rating EVENT, not per card. A card marked Again comes back in the
-- same session and is rated again, so there is no uniqueness on (session, card):
-- the sequence is the data. rated_at defaults to clock_timestamp(), not now(),
-- so two ratings in one transaction still order.
create table flashcard_ratings (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references flashcard_sessions on delete cascade,
  card_id    uuid not null references flashcards on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  rating     text not null check (rating in ('again','hard','good','easy')),
  rated_at   timestamptz not null default clock_timestamp()
);

create index flashcard_ratings_session_idx on flashcard_ratings (session_id, rated_at);
create index flashcard_ratings_card_idx on flashcard_ratings (card_id, rated_at);

alter table flashcard_ratings enable row level security;

create policy "flashcard ratings are readable by their owner"
  on flashcard_ratings for select
  using (auth.uid() = user_id);

-- A rating is for a card of the set the session is studying: the check joins
-- both, so a client cannot rate a card from another set into a session.
create policy "flashcard ratings are inserted by their owner"
  on flashcard_ratings for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from flashcard_sessions s
      join flashcards c on c.run_id = s.run_id
      where s.id = flashcard_ratings.session_id
        and c.id = flashcard_ratings.card_id
        and s.user_id = auth.uid()
    )
  );

-- A rating is a record of what happened. It is not edited; it goes only with
-- its session (cascade) or on the owner discarding a session.
create policy "flashcard ratings are deleted by their owner"
  on flashcard_ratings for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 4. Rejected cards are kept, as rejected questions are.
--
-- Same reasoning and the same lifetime as quiz_rejections (see
-- 20261005120000): written by the Edge Function with the service role, owner
-- may read, nothing client-side can forge or edit the audit trail, and it goes
-- with its set, its generation run and its source. A failed run deletes its own
-- sets row, so a failed run's rejections go with it; the counts live on in
-- generation_runs.
create table flashcard_rejections (
  id             uuid primary key default gen_random_uuid(),
  run_id         uuid not null references generation_runs on delete cascade,
  set_run_id     uuid not null references flashcard_sets (run_id) on delete cascade,
  source_id      uuid not null references sources on delete cascade,
  user_id        uuid not null references auth.users on delete cascade,
  slot           integer not null,
  attempt        text not null check (attempt in ('first', 'retry')),
  reason         text not null,
  rejected_by    text not null check (rejected_by in ('model', 'check')),
  detail         text,
  offending      jsonb,
  question       text,
  answer         text,
  -- The sentences the model quoted, as it wrote them (not yet matched).
  evidence       jsonb,
  chunk_id       text,
  chunk_page     integer,
  chunk_text     text,
  created_at     timestamptz not null default now()
);

create index flashcard_rejections_run_idx on flashcard_rejections (run_id, slot);
create index flashcard_rejections_set_idx on flashcard_rejections (set_run_id);
create index flashcard_rejections_source_idx on flashcard_rejections (source_id);

alter table flashcard_rejections enable row level security;

create policy "flashcard rejections are readable by their owner"
  on flashcard_rejections for select
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 5. The lock, in both directions, for flashcards.
--
-- Same rule and same reasoning as the quiz (20261003180000 and
-- 20261003200000; read those for the write-skew argument and for why nothing
-- expires):
--   a session is refused while a run is going   (flashcards_locked)
--   a run is refused while a session is going   (flashcards_session_in_progress)
-- "In progress" is a session that has not finished. An abandoned session blocks
-- a new run until it is finished or discarded; the screen that says why must
-- offer both, and the owner may delete their own sessions.

-- refuse_attempt_while_generating() reads only new.activity_id, so one function
-- serves both tables. Its message used to say "a quiz" whatever it refused; it
-- now names what it actually refused, and the code differs per kind
-- (quiz_locked / flashcards_locked) so a caller can tell them apart. The quiz
-- branch is the same check with the same code and the same text as before.
create or replace function refuse_attempt_while_generating()
returns trigger
language plpgsql
as $$
begin
  -- Take the lock before looking, so a run start that is mid-update is waited
  -- for and its new status is the one that is read.
  perform 1 from activities a where a.id = new.activity_id for share;

  if exists (
    select 1 from activities a
    where a.id = new.activity_id
      and a.status in ('processing', 'pending')
  ) then
    if tg_table_name = 'flashcard_sessions' then
      raise exception 'flashcards_locked: flashcards cannot be studied while they are being written'
        using errcode = '55000';
    end if;
    raise exception 'quiz_locked: a quiz cannot be taken while it is being written'
      using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger flashcard_sessions_not_while_generating
  before insert on flashcard_sessions
  for each row execute function refuse_attempt_while_generating();

-- The run-side check now knows both kinds. The trigger on activities already
-- exists and calls this function by name, so replacing the body is enough.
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
    if new.kind = 'flashcards' and exists (
         select 1 from flashcard_sessions s
         where s.activity_id = new.id
           and s.finished_at is null
       )
    then
      raise exception 'flashcards_session_in_progress: flashcards cannot be rewritten while a session with them is in progress'
        using errcode = '55000';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Realtime. The panel watches the activity row, which is already published.
-- Nothing new is added to the publication on purpose: a set's cards are read
-- once the activity is ready, as a quiz's questions are.

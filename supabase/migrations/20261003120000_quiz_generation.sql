-- Quiz generation: what a quiz is, and how a new one replaces an old one.
--
-- The locked rule is that a source keeps only the latest quiz, and a new quiz
-- replaces the old one after the user has been warned. The first version of
-- that was "delete the old questions, then generate", which is also what the
-- summary does. For a quiz it has a cost the summary does not: the warning
-- covers replacement, and says nothing about losing the old quiz to OUR
-- failure. So the swap happens on success.
--
-- Every attempt at a quiz is a *run*, and everything that belongs to it —
-- its settings, its questions, the attempts made at it — hangs off one
-- `quizzes` row keyed by the run. The activity points at the run the reader
-- can currently open (`live_run_id`). A new run is written beside the live one
-- and becomes live only when it has finished; if it fails, that run's quizzes
-- row is deleted and the cascade takes everything under it, and the old quiz
-- was never touched. Pruning the previous run is the same one statement.
--
-- `activities.status` keeps meaning "what the newest attempt did". Whether
-- something is readable is `live_run_id`, which is why a failed replacement
-- can say so while the old quiz still exists.
--
-- Columns that cannot be backfilled are NOT NULL with no default on purpose:
-- nothing has ever written to these tables, so there is nothing to backfill,
-- and if a row does exist this fails loudly rather than inventing a value.

create table quizzes (
  -- The generation_runs id of the attempt that made this quiz. Not a foreign
  -- key: generation_runs is telemetry that outlives its source, and this must
  -- not be tied to its lifetime in either direction.
  run_id          uuid primary key,
  activity_id     uuid not null references activities on delete cascade,
  title           text not null,
  -- What was asked for, recorded so a quiz can say what produced it. "mixed"
  -- is a request, never a property of one question — see quiz_questions.
  question_type   text not null check (question_type in ('multiple_choice','true_false','mixed')),
  difficulty      text not null check (difficulty in ('easy','medium','hard','mixed')),
  requested_count integer not null check (requested_count > 0),
  -- {"kind": "document"} or
  -- {"kind": "section", "title": text, "from_page": int, "to_page": int}
  -- Scopes within this source only. There are no cross-source quizzes.
  scope           jsonb not null default '{"kind":"document"}'::jsonb,
  created_at      timestamptz not null default now()
);

create index quizzes_activity_idx on quizzes (activity_id, created_at desc);

alter table quizzes enable row level security;

create policy "quizzes follow their activity"
  on quizzes for all
  using (owns_activity(quizzes.activity_id))
  with check (owns_activity(quizzes.activity_id));

-- The run the reader can open. Null until a quiz has finished once. SET NULL
-- rather than CASCADE: pruning a run must never take the activity with it.
alter table activities
  add column live_run_id uuid references quizzes (run_id) on delete set null;

comment on column activities.live_run_id is
  'Quiz only. The run whose questions are readable. status describes the '
  'newest attempt; this says what exists. They differ while a replacement is '
  'generating and after one fails.';

-- Questions -----------------------------------------------------------------

alter table quiz_questions
  add column run_id     uuid    not null references quizzes (run_id) on delete cascade,
  -- Which equal slice of the document this question was drawn from. Slices are
  -- assigned in code, so coverage is a measured property: a quiz asked for ten
  -- that holds eight knows which two slices went unfilled.
  add column slot       integer not null,
  add column kind       text    not null check (kind in ('multiple_choice','true_false')),
  -- Per question, never 'mixed'. A "Mixed" quiz has questions that are each
  -- one of the three.
  add column difficulty text    not null check (difficulty in ('easy','medium','hard')),
  -- A sentence copied from the cited chunk, checked against it by the
  -- generator. This is what makes the page chip a claim that can be tested:
  -- a question the chunk does not support has no sentence to point at.
  add column evidence   text    not null;

-- Positions are per run, so a replacement can be written beside the live quiz.
alter table quiz_questions drop constraint quiz_questions_activity_id_position_key;
alter table quiz_questions
  add constraint quiz_questions_run_position_key unique (run_id, position);

-- The old constraint was never named, so it is dropped by Postgres's default
-- name — without `if exists`, so a wrong guess stops the migration instead of
-- passing. This then proves the old uniqueness is really gone: left in place
-- it would reject a second run's question 1, and the swap would fail on the
-- first replacement.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'quiz_questions'::regclass
      and contype = 'u'
      and conname <> 'quiz_questions_run_position_key'
  ) then
    raise exception 'quiz_questions still has a unique constraint other than (run_id, position)';
  end if;
end $$;

create index quiz_questions_run_idx on quiz_questions (run_id);

-- Attempts ------------------------------------------------------------------

-- An attempt is made at one run's questions. Pruning a run takes its attempts
-- and, through them, its answers: a score against questions that no longer
-- exist is not history, it is a number with nothing behind it.
alter table quiz_attempts
  add column run_id uuid not null references quizzes (run_id) on delete cascade;

create index quiz_attempts_run_idx on quiz_attempts (run_id);

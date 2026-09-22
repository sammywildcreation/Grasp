-- Activities: the things made from a source, and their contents.
--
-- The unique (source_id, kind) constraint IS the "only the latest activity of
-- each kind is kept" rule. Regenerating a quiz is an upsert, not a decision
-- application code has to remember to make, and it is impossible to end up
-- with two quizzes on one source.
--
-- Everything here cascades from sources, so deleting a source deletes its
-- activities and through them its questions, cards, attempts and review
-- history — in one statement, enforced by Postgres rather than by a job.

create table activities (
  id             uuid primary key default gen_random_uuid(),
  source_id      uuid not null references sources on delete cascade,
  user_id        uuid not null references auth.users on delete cascade,
  kind           text not null check (kind in ('summary','quiz','flashcards')),
  status         text not null default 'pending' check (status in
                   ('pending','processing','ready','failed')),
  model          text,
  prompt_version text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (source_id, kind)
);

create index activities_user_idx on activities (user_id, updated_at desc);

create trigger activities_set_updated_at
  before update on activities
  for each row execute function set_updated_at();

alter table activities enable row level security;

create policy "activities are readable by their owner"
  on activities for select
  using (auth.uid() = user_id);

create policy "activities are inserted by their owner"
  on activities for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from sources s
      where s.id = activities.source_id
        and s.user_id = auth.uid()
    )
  );

create policy "activities are updated by their owner"
  on activities for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "activities are deleted by their owner"
  on activities for delete
  using (auth.uid() = user_id);

-- Shorthand for "this activity belongs to the caller".
create or replace function owns_activity(target uuid)
returns boolean
language sql
security invoker
stable
as $$
  select exists (
    select 1 from activities a
    where a.id = target
      and a.user_id = auth.uid()
  );
$$;

create table summaries (
  activity_id uuid primary key references activities on delete cascade,
  overview    text not null,
  sections    jsonb not null    -- [{heading, body, cite}]
);

alter table summaries enable row level security;

create policy "summaries follow their activity"
  on summaries for all
  using (owns_activity(summaries.activity_id))
  with check (owns_activity(summaries.activity_id));

create table quiz_questions (
  id             uuid primary key default gen_random_uuid(),
  activity_id    uuid not null references activities on delete cascade,
  position       integer not null,
  stem           text not null,
  options        jsonb not null,   -- [{id, text}]
  correct_option text not null,
  explanation    text not null,
  cite           jsonb not null,   -- {page: 1} or {start_ms: 123000}
  unique (activity_id, position)
);

alter table quiz_questions enable row level security;

create policy "quiz questions follow their activity"
  on quiz_questions for all
  using (owns_activity(quiz_questions.activity_id))
  with check (owns_activity(quiz_questions.activity_id));

create table quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       integer
);

create index quiz_attempts_activity_idx on quiz_attempts (activity_id, started_at desc);

alter table quiz_attempts enable row level security;

create policy "quiz attempts are readable by their owner"
  on quiz_attempts for select
  using (auth.uid() = user_id);

create policy "quiz attempts are inserted by their owner"
  on quiz_attempts for insert
  with check (auth.uid() = user_id and owns_activity(quiz_attempts.activity_id));

create policy "quiz attempts are updated by their owner"
  on quiz_attempts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "quiz attempts are deleted by their owner"
  on quiz_attempts for delete
  using (auth.uid() = user_id);

create table quiz_answers (
  attempt_id  uuid not null references quiz_attempts on delete cascade,
  question_id uuid not null references quiz_questions on delete cascade,
  chosen      text not null,
  correct     boolean not null,
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

alter table quiz_answers enable row level security;

create policy "quiz answers follow their attempt"
  on quiz_answers for all
  using (
    exists (
      select 1 from quiz_attempts qa
      where qa.id = quiz_answers.attempt_id
        and qa.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from quiz_attempts qa
      where qa.id = quiz_answers.attempt_id
        and qa.user_id = auth.uid()
    )
  );

create table flashcards (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities on delete cascade,
  position    integer not null,
  front       text not null,
  back        text not null,
  cite        jsonb not null
);

alter table flashcards enable row level security;

create policy "flashcards follow their activity"
  on flashcards for all
  using (owns_activity(flashcards.activity_id))
  with check (owns_activity(flashcards.activity_id));

-- Spaced repetition state. SM-2 lite is plenty.
create table flashcard_reviews (
  card_id          uuid primary key references flashcards on delete cascade,
  user_id          uuid not null references auth.users on delete cascade,
  ease             numeric not null default 2.5,
  interval_days    integer not null default 0,
  due_on           date    not null default current_date,
  lapses           integer not null default 0,
  last_reviewed_at timestamptz
);

create index flashcard_reviews_due_idx on flashcard_reviews (user_id, due_on);

alter table flashcard_reviews enable row level security;

create policy "flashcard reviews are readable by their owner"
  on flashcard_reviews for select
  using (auth.uid() = user_id);

create policy "flashcard reviews are inserted by their owner"
  on flashcard_reviews for insert
  with check (auth.uid() = user_id);

create policy "flashcard reviews are updated by their owner"
  on flashcard_reviews for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "flashcard reviews are deleted by their owner"
  on flashcard_reviews for delete
  using (auth.uid() = user_id);

-- Generation runs.
--
-- "Reject any generated item whose chunk ID does not exist. Log the rejection
-- rate. If it climbs, the prompt is wrong and you want to know before your
-- users do."
--
-- One row per generation attempt, kept even when the activity it produced is
-- replaced. That is the point: activities hold only the latest of each kind,
-- so without a separate table the history needed to see a rate climbing is
-- destroyed by the next regenerate.

create table generation_runs (
  id             uuid primary key default gen_random_uuid(),
  activity_id    uuid references activities on delete set null,
  source_id      uuid references sources on delete set null,
  user_id        uuid not null references auth.users on delete cascade,
  kind           text not null check (kind in ('summary','quiz','flashcards')),
  model          text not null,
  prompt_version text not null,
  items_returned integer not null default 0,
  items_rejected integer not null default 0,
  duration_ms    integer,
  error_code     text,
  created_at     timestamptz not null default now()
);

-- activity_id and source_id are nullable and SET NULL rather than CASCADE on
-- purpose. Deleting a source must not erase the evidence that a prompt was
-- producing bad citations — that history is about the prompt, not the source.
create index generation_runs_user_idx on generation_runs (user_id, created_at desc);
create index generation_runs_kind_idx on generation_runs (kind, created_at desc);

alter table generation_runs enable row level security;

create policy "generation runs are readable by their owner"
  on generation_runs for select
  using (auth.uid() = user_id);

-- No insert, update or delete policy. Runs are written by the Edge Function
-- with the service role, which bypasses RLS; nothing client-side should be
-- able to forge or rewrite a rejection rate.

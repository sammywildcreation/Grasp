-- Sources: the things a user brings in, and the text pulled out of them.
--
-- Every table in this file gets RLS in this same file. A source is owned by one
-- user and filters on user_id; its children have no user_id of their own and
-- filter through the parent. That is deliberate — a child cannot drift out of
-- sync with its parent's owner if it never stores the owner twice.

-- updated_at, kept honest by the database rather than by whoever writes the
-- next UPDATE.
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- A thing the user brought in.
create table sources (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  kind           text not null check (kind in
                   ('document','audio','video','recording','link')),
  title          text not null,
  original_name  text,
  storage_path   text,           -- null for links
  source_url     text,           -- links only
  mime_type      text,
  size_bytes     bigint,
  duration_ms    integer,        -- audio, video, recording
  page_count     integer,        -- documents
  subject_hint   text,           -- the "what is this about?" field
  status         text not null default 'pending' check (status in
                   ('pending','processing','ready','failed')),
  error_code     text,
  error_message  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Library reads newest first, always scoped to one user.
create index sources_user_created_idx on sources (user_id, created_at desc);

create trigger sources_set_updated_at
  before update on sources
  for each row execute function set_updated_at();

alter table sources enable row level security;

create policy "sources are readable by their owner"
  on sources for select
  using (auth.uid() = user_id);

create policy "sources are inserted by their owner"
  on sources for insert
  with check (auth.uid() = user_id);

create policy "sources are updated by their owner"
  on sources for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "sources are deleted by their owner"
  on sources for delete
  using (auth.uid() = user_id);

-- Extracted text for documents, keyed to pages.
create table source_pages (
  source_id  uuid not null references sources on delete cascade,
  page       integer not null,
  text       text not null,
  primary key (source_id, page)
);

alter table source_pages enable row level security;

create policy "source pages follow their source"
  on source_pages for all
  using (
    exists (
      select 1 from sources s
      where s.id = source_pages.source_id
        and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from sources s
      where s.id = source_pages.source_id
        and s.user_id = auth.uid()
    )
  );

-- Transcripts for anything with audio.
--
-- segments is [{id, text, start_ms, end_ms, words:[{t, start_ms, conf}]}].
-- Segments rather than a flat word list because the transcript is editable and
-- editing breaks word-level alignment: an edited segment keeps its timing,
-- rewrites its text and drops its words, since confidence marks describe the
-- machine's output and mean nothing once a human has fixed the line.
create table transcripts (
  source_id       uuid primary key references sources on delete cascade,
  provider        text not null,
  provider_job_id text,
  language        text,
  full_text       text not null,
  segments        jsonb not null,
  chapters        jsonb,            -- [{title, start_ms, end_ms}]
  edited          boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger transcripts_set_updated_at
  before update on transcripts
  for each row execute function set_updated_at();

alter table transcripts enable row level security;

create policy "transcripts follow their source"
  on transcripts for all
  using (
    exists (
      select 1 from sources s
      where s.id = transcripts.source_id
        and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from sources s
      where s.id = transcripts.source_id
        and s.user_id = auth.uid()
    )
  );

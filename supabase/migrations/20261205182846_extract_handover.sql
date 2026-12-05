-- Extraction across invocations (5 Dec 2026).
--
-- An Edge Function worker gets 2 seconds of CPU, so a long PDF cannot be read in one. `extract-document` now reads it in time-budgeted batches that hand over to
-- the next invocation, and finishes in one last step that needs the whole document (layout statistics). This is the state it carries between them.
--
--   sources.extract_run_id   the run that owns this extraction. Every write a batch makes is conditional on it, so a worker that was claimed over writes nothing.
--   sources.extract_cursor   the next page to read. Written only after that batch's pages are staged, so a worker that dies mid-batch loses at most that batch,
--                            and a retry resumes here instead of starting again. Null once extraction has finished.
--   source_page_items        each page's text items (position, height, weight) between the batch that read the page and the finish. Deleted at the finish or on a failure.
--                            Service role only: RLS is on and there is no policy, so no signed-in role can read or write it.
alter table public.sources add column extract_run_id uuid;
alter table public.sources add column extract_cursor integer;

comment on column public.sources.extract_run_id is 'The extract-document run that owns this extraction; every batch write is conditional on it. Null when no extraction is in flight.';
comment on column public.sources.extract_cursor is 'The next page extract-document will read. Null once extraction finished or when none is in flight; a retry of a dead run resumes here.';

create table public.source_page_items (
  source_id  uuid not null references public.sources on delete cascade,
  page       integer not null,
  items      jsonb not null,
  view       jsonb not null,
  weightless boolean not null default false,
  primary key (source_id, page)
);

alter table public.source_page_items enable row level security;
-- No policy on purpose: the Edge Function writes with the service role, which bypasses row-level security, and nobody else has any business here.
comment on table public.source_page_items is 'Staging for extract-document between batches: one row per page read, deleted when extraction finishes or fails. Service role only.';

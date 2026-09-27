-- Dropping the overview fails safely but silently.
--
-- A cut-off overview is half a sentence, so it is replaced with nothing rather
-- than shown. That is the right call for the reader and the wrong one for
-- whoever has to work out later why a summary has no overview — it leaves no
-- trace at all, which is the exact shape of bug this whole round removed.
--
-- A column rather than an error_code, because the run did not fail: reading
-- error_code on an otherwise-complete run and having to decide whether it
-- meant failure is the guessing this exists to prevent.
alter table generation_runs
  add column if not exists overview_truncated boolean not null default false;

comment on column generation_runs.overview_truncated is
  'The overview call hit max_tokens and its half-written reply was dropped. '
  'The summary itself is unaffected; the overview is simply absent.';

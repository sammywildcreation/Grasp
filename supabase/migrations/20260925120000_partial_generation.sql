-- A generation that cannot complete must never be presented as complete.
--
-- Until now an activity had four states and "ready" meant only that at least
-- one section survived somewhere in the document. An eleven-page source whose
-- summary covered two pages was indistinguishable from one covered end to end.
--
-- "partial" is a real outcome, not a failure: the summary that exists is worth
-- reading. Calling it failed would discard it and would be untrue in the other
-- direction.
alter table activities drop constraint if exists activities_status_check;

alter table activities add constraint activities_status_check
  check (status in ('pending','processing','ready','partial','failed'));

-- Why a batch produced nothing is the question the code alone cannot answer:
-- a batch that returned sections citing chunks it was never shown and a batch
-- that returned an empty array both left the same trace, which was none.
alter table generation_runs add column if not exists batches_run integer not null default 0;
alter table generation_runs add column if not exists batches_empty integer not null default 0;

comment on column generation_runs.batches_empty is
  'Batches that produced no accepted section. Non-zero with items_returned > 0 '
  'means the model cited chunks it was not shown; non-zero with '
  'items_returned = 0 means it returned nothing at all.';

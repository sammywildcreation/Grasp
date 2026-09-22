-- Realtime.
--
-- The UI reads processing status from the database rather than polling, so
-- these tables have to be in the publication Realtime listens to.
--
-- Realtime applies RLS to postgres_changes for an authenticated subscriber, so
-- adding a table here does not widen who can see what: a user still only
-- receives changes to rows their policies already let them select.

alter publication supabase_realtime add table sources;
alter publication supabase_realtime add table activities;
alter publication supabase_realtime add table summaries;

-- Replica identity full does NOT affect the `new` record — that always carries
-- every column, so a status flip reaches the UI with its error_code either way.
-- What it buys is the `old` record on UPDATE and DELETE, and DELETE events can
-- only be filtered when it is set. Phase 4 needs that: deleting a source has to
-- remove it from the UI live, and the cascade means the deletes arrive for rows
-- the client is watching.
--
-- summaries is deliberately left at the default. The chapter-by-chapter reveal
-- reads the new record, and nothing needs the previous value of a summary.
alter table sources replica identity full;
alter table activities replica identity full;

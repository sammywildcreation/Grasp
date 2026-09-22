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

-- Without this the payload for an UPDATE carries only the primary key for
-- unchanged columns, so a status flip would arrive without the error_code that
-- explains it.
alter table sources replica identity full;
alter table activities replica identity full;

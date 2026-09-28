-- Does deleting a source really delete everything made from it?
--
-- Paste this whole file into the Supabase SQL Editor and run it. It creates
-- its own test source, hangs one of every child off it, deletes the source,
-- and checks what survived. **It rolls back at the end**, so it leaves no
-- rows behind — including on the way out of a failure, because an aborted
-- script rolls back too.
--
-- It needs at least one row in auth.users to borrow an owner from. It does not
-- touch, read or count any real source.
--
-- Two independent proofs, because they can disagree:
--
--   Part 1  the declared rules. Every foreign key pointing at sources or
--           activities, and what each one does on delete. This is the one that
--           catches a table added later with the wrong rule — the empirical
--           test below only knows about the children it was told to make.
--
--   Part 2  the behaviour. Rows really created, really deleted, really counted.
--
-- Expect every row of both result sets to read PASS.

-- ---------------------------------------------------------------------------
-- Part 1 — what the schema says
-- ---------------------------------------------------------------------------
select
  c.conrelid::regclass::text        as child_table,
  a.attname                         as child_column,
  c.confrelid::regclass::text       as parent_table,
  case c.confdeltype
    when 'c' then 'cascade'
    when 'n' then 'set null'
    when 'a' then 'no action'
    when 'r' then 'restrict'
    when 'd' then 'set default'
  end                               as on_delete,
  case
    -- generation_runs is the one deliberate exception: it is telemetry about
    -- our own process, not the reader's work, so it survives with null ids.
    when c.conrelid::regclass::text = 'generation_runs'
      then case when c.confdeltype = 'n' then 'PASS (deliberate exception)'
                else 'FAIL — expected set null' end
    when c.confdeltype = 'c' then 'PASS'
    else 'FAIL — a child of a deleted source must not survive'
  end                               as verdict
from pg_constraint c
join unnest(c.conkey) with ordinality k(attnum, ord) on true
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
where c.contype = 'f'
  and c.confrelid in ('sources'::regclass, 'activities'::regclass)
order by parent_table, child_table;

-- ---------------------------------------------------------------------------
-- Part 2 — what actually happens
-- ---------------------------------------------------------------------------
begin;

do $$
declare
  owner   uuid;
  src     uuid;
  act     uuid;
  run     uuid;
begin
  select id into owner from auth.users limit 1;
  if owner is null then
    raise exception 'No rows in auth.users — sign up once, then run this again.';
  end if;

  insert into sources (user_id, kind, title, storage_path, status, page_count)
  values (owner, 'document', 'CASCADE PROOF — rolled back, ignore', 'proof/none.pdf', 'ready', 2)
  returning id into src;

  insert into source_pages (source_id, page, text)
  values (src, 1, 'page one'), (src, 2, 'page two');

  insert into transcripts (source_id, provider, full_text, segments)
  values (src, 'proof', 'transcript body', '[]'::jsonb);

  insert into activities (source_id, user_id, kind, status)
  values (src, owner, 'summary', 'ready')
  returning id into act;

  insert into summaries (activity_id, overview, sections)
  values (act, 'overview', '[]'::jsonb);

  insert into generation_runs (activity_id, source_id, user_id, kind, model, prompt_version)
  values (act, src, owner, 'summary', 'proof', 'v0')
  returning id into run;

  -- Prove the fixture is real before proving the delete. A cascade test that
  -- silently inserted nothing would pass for the wrong reason.
  if (select count(*) from source_pages where source_id = src) <> 2 then
    raise exception 'fixture did not insert';
  end if;

  delete from sources where id = src;

  create temp table proof_result on commit drop as
  select 'source_pages'  as child, count(*) as survivors, 0 as expected from source_pages where source_id = src
  union all
  select 'transcripts',   count(*), 0 from transcripts where source_id = src
  union all
  select 'activities',    count(*), 0 from activities where source_id = src
  union all
  select 'summaries',     count(*), 0 from summaries where activity_id = act
  union all
  select 'sources',       count(*), 0 from sources where id = src
  union all
  -- The exception, asserted rather than assumed: the row stays, both ids null.
  select 'generation_runs (row kept)', count(*), 1 from generation_runs where id = run
  union all
  select 'generation_runs (source_id nulled)', count(*), 1
    from generation_runs where id = run and source_id is null
  union all
  select 'generation_runs (activity_id nulled)', count(*), 1
    from generation_runs where id = run and activity_id is null;
end $$;

select
  child,
  expected,
  survivors,
  case when survivors = expected then 'PASS' else 'FAIL' end as verdict
from proof_result
order by child;

-- Nothing above is kept. The test source, its children and its run all go.
rollback;

-- ---------------------------------------------------------------------------
-- What this does NOT prove
-- ---------------------------------------------------------------------------
-- 1. Storage. The PDF in the `sources` bucket is an object, not a row, and no
--    foreign key reaches it. `deleteSource` removes it explicitly, after the
--    row — see app/(app)/actions.ts for why that order.
-- 2. RLS. This runs as the SQL Editor's role, which is not subject to it. The
--    delete policy is checked by supabase/verify.sql, and the action counts
--    affected rows because a delete RLS refuses succeeds with zero of them.

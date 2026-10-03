-- Schema verification. Paste into the Supabase SQL editor and run.
--
-- Answers four questions the anon key cannot: is RLS really on every table,
-- is the latest-of-each-kind constraint live, is the profiles trigger
-- installed, and did the storage bucket and its policies land.

-- 1. Every table in public, whether RLS is on, and how many policies it has.
--    Expect 12 rows, rls_enabled = true on all of them, policies >= 1.
select
  c.relname                as table_name,
  c.relrowsecurity         as rls_enabled,
  c.relforcerowsecurity    as rls_forced,
  (select count(*)
     from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = c.relname) as policies
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;

-- 2. The latest-of-each-kind rule.
--    Expect one row: unique (source_id, kind).
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.activities'::regclass
  and contype = 'u';

-- 3. The profiles trigger, and that its function is security definer with a
--    pinned search_path.
--    Expect on_auth_user_created / handle_new_user / t / {search_path=}.
select
  t.tgname        as trigger_name,
  p.proname       as function_name,
  p.prosecdef     as security_definer,
  p.proconfig     as function_settings
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
where t.tgrelid = 'auth.users'::regclass
  and not t.tgisinternal;

-- 4. Storage: the bucket must exist and must not be public.
select id, name, public from storage.buckets where id = 'sources';

select policyname, cmd
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

-- 5. Cascade tree from sources.
--    "Delete the PDF, the quiz built from it stops existing" is several hops
--    deep, so the direct children are not enough to prove it. This walks the
--    whole tree.
--
--    Every row must read CASCADE except generation_runs, a deliberate SET NULL
--    leaf: telemetry about our process, which outlives its source. It appears
--    twice, once reached directly and once through activities.
--
--    The walk follows only CASCADE edges, because a SET NULL edge does not
--    carry a delete any further, and it carries the tables already visited.
--    activities.live_run_id points back from an activity to the quiz run it
--    shows, so activities and quizzes reference each other; that edge is SET
--    NULL by design (pruning a run must not take the activity) and is
--    excluded by both rules. Without them the cycle makes the recursion run
--    forever. diagnostics/prove-delete-cascade.sql exercises that edge for
--    real.
--
with recursive fk as (
  select
    con.conrelid::regclass::text  as child,
    con.confrelid::regclass::text as parent,
    con.confdeltype               as del
  from pg_constraint con
  where con.contype = 'f'
),
tree as (
  select child, parent, del, 1 as depth,
         parent || ' -> ' || child as path,
         array[parent, child] as seen
  from fk
  where parent = 'sources'
  union all
  select f.child, f.parent, f.del, t.depth + 1,
         t.path || ' -> ' || f.child,
         t.seen || f.child
  from fk f
  join tree t on f.parent = t.child
  where not (f.child = any (t.seen))
    -- Only a CASCADE edge carries a delete further down. A SET NULL edge is
    -- listed, as a leaf, and nothing past it is reachable by deleting a source.
    and t.del = 'c'
)
select
  depth,
  path,
  case del
    when 'c' then 'CASCADE'
    when 'a' then 'NO ACTION'
    when 'r' then 'RESTRICT'
    when 'n' then 'SET NULL'
    when 'd' then 'SET DEFAULT'
  end as on_delete
from tree
order by depth, path;

-- 6. Realtime.
--    Publication membership and replica identity are not visible over the REST
--    API, so this is the only way to confirm the Realtime migration landed.
--
--    Expect three rows: sources, activities, summaries.
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by tablename;

--    Expect 'f' (full) for sources and activities. Without it an UPDATE
--    arrives carrying only the primary key for unchanged columns, so a status
--    flip would reach the UI without the error_code that explains it.
select
  c.relname as table_name,
  c.relreplident as replica_identity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('sources', 'activities', 'summaries')
order by c.relname;

-- 7. Migration history, newest first. Use this when `db push` says the remote
--    is up to date and you want to know what it thinks it already applied.
select version, name
from supabase_migrations.schema_migrations
order by version desc;

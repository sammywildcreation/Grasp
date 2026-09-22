-- Schema verification. Paste into the Supabase SQL editor and run.
--
-- Answers four questions the anon key cannot: is RLS really on every table,
-- is the latest-of-each-kind constraint live, is the profiles trigger
-- installed, and did the storage bucket and its policies land.

-- 1. Every table in public, whether RLS is on, and how many policies it has.
--    Expect 11 rows, rls_enabled = true on all of them, policies >= 1.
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

-- 5. Cascade check: deleting a source must take its children with it.
--    Expect four rows referencing sources, all with delete_rule = CASCADE.
select
  tc.table_name    as child_table,
  rc.delete_rule
from information_schema.referential_constraints rc
join information_schema.table_constraints tc
  on tc.constraint_name = rc.constraint_name
 and tc.constraint_schema = rc.constraint_schema
where rc.unique_constraint_name in (
  select constraint_name
  from information_schema.table_constraints
  where table_name = 'sources' and constraint_type = 'PRIMARY KEY'
)
order by tc.table_name;

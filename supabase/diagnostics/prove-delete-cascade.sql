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
  qact    uuid;
  qrun1   uuid := gen_random_uuid();
  qrun2   uuid := gen_random_uuid();
  qq1     uuid;
  qq2     uuid;
  qrun3   uuid := gen_random_uuid();
  qatt    uuid;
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

  -- A kept rejection: text derived from the reader's document, so it must go
  -- with the source, while the run row that counts it survives.
  -- The quiz tree, two runs deep. Run 1 is the live quiz with a question, an
  -- attempt and an answer. Run 2 is a replacement written beside it, and its
  -- question is also position 1: that is the point, because the old
  -- (activity_id, position) uniqueness would have rejected it.
  insert into activities (source_id, user_id, kind, status)
  values (src, owner, 'quiz', 'ready')
  returning id into qact;

  insert into quizzes (run_id, activity_id, title, question_type, difficulty, requested_count, slot_count)
  values (qrun1, qact, 'proof', 'mixed', 'mixed', 5, 5),
         (qrun2, qact, 'proof', 'mixed', 'mixed', 5, 5);

  -- Kept rejections: text derived from the reader's document. One belongs to the
  -- old quiz (pruned by the swap below, and must go with it) and one to the new
  -- (must survive the swap and go with the source). The run row that counts them
  -- survives a source delete.
  insert into quiz_rejections (run_id, quiz_run_id, source_id, user_id, slot, attempt, reason, rejected_by, stem)
  values (run, qrun1, src, owner, 1, 'first', 'numbers_not_in_text', 'check', 'proof stem old'),
         (run, qrun2, src, owner, 1, 'first', 'numbers_not_in_text', 'check', 'proof stem new');

  -- activities -> quizzes -> activities is a cycle. Deleting a source walks it.
  update activities set live_run_id = qrun1 where id = qact;

  insert into quiz_questions
    (activity_id, run_id, position, slot, kind, difficulty, stem, options,
     correct_option, explanation, evidence, cite)
  values
    (qact, qrun1, 1, 1, 'true_false', 'easy', 's', '[]'::jsonb, 'a', 'e', '[{"text":"ev","match":"exact"}]'::jsonb, '{"page":1}'::jsonb)
  returning id into qq1;

  insert into quiz_questions
    (activity_id, run_id, position, slot, kind, difficulty, stem, options,
     correct_option, explanation, evidence, cite)
  values
    (qact, qrun2, 1, 1, 'true_false', 'easy', 's', '[]'::jsonb, 'a', 'e', '[{"text":"ev","match":"exact"}]'::jsonb, '{"page":1}'::jsonb)
  returning id into qq2;

  insert into quiz_attempts (activity_id, user_id, run_id)
  values (qact, owner, qrun1)
  returning id into qatt;

  insert into quiz_answers (attempt_id, question_id, chosen, correct)
  values (qatt, qq1, 'a', true);

  -- The swap: run 2 becomes live and run 1 is pruned with one statement.
  update activities set live_run_id = qrun2 where id = qact;
  delete from quizzes where run_id = qrun1;

  create temp table proof_swap on commit drop as
  select 'old run: quizzes row gone' as check_name, count(*) as actual, 0 as expected
    from quizzes where run_id = qrun1
  union all
  select 'old run: questions gone', count(*), 0 from quiz_questions where run_id = qrun1
  union all
  select 'old run: attempts gone', count(*), 0 from quiz_attempts where run_id = qrun1
  union all
  select 'old run: rejections gone', count(*), 0 from quiz_rejections where quiz_run_id = qrun1
  union all
  select 'new run: rejection kept', count(*), 1 from quiz_rejections where quiz_run_id = qrun2
  union all
  select 'old run: answers gone', count(*), 0 from quiz_answers where attempt_id = qatt
  union all
  select 'new run: question kept', count(*), 1 from quiz_questions where run_id = qrun2
  union all
  select 'activity kept and live on the new run', count(*), 1
    from activities where id = qact and live_run_id = qrun2;

  -- Deleting the run an activity is currently showing must null the pointer
  -- and leave the activity alone. A source delete cannot tell the rules apart
  -- (the activity is going too), so this is the case that can: CASCADE here
  -- would take the activity, NO ACTION would refuse the delete.
  insert into quizzes (run_id, activity_id, title, question_type, difficulty, requested_count, slot_count)
  values (qrun3, qact, 'proof', 'mixed', 'mixed', 5, 5);
  update activities set live_run_id = qrun3 where id = qact;
  delete from quizzes where run_id = qrun3;

  insert into proof_swap
  select 'live run pruned: activity survives', count(*), 1
    from activities where id = qact
  union all
  select 'live run pruned: pointer nulled', count(*), 1
    from activities where id = qact and live_run_id is null;

  -- Point the activity at a live run again, so the source delete below walks
  -- activities -> quizzes -> (live_run_id) -> activities with the pointer set.
  update activities set live_run_id = qrun2 where id = qact;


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
  select 'quizzes',       count(*), 0 from quizzes where activity_id = qact
  union all
  select 'quiz_questions', count(*), 0 from quiz_questions where activity_id = qact
  union all
  select 'quiz_attempts', count(*), 0 from quiz_attempts where activity_id = qact
  union all
  select 'sources',       count(*), 0 from sources where id = src
  union all
  -- The exception, asserted rather than assumed: the row stays, both ids null.
  select 'quiz_rejections (text goes with the source)', count(*), 0 from quiz_rejections where source_id = src
  union all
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

select
  check_name as child,
  expected,
  actual as survivors,
  case when actual = expected then 'PASS' else 'FAIL' end as verdict
from proof_swap
order by check_name;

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

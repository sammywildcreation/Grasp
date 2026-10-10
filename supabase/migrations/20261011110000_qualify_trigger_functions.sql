-- The two lock triggers named their tables unqualified (`activities`, `quiz_attempts`,
-- `flashcard_sessions`). They are plpgsql and run under the CALLER's search_path, so they have
-- worked, and would fail with 42P01 the moment one fired inside a function whose search_path is
-- empty (the shape that broke owns_activity(), fixed in 20261011100000). Nothing with an empty
-- path writes those tables today; that is the reason to qualify them now and not on the day it
-- does. One word per reference: public. No behaviour change, no data touched, no search_path
-- set. The bodies below are the ones in force (refuse_attempt_while_generating from
-- 20261006100000, refuse_run_while_attempt_in_progress from 20261008100000), otherwise unchanged.
create or replace function refuse_attempt_while_generating()
returns trigger
language plpgsql
as $$
begin
  -- Take the lock before looking, so a run start that is mid-update is waited
  -- for and its new status is the one that is read.
  perform 1 from public.activities a where a.id = new.activity_id for share;

  if exists (
    select 1 from public.activities a
    where a.id = new.activity_id
      and a.status in ('processing', 'pending')
  ) then
    if tg_table_name = 'flashcard_sessions' then
      raise exception 'flashcards_locked: flashcards cannot be studied while they are being written'
        using errcode = '55000';
    end if;
    raise exception 'quiz_locked: a quiz cannot be taken while it is being written'
      using errcode = '55000';
  end if;
  return new;
end;
$$;

create or replace function refuse_run_while_attempt_in_progress()
returns trigger
language plpgsql
as $$
begin
  -- Only the moment a run STARTS: the update that moves the status into
  -- processing or pending from something else. The heartbeat writes that keep a
  -- running generation alive leave the status where it is and must not be
  -- re-checked.
  if new.status in ('processing', 'pending')
     and old.status not in ('processing', 'pending')
  then
    if new.kind = 'quiz' and exists (
         select 1 from public.quiz_attempts t
         where t.activity_id = new.id
           and t.finished_at is null
       )
    then
      raise exception 'quiz_attempt_in_progress: a quiz cannot be rewritten while an attempt at it is in progress'
        using errcode = '55000';
    end if;
  end if;
  return new;
end;
$$;

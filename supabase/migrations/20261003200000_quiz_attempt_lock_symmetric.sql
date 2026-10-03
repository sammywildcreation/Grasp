-- The lock, in both directions.
--
-- 20261003180000 refused an attempt while a run is going. That left the other
-- direction open: a run could start while someone was three questions into an
-- attempt, and a replacement deletes the attempt with the run it belongs to, so
-- they would lose it mid-answer with no warning. A resume does not delete it but
-- renumbers the run under them at finish. Refusing the run, and saying why, is
-- the honest version, and it is the same rule seen from the other side:
--
--   an attempt is refused while a run is going   (quiz_locked)
--   a run is refused while an attempt is going   (quiz_attempt_in_progress)
--
-- "In progress" is an attempt that has not finished: finished_at is null.
--
-- NOTHING EXPIRES. An attempt that was abandoned stays in progress, and blocks a
-- new run, until it is finished or discarded. That is a requirement on the
-- screen that tells the reader why: it must let them discard it (the owner may
-- delete their own attempts) as well as continue it. A timeout here would be a
-- fourth copy of the stall window, and quietly deleting somebody's half-finished
-- attempt is precisely the thing this exists to stop.
--
-- WHY A ROW LOCK. Two checks that each look at the other table are a write-skew:
-- an attempt and a run start can both pass their check and both commit, leaving
-- an attempt running against a quiz that is being rewritten. The attempt trigger
-- therefore takes FOR SHARE on the activity row. A run start updates that row
-- (the claim), which needs it exclusively, so they serialise: whichever is
-- second waits for the first to commit and then sees it. Under READ COMMITTED
-- the waiting statement re-reads, so the second one's check is made against the
-- first one's committed result. This is Postgres's documented behaviour and it
-- is NOT proved by the PGlite check, which has a single connection.

create or replace function refuse_attempt_while_generating()
returns trigger
language plpgsql
as $$
begin
  -- Take the lock before looking, so a run start that is mid-update is waited
  -- for and its new status is the one that is read.
  perform 1 from activities a where a.id = new.activity_id for share;

  if exists (
    select 1 from activities a
    where a.id = new.activity_id
      and a.status in ('processing', 'pending')
  ) then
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
  -- Only a quiz, and only the moment a run STARTS: the update that moves the
  -- status into processing or pending from something else. The heartbeat writes
  -- that keep a running generation alive leave the status where it is and must
  -- not be re-checked.
  if new.kind = 'quiz'
     and new.status in ('processing', 'pending')
     and old.status not in ('processing', 'pending')
     and exists (
       select 1 from quiz_attempts t
       where t.activity_id = new.id
         and t.finished_at is null
     )
  then
    raise exception 'quiz_attempt_in_progress: a quiz cannot be rewritten while an attempt at it is in progress'
      using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger activities_not_while_attempt_in_progress
  before update of status on activities
  for each row
  when (new.status is distinct from old.status)
  execute function refuse_run_while_attempt_in_progress();

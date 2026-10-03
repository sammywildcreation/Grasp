-- A quiz cannot be taken while it is being written.
--
-- A resumed run writes its missing questions at high "in-flight" positions and
-- renumbers the whole run only when it finishes (see quiz.ts, planPositions).
-- Until then those questions sit last, out of the document's order, and a
-- reader taking the quiz would meet them there. The first answer to that was to
-- teach the UI to cope. The ruling is to prevent it: a quiz that is being
-- written is not takeable at all, locked the way "New summary" is.
--
-- It is enforced HERE and not only in the UI, because a UI lock can be
-- bypassed by a page that was opened before the run began, and a lock that a
-- stale tab can step around is a lock only on the day nobody has a stale tab.
--
-- It covers a replacement being written too, which was not asked for but is the
-- same rule: while a new quiz is generating beside the live one, starting an
-- attempt at the old one would create an attempt that the swap deletes.
--
-- No time window, deliberately. The rule is "status is processing", not "was
-- touched recently". A run that died leaves the quiz locked until Try again
-- finishes it, which is the recovery the UI already offers a stalled run; a
-- window here would be a fourth copy of the number that CLAUDE.md says is
-- written once, and lifting the lock after four minutes of silence would expose
-- exactly the out-of-order questions it exists to hide.
--
-- NOT covered: an attempt that was already in progress when a run started. Its
-- answers are keyed by question id, so they are unaffected, but the order a
-- reader sees can change under them at finish. Recorded, not solved.
create or replace function refuse_attempt_while_generating()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from activities a
    where a.id = new.activity_id
      and a.status in ('processing', 'pending')
  ) then
    -- 55000: object_not_in_prerequisite_state. A caller can tell this refusal
    -- from a permissions error and say why.
    raise exception 'quiz_locked: a quiz cannot be taken while it is being written'
      using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger quiz_attempts_not_while_generating
  before insert on quiz_attempts
  for each row execute function refuse_attempt_while_generating();

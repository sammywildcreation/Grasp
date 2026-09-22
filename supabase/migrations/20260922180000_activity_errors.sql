-- Why a generation failed, on the row the UI is already watching.
--
-- sources already carries error_code and error_message; activities did not, so
-- a failed generation could only say "failed". That is not good enough when
-- the causes are genuinely different things to a person: an exhausted API
-- credit balance is not a bug, and telling someone "something went wrong"
-- sends them debugging working code.
--
-- generation_runs also records the code, but it is not in the Realtime
-- publication and is append-only history. This is the current state, and it
-- arrives in the same payload as the status change.

alter table activities add column error_code text;
alter table activities add column error_message text;

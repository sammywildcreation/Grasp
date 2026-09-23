-- Progress across invocations.
--
-- Generation runs in batches now, because one invocation cannot summarise a
-- forty-page document inside a 150s wall clock. Each invocation does as much
-- as it safely can, hands the rest to a fresh one, and the cursor says where
-- to resume.
--
-- The same columns give the UI honest progress. A thirty-second wait needs to
-- show what is actually happening, and "4 of 11" is a fact rather than a
-- spinner implying one.

alter table activities add column progress_done integer not null default 0;
alter table activities add column progress_total integer not null default 0;

-- Where the next invocation resumes. Null once generation finishes.
alter table activities add column resume_cursor integer;

-- The run this generation belongs to, so counts accumulate into one row
-- across batches rather than fragmenting into one row per batch.
alter table activities add column run_id uuid references generation_runs on delete set null;

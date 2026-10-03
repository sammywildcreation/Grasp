-- What a generation is doing right now, and proof it is still alive.
--
-- Two problems with one cause. The coverage sweep writes to `summaries` and
-- never to `activities`, so for as long as it runs the activity's updated_at
-- goes stale — and the UI calls a row stalled four minutes after its last
-- update. A run that was healthy and busy was shown a "Try again" button,
-- and the first server had no guard, so pressing it started a second
-- generation on top of the first. One source was generated seven times in
-- seventeen minutes that way, every run succeeding, every one paid for.
--
-- Writing the phase before each unit of work does both jobs: the update bumps
-- updated_at (the heartbeat, so a live run is never "stalled"), and the row
-- says what the run is doing, so a long wait can name its page instead of
-- showing an unexplained spinner.
--
-- Nullable and unconstrained by default: null means nothing is in progress,
-- which is every finished or never-started activity.
alter table activities
  add column phase text check (phase in ('summarising','covering','finishing')),
  add column phase_pages integer[];

comment on column activities.phase is
  'Summary only so far. What the running generation is doing. Written before '
  'each unit of work, which also bumps updated_at: that is the heartbeat the '
  'stall check and the already-running guard both read. Null when idle.';
comment on column activities.phase_pages is
  'The pages the current phase is working on, e.g. the uncovered pages being '
  'swept in this call. Null outside the covering phase.';

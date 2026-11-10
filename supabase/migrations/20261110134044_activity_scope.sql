-- What part of an audio source each activity was BUILT FROM (10 Nov 2026, trim part two).
--
-- A range the reader picks ("Select Part", sources.range_start_ms / range_end_ms) scopes what summary, quiz and flashcards are
-- generated from. A run reads the range once at its start and cuts the transcript to it. An activity that is later RESUMED (a summary's
-- "Try again" on a partial, which continues from where it stopped) must be cut exactly as the run it continues, or it would mix
-- two cuts: sections cited from the old part beside sections from the new one, and a cursor that points into a list that is no
-- longer the same list. So the part is recorded on the activity at the moment a run claims it, and a resume whose recorded part is
-- not the source's part now starts again instead.
--
-- Both null means the whole file (every activity there has ever been, and every document's). Set by the generators with the service
-- role; the owner can read it and nothing here changes who may write what.
alter table public.activities
  add column scope_start_ms integer,
  add column scope_end_ms integer,
  add constraint activities_scope_valid check (
    (scope_start_ms is null and scope_end_ms is null)
    or (
      scope_start_ms is not null
      and scope_end_ms is not null
      and scope_start_ms >= 0
      and scope_end_ms > scope_start_ms
    )
  );

comment on column public.activities.scope_start_ms is 'Start (ms) of the part of an audio source this activity was last built from, or null for the whole file. Written when a run claims the activity.';
comment on column public.activities.scope_end_ms is 'End (ms) of that part. Set and null together with scope_start_ms.';

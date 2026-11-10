-- The range a reader picks on an audio source ("Select Part", AUDIO-VIDEO-UI.md 2.6), remembered with the source.
--
-- It SCOPES GENERATION and nothing else: the file is not cut, nothing is re-encoded, no source is made, and the chapters and transcript
-- stay whole. Part one stores and shows it; summary, quiz and flashcards read it in part two. Remembered, not session-only, so a reader
-- who picks a stretch and generates a summary today can come back tomorrow for a quiz over the same stretch.
--
-- One range per source, on the source (the same row the reader deletes, so it goes with it, with no extra cascade to prove).
-- Both columns are set or both are null; "to" is after "from"; and a range lies inside the file's length. The length check is here
-- as well as in the action so no path can store a range the player would draw off the end of the scrubber. A range can only be set once
-- the length is known (it is written when transcription finishes).
alter table public.sources
  add column range_start_ms integer,
  add column range_end_ms integer,
  add constraint sources_range_valid check (
    (range_start_ms is null and range_end_ms is null)
    or (
      range_start_ms is not null
      and range_end_ms is not null
      and range_start_ms >= 0
      and range_end_ms > range_start_ms
      and duration_ms is not null
      and range_end_ms <= duration_ms
    )
  );

comment on column public.sources.range_start_ms is 'Start of the part of an audio source the reader chose to generate from (ms), or null for the whole file. Scopes generation only; never cuts the file.';
comment on column public.sources.range_end_ms is 'End of that part (ms). Set and null together with range_start_ms; after it, and inside duration_ms.';

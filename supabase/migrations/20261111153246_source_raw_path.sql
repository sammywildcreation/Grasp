-- Record (11 Nov 2026): a RECORDING is saved as it was made BEFORE anything else happens to it (the locked rule: raw audio is saved before transcription
-- starts, so a failed transcription never loses it). The transcription copy is the squeezed one (the path uploaded audio takes), so the raw recording is a THIRD
-- object, and this is its pointer: `{user}/{source}/recording.{webm|ogg|m4a}` in the `sources` bucket, set only for a recording.
--
-- Null for every document, audio and video source, and for a recording whose transcription copy IS the recording as made (`RECORDING_TRANSCRIBES_RAW`, off by
-- default: the transcription function refuses a bare .webm), where `transcribe_path` already points at it. Deleting a source removes the object with the others.
alter table public.sources add column if not exists raw_path text;
comment on column public.sources.raw_path is
  'Recording only: the recording exactly as the browser made it, saved before transcription starts. Null when transcribe_path is that object.';

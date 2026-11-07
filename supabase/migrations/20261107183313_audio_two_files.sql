-- Audio slice two: TWO files per audio source.
--
-- The browser squeezes what the reader brings to a speech-bitrate copy (mono, 16 kHz, Opus in Ogg) and uploads THAT first, so
-- transcription starts on a small file at once. The original follows in the background, because the squeezed copy is for a machine
-- to read and the player must play what the reader brought.
--
--   storage_path     stays what it always was: the ORIGINAL (what the player plays). For an audio source made before this, it is
--                    the only file and is also what was transcribed.
--   transcribe_path  the squeezed copy, when there is one. transcribe-source reads this when it is set, else storage_path.
--   original_state   how the background upload of the original went: 'uploading', 'ready' or 'failed'. NULL for a document and for
--                    audio made before this (its storage_path file IS there), both of which mean "nothing to wait for".
--   original_state_at when original_state last changed: how long an 'uploading' has been going, for a page that must decide
--                    whether it is still going or was left behind (the reader closed the tab).
--
-- A source whose original never arrived is not broken: transcript, chapters, summary, quiz and flashcards all read the transcript.
-- Only playback needs the original, and the page says so.
alter table sources
  add column transcribe_path    text,
  add column original_state     text check (original_state in ('uploading', 'ready', 'failed')),
  add column original_state_at  timestamptz;

comment on column sources.transcribe_path is
  'The squeezed copy of an audio source (mono 16 kHz Opus in Ogg) that is transcribed. Null: storage_path is transcribed.';
comment on column sources.original_state is
  'How the background upload of the original (storage_path) went. Null means there is nothing to wait for.';

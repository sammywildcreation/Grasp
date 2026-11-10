-- Video (10 Nov 2026): a video source keeps ONE thumbnail, a single frame the browser took a few seconds in, a few tens of kilobytes.
-- The video itself is never uploaded (Sam's ruling): it plays from the reader's own file. What Grasp keeps is the sound (the squeezed copy
-- and the listening copy, exactly as for audio), this picture, and what it learned.
--
-- `thumbnail_path` is the object in the `sources` bucket (`{user}/{source}/thumbnail.jpg`), set only after the object is verified to be
-- there, so a row never points at nothing. Null for every document, every audio source, and a video whose frame could not be read.
-- Deleting a source removes the object with the others (`deleteSource`); the column goes with the row.
alter table public.sources add column if not exists thumbnail_path text;
comment on column public.sources.thumbnail_path is
  'Video only: the thumbnail object in the sources bucket, set once verified present. The video file itself is never stored.';

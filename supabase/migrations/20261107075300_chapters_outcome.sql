-- What happened to a recording's chapters, on the run that tried them.
--
-- A chapters step that fails leaves `transcripts.chapters` null, and null reads the same whether the model was never
-- asked (too short, no key), was refused (a rule bit), or was cut off. Nobody could tell which from the database, so a
-- failure on a real 37-minute file could only be guessed at. The outcome is recorded on the run, beside overview_truncated
-- and for the same reason: the run did not fail, so it is not an error_code.
--
-- chapters_outcome is a short code (written, nothing_to_divide, skipped_too_short, skipped_no_key, skipped_too_long,
-- rejected_truncated, rejected_unparseable, rejected_<rule>, failed_call). chapters_detail is numbers only: counts, the
-- offending timestamp and its nearest real boundary, output tokens against the ceiling. Never a title or a description,
-- which can quote the recording.
alter table generation_runs
  add column chapters_outcome text,
  add column chapters_detail  text;

comment on column generation_runs.chapters_outcome is
  'For a transcription run: what became of the chapters step. A code, not text for a reader.';
comment on column generation_runs.chapters_detail is
  'Numbers that explain chapters_outcome (offending timestamp, nearest boundary, output tokens against the ceiling). Never words from the recording.';

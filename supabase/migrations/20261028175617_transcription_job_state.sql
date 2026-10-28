-- Transcription job state, on the existing per-source `transcripts` row.
--
-- Sam's ruling (28 Oct 2026): the state of a transcription is NOT a new
-- `sources.status` value and NOT a new job table. A paused transcription must
-- not redefine what a source is to the Library, the upload watcher and the
-- source page, all of which read `sources.status`. The source stays
-- `processing` until the transcript is saved and `ready` after; whether the
-- work behind that is running, paused or stalled is the transcript row's say.
--
-- The row used to exist only for a finished transcript (full_text and segments
-- NOT NULL, no state), so it could not be claimed before the work began. The
-- two columns get defaults so the row can be inserted at the claim and filled
-- in when the model answers.

-- Existing rows, if any, are finished transcripts; new rows start pending.
alter table transcripts
  add column status        text not null default 'ready'
    check (status in ('pending', 'processing', 'ready', 'failed', 'paused')),
  add column error_code    text,
  add column error_message text,
  add column run_id        uuid references generation_runs on delete set null,
  add column phase         text check (phase in ('transcribing', 'titling')),
  add column paused_until  timestamptz,
  add column model         text;

alter table transcripts alter column status set default 'pending';
alter table transcripts alter column full_text set default '';
alter table transcripts alter column segments set default '[]'::jsonb;

comment on column transcripts.status is
  'The state of the transcription, not of the source. paused means the speech-to-text '
  'provider refused for a long while (paused_until says until when) and nothing is lost; '
  'a person restarts it. The transcript row is claimed with this column exactly as an '
  'activity is claimed with its own.';
comment on column transcripts.paused_until is
  'When the provider said to try again (now + its retry-after), set only while status is '
  'paused. Shown to the reader as a real time.';
comment on column transcripts.phase is
  'What the run is about to do. Writing it bumps updated_at, which is the heartbeat, '
  'and is conditional on run_id, which is how a worker claimed over finds out.';
comment on column transcripts.segments is
  '[{id, text, start_ms, end_ms, avg_logprob, no_speech_prob, compression_ratio, '
  'words:[{t, start_ms, end_ms}]}]. Confidence is per SEGMENT, as the provider reports it '
  '(Sam, 28 Oct 2026): words carry timing and no confidence. Edited segments keep their '
  'timing and drop their words.';

-- The upload screen watches this row for the paused state.
alter publication supabase_realtime add table transcripts;

-- A transcription run is a run like the others, and is recorded the same way.
alter table generation_runs drop constraint if exists generation_runs_kind_check;
alter table generation_runs
  add constraint generation_runs_kind_check
  check (kind in ('summary', 'quiz', 'flashcards', 'transcription'));

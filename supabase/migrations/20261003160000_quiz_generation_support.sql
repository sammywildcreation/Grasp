-- What the quiz generator needs beyond the schema: a phase of its own, a record
-- of how each piece of evidence was matched, how many questions were actually
-- asked for, and what a run cost in tokens.

-- 'writing' is the quiz's main pass. 'summarising' is the wrong word for it, and
-- the sweep and the swap are already 'covering' and 'finishing'. This is a
-- database value and nothing else: the words a reader sees live in one place,
-- lib/phase-copy.ts, so changing one never needs a migration.
--
-- The old check is dropped by its default name WITHOUT `if exists`: a wrong
-- guess must stop the migration, not pass it and leave 'writing' rejected.
alter table activities drop constraint activities_phase_check;
alter table activities
  add constraint activities_phase_check
  check (phase in ('summarising','writing','covering','finishing'));

comment on column activities.phase_pages is
  'The units the current phase is working on: pages for a summary being swept, '
  'question numbers for a quiz. Null when the phase has none. What a unit '
  'means is the reader of this column''s business, via lib/phase-copy.ts.';

-- A quiz's evidence is a sentence the model says it copied from the cited
-- chunk, and the generator checks it. Which normalisation step let a match
-- through is recorded so a bad match can be diagnosed instead of argued about:
--   exact       the sentence is in the chunk character for character
--   whitespace  it matched once runs of whitespace were collapsed (a PDF breaks
--               lines where the page broke them)
--   typography  it matched only after curly quotes, dashes, ellipses and soft
--               hyphens were folded to plain ones
-- NOT NULL with no default: nothing has written to this table yet, so there is
-- nothing to backfill, and a stray row makes this fail loudly.
alter table quiz_questions
  add column evidence_match text not null
  check (evidence_match in ('exact','whitespace','typography'));

-- A slot holds one question per run. This is what a re-written slot conflicts
-- on, so a duplicate is ignored for the right reason, and what keeps the
-- generator from ever storing two questions for one slice of the document.
alter table quiz_questions
  add constraint quiz_questions_run_slot_key unique (run_id, slot);

-- How many questions this quiz was actually asked to write. That is the
-- requested count capped at the number of chunks the scope has, and it is
-- decided before any model call. Whether a quiz is complete is delivered
-- against THIS, not against the request — a document that supports six
-- questions is not a failure for being asked for twenty, and that case is
-- refused up front, so this equals requested_count unless something surprising
-- happened mid-run.
alter table quizzes
  add column slot_count integer not null check (slot_count > 0);

-- What a run cost. A batch size cannot be tuned without it, and truncation
-- halving hides a batch that is too large as "working, just slower and twice
-- the cost". Summed across a run's calls, including retries.
alter table generation_runs
  add column input_tokens  bigint not null default 0,
  add column output_tokens bigint not null default 0;

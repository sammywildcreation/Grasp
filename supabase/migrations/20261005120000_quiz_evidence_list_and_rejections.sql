-- Evidence becomes a list, and rejected questions are kept so they can be audited.

-- ---------------------------------------------------------------------------
-- 1. Evidence: one to three sentences, each with its own match step.
--
-- A "hard" answer is assembled from several statements. Backed by ONE quoted
-- sentence it shows the reader part of the support and implies it is all of it —
-- a smaller version of the lie the whole citation scheme exists to prevent. So a
-- question carries one to three sentences, each copied from the cited chunk and
-- each checked the way the single one was. Forcing hard answers to fit one
-- sentence would just collapse hard back into easy.
--
-- Shape: [{"text": "<the sentence exactly as matched>", "match": "exact" |
-- "whitespace" | "typography"}, ...]. The text is stored EXACTLY as it matched,
-- line breaks and all: the stored string is what proves the match, so it is not
-- normalised. Collapsing whitespace is a display concern (lib/evidence.ts).
--
-- Existing rows are converted, not dropped: each keeps its one sentence and the
-- step that matched it. evidence_match goes, because the step now lives per
-- sentence. The conversion is proved in PGlite against rows that already exist.
alter table quiz_questions
  alter column evidence type jsonb
  using jsonb_build_array(jsonb_build_object('text', evidence, 'match', evidence_match));

alter table quiz_questions drop column evidence_match;

alter table quiz_questions
  add constraint quiz_questions_evidence_list_check
  check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) between 1 and 3);

-- ---------------------------------------------------------------------------
-- 2. Rejected questions are kept.
--
-- "Watch the rejection rate" is a number with no way to audit it unless the
-- rejected question survives: the first time a check eats a legitimate question
-- there would be a count and nothing to look at. Each rejection stores the
-- question the model wrote (its stem, the answer it called correct, the evidence
-- it quoted), the chunk it cited, the reason, who rejected it, and the offending
-- value. A model's "declined" has no question, so those columns are null.
--
-- It holds text derived from the reader's document, so it follows the locked
-- rule that deleting a source deletes everything made from it: it cascades from
-- the source. It also cascades from its quiz (replace and failure prune that) and
-- from its generation run, and lives no longer than any of them. generation_runs itself survives a source delete (telemetry about OUR
-- process), so the counts outlive the text — which is the intended split.
--
-- There is no age-based pruning: "for the life of the run row" means exactly
-- that, and a time bound would need a job nobody has asked for.
--
-- Written by the Edge Function with the service role. The owner may read; nobody
-- may forge or edit a rejection from the client.
create table quiz_rejections (
  id             uuid primary key default gen_random_uuid(),
  run_id         uuid not null references generation_runs on delete cascade,
  -- The quiz this rejection belongs to (quizzes.run_id; a resume shares it
  -- across attempts, which is why this is not the same as run_id). Replacing a
  -- quiz prunes its quizzes row, and the rejections go with it: they must not
  -- outlive the run they belong to. So does a failed run, whose quizzes row is
  -- deleted on failure.
  quiz_run_id    uuid not null references quizzes (run_id) on delete cascade,
  source_id      uuid not null references sources on delete cascade,
  user_id        uuid not null references auth.users on delete cascade,
  slot           integer not null,
  attempt        text not null check (attempt in ('first', 'retry')),
  reason         text not null,
  rejected_by    text not null check (rejected_by in ('model', 'check')),
  -- A count, length, type, opaque id, or the label of the phrasing that matched.
  detail         text,
  -- The offending values themselves, e.g. ["2026"] for numbers_not_in_text.
  offending      jsonb,
  stem           text,
  correct_answer text,
  -- The sentences the model quoted, as it wrote them (not yet matched).
  evidence       jsonb,
  chunk_id       text,
  chunk_page     integer,
  chunk_text     text,
  created_at     timestamptz not null default now()
);

create index quiz_rejections_run_idx on quiz_rejections (run_id, slot);
create index quiz_rejections_quiz_idx on quiz_rejections (quiz_run_id);
create index quiz_rejections_source_idx on quiz_rejections (source_id);

alter table quiz_rejections enable row level security;

create policy "quiz rejections are readable by their owner"
  on quiz_rejections for select
  using (auth.uid() = user_id);

-- No insert, update or delete policy: written with the service role, which
-- bypasses RLS, and a client has no business changing the audit trail.

-- ---------------------------------------------------------------------------
-- 3. Which thinking arm a run used, on every run.
--
-- 'default' sends no thinking field to the model (the behaviour every run so far
-- had, so existing rows are correctly 'default'). 'disabled' exists only for the
-- one comparison experiment. Recorded on every run, default ones included, so
-- later runs are comparable without guessing.
alter table generation_runs
  add column thinking_mode text not null default 'default'
  check (thinking_mode in ('default', 'disabled'));

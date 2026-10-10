-- Why did the last summary stop early?
--
-- Paste this whole file into the Supabase SQL Editor and run it. It finds the
-- most recent summary activity on its own — no source id needed.
--
-- Needs the partial-generation and overview-truncated migrations applied.
-- batches_run and batches_empty are deliberately still left out: they are
-- for the next occurrence, not for reading a run that predates them.
--
-- Reading the result:
--   pages_covered  <  pages_with_text   the run stopped short
--   progress_done  =  progress_total    every chunk was SENT, so the loop
--                                       finished and the batches after the
--                                       first returned nothing usable
--   items_rejected high vs items_returned   (CAVEAT: for quizzes and flashcards this figure is TWO
--                                       measures: items our checks rejected AND items that validated
--                                       but the database did not store. Read the function logs to tell
--                                       them apart: "produced no ..." is a check, "validated but was
--                                       not stored" is the database.)
--                                       the model cited chunks it was never
--                                       shown, and resolveCitations threw
--                                       them away
--   items_returned ~ sections_stored    the model returned almost nothing for
--                                       the later batches
--   duration_ms    near 90000+          it was handing over on the budget, so
--                                       look at whether a continuation ran
--   overview_truncated = true           the summary is fine; its overview was
--                                       dropped half-written and is absent

select
  s.title,
  s.page_count                         as document_pages,
  a.status,
  a.error_code,
  a.error_message,
  a.progress_done,
  a.progress_total,
  a.resume_cursor,
  a.model,
  a.prompt_version,
  a.updated_at,
  r.items_returned,
  r.items_rejected,
  r.duration_ms,
  r.error_code                         as run_error_code,
  r.overview_truncated,
  (select count(*) from source_pages p
     where p.source_id = a.source_id)  as pages_with_text,
  jsonb_array_length(coalesce(m.sections, '[]'::jsonb)) as sections_stored,
  (select count(distinct (sec -> 'cite' ->> 'page'))
     from jsonb_array_elements(coalesce(m.sections, '[]'::jsonb)) sec)
                                       as pages_covered,
  (select string_agg(distinct sec -> 'cite' ->> 'page', ', ')
     from jsonb_array_elements(coalesce(m.sections, '[]'::jsonb)) sec)
                                       as covered_page_list
from activities a
join sources s          on s.id = a.source_id
left join summaries m   on m.activity_id = a.id
left join generation_runs r on r.id = a.run_id
where a.kind = 'summary'
order by a.updated_at desc
limit 1;

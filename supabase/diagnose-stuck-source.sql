-- Where did a source stop?
--
-- A killed Edge Function worker does not run its error handler, so the row
-- keeps the status it had — "processing" — and nothing ever explains why. This
-- says which stage it reached, which narrows the cause to one of two places.
--
-- Read it like this:
--   pages = 0 and source_status = processing  -> stopped during extraction
--   pages > 0 and source_status = ready
--     and activity_status = processing        -> stopped during generation
--   generation_runs row present               -> generation failed and logged
--   generation_runs row absent, but activity
--     is processing                           -> the worker was killed mid-flight

select
  s.id,
  s.original_name,
  s.size_bytes,
  s.page_count,
  s.status                                        as source_status,
  s.error_code                                    as source_error,
  (select count(*) from source_pages p where p.source_id = s.id) as pages,
  (select sum(length(p.text)) from source_pages p where p.source_id = s.id) as chars,
  a.status                                        as activity_status,
  a.error_code                                    as activity_error,
  a.model,
  (select count(*) from generation_runs g where g.source_id = s.id) as runs,
  round(extract(epoch from (now() - s.updated_at)))   as source_idle_seconds,
  round(extract(epoch from (now() - a.updated_at)))   as activity_idle_seconds
from sources s
left join activities a on a.source_id = s.id and a.kind = 'summary'
order by s.created_at desc
limit 20;

-- Every generation attempt, newest first. items_rejected over items_returned
-- is the rejection rate; a row with an error_code and no counts is an attempt
-- that never got as far as producing anything.
select
  created_at,
  kind,
  model,
  prompt_version,
  items_returned,
  items_rejected,
  duration_ms,
  error_code
from generation_runs
order by created_at desc
limit 20;

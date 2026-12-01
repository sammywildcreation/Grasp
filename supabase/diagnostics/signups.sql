-- WHO HAS SIGNED UP, AND ARE THEY USING IT? One row per account, newest signup first.
--
-- Paste into the Supabase SQL Editor and save as a snippet. It only READS (it needs the editor's role: auth.users is not readable from the app).
--
-- Columns
--   email, signed_up_with  how the account was CREATED: 'Google' or 'Email'. This is the first sign-in method; an email account that later
--                          signs in with Google still says 'Email'.
--   confirmed              'yes' once the email was verified (the 6-digit code, or Google). 'no' = signed up but never got in: they cannot use the app.
--   signed_up, last_sign_in  when. last_sign_in only moves on a real sign-in, NOT while a session just keeps being used, so for "do they use it" read last_active.
--   sources + documents, audio, video, recordings, links
--                          every source they have now, and the same by kind (pasted text and Word/TXT files are documents). Deleted sources are not counted.
--   summaries, quizzes, flashcard_decks
--                          what they have NOW that finished (ready or partial): one of each kind per source at most, because a new one replaces the old.
--   generation_attempts    every generation they ever started (summary, quiz or flashcards), including ones that failed or were redone, and including ones
--                          whose source was later deleted. Read this next to the three above: a high number against low ones means they regenerate or hit failures.
--   last_active            the latest of: last sign-in, a source added, anything generated or changed, a quiz attempt started, a flashcard session started,
--                          a flashcard rated. NULL only for an account that never signed in or did anything.
--
-- WHEN NOBODY HAS SIGNED UP YET: it runs and prints the column headings with NO ROWS ("Success. No rows returned").
-- An account that signed up and did nothing shows 0 in every count and a last_active equal to its sign-in.

with src as (
  select user_id,
         count(*)                                      as sources,
         count(*) filter (where kind = 'document')     as documents,
         count(*) filter (where kind = 'audio')        as audio,
         count(*) filter (where kind = 'video')        as video,
         count(*) filter (where kind = 'recording')    as recordings,
         count(*) filter (where kind = 'link')         as links,
         max(created_at)                               as last_at
    from public.sources
   group by user_id
),
act as (
  select user_id,
         count(*) filter (where kind = 'summary'    and status in ('ready', 'partial')) as summaries,
         count(*) filter (where kind = 'quiz'       and status in ('ready', 'partial')) as quizzes,
         count(*) filter (where kind = 'flashcards' and status in ('ready', 'partial')) as flashcard_decks,
         max(updated_at)                                                                as last_at
    from public.activities
   group by user_id
),
runs as (
  select user_id, count(*) as attempts, max(created_at) as last_at
    from public.generation_runs
   group by user_id
),
quiz as (
  select user_id, max(started_at) as last_at from public.quiz_attempts group by user_id
),
cards as (
  select user_id, max(at) as last_at
    from (
      select user_id, started_at as at from public.flashcard_sessions
      union all
      select user_id, rated_at   as at from public.flashcard_ratings
    ) x
   group by user_id
)
select
  u.email,
  case u.raw_app_meta_data ->> 'provider'
    when 'google' then 'Google'
    when 'email'  then 'Email'
    else coalesce(initcap(u.raw_app_meta_data ->> 'provider'), 'Unknown')
  end                                                              as signed_up_with,
  case when u.email_confirmed_at is not null then 'yes' else 'no' end as confirmed,
  u.created_at                                                     as signed_up,
  u.last_sign_in_at                                                as last_sign_in,
  coalesce(src.sources, 0)                                         as sources,
  coalesce(src.documents, 0)                                       as documents,
  coalesce(src.audio, 0)                                           as audio,
  coalesce(src.video, 0)                                           as video,
  coalesce(src.recordings, 0)                                      as recordings,
  coalesce(src.links, 0)                                           as links,
  coalesce(act.summaries, 0)                                       as summaries,
  coalesce(act.quizzes, 0)                                         as quizzes,
  coalesce(act.flashcard_decks, 0)                                 as flashcard_decks,
  coalesce(runs.attempts, 0)                                       as generation_attempts,
  greatest(u.last_sign_in_at, src.last_at, act.last_at, runs.last_at, quiz.last_at, cards.last_at) as last_active
from auth.users u
left join src   on src.user_id   = u.id
left join act   on act.user_id   = u.id
left join runs  on runs.user_id  = u.id
left join quiz  on quiz.user_id  = u.id
left join cards on cards.user_id = u.id
order by u.created_at desc;

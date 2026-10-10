-- owns_activity() is the helper the row-level-security policies call ("flashcards are
-- readable by their owner", and the same shape on summaries, quizzes and the rest). Its body
-- named `activities` unqualified, and a SQL function's body is re-resolved every time it runs,
-- against whatever search_path is active at that moment.
--
-- The flashcard read functions (flashcard_deck_days / _summary / _review_queue) are created
-- with `set search_path = ''`, which is right for them and is not touched here. They select
-- from public.flashcards, which fires that table's policy, which calls owns_activity() INSIDE
-- the function's empty search_path, where an unqualified `activities` resolves to nothing:
--   ERROR 42P01: relation "activities" does not exist
-- Every reader's deck failed to load. The five flashcard functions were already fully
-- qualified; the unqualified reference was one call away, in a function none of them owns.
--
-- The fix is the name, not the path: public.activities. search_path is deliberately NOT
-- loosened anywhere (rate_flashcard is security definer, and its empty path is hardening).
-- Data is not touched. The signature, volatility and security are exactly as before.
create or replace function owns_activity(target uuid)
returns boolean
language sql
security invoker
stable
as $$
  select exists (
    select 1 from public.activities a
    where a.id = target
      and a.user_id = auth.uid()
  );
$$;

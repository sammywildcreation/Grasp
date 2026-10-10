-- Two rulings on the flashcard deck (Sam, 10 Oct 2026). Additive to
-- 20261008100000_flashcard_review_state.sql (already applied): the three read functions
-- change their RETURN SHAPE or their definition of "due", so they are dropped and
-- recreated here, in dependency order. Nothing else is touched.
--
-- 1. A card held for minutes stays due. A card brought back for 1 or 10 minutes and left
--    when the reader pressed "Finish for now" keeps its minute-scale due time: it is not
--    pushed to tomorrow and not dropped, it is due the moment the deck is opened again.
--    Its due time is minutes away, so on the reader's CALENDAR it can fall on tomorrow
--    (held at 23:55) and the date rule alone would hide it. A card is HELD when its stored
--    interval is minute-scale (10 minutes or less); the ladder's shortest rung is a day, so
--    only a bring-back can produce one. A held card is due now, always, and is never
--    "tomorrow's" card or the "next day" Review early looks at.
--
-- 2. The overdue line is about AGE, not size. The deck home says "Some of these have been
--    waiting a while. Do what you can." only when the oldest due card is 3 or more days
--    past its due date: twenty cards all due today is someone exactly on schedule, and
--    calling that a backlog reads as punishment for showing up. flashcard_deck_summary
--    gains `oldest_overdue_days`: how many days past its due date the oldest waiting card
--    is, on the reader's calendar, 0 when none is. New cards are not waiting (nobody has
--    seen them), and held cards are minutes old, not days.

drop function flashcard_review_queue(uuid, text, boolean);
drop function flashcard_deck_summary(uuid, text);
drop function flashcard_deck_days(uuid, text);

create function flashcard_deck_days(p_activity uuid, p_tz text)
returns table (
  card_id       uuid,
  card_position integer,
  due_at        timestamptz,
  due_date      date,
  reps          integer,
  is_new        boolean,
  is_held       boolean
)
language sql
stable
set search_path = ''
as $$
  select c.id,
         c.position,
         st.due_at,
         (st.due_at at time zone p_tz)::date,
         coalesce(st.reps, 0),
         st.card_id is null,
         coalesce(st.interval_minutes <= 10, false)
  from public.activities a
  join public.flashcards c on c.run_id = a.live_set_run_id
  left join public.flashcard_card_state st on st.card_id = c.id
  where a.id = p_activity;
$$;

create function flashcard_deck_summary(p_activity uuid, p_tz text)
returns table (
  in_deck             integer,
  due_today           integer,
  new_count           integer,
  learning_count      integer,
  known_count         integer,
  due_tomorrow        integer,
  next_due_date       date,
  next_due_count      integer,
  oldest_overdue_days integer
)
language sql
stable
set search_path = ''
as $$
  with today as (select (now() at time zone p_tz)::date as d),
       days as (select * from public.flashcard_deck_days(p_activity, p_tz)),
       nxt  as (
         select min(due_date) as d
         from days, today
         where not is_new and not is_held and due_date > today.d
       )
  select
    (select count(*) from days)::int,
    (select count(*) from days, today where is_new or is_held or due_date <= today.d)::int,
    (select count(*) from days where is_new)::int,
    (select count(*) from days where not is_new and reps < 4)::int,
    (select count(*) from days where not is_new and reps >= 4)::int,
    (select count(*) from days, today where not is_new and not is_held and due_date = today.d + 1)::int,
    (select d from nxt),
    (select count(*) from days, nxt where not is_new and not is_held and due_date = nxt.d)::int,
    coalesce((
      select (t.d - min(dd.due_date))
      from days dd, today t
      where not dd.is_new and not dd.is_held and dd.due_date <= t.d
      group by t.d
    ), 0)::int;
$$;

create function flashcard_review_queue(p_activity uuid, p_tz text, p_early boolean default false)
returns table (
  card_id       uuid,
  card_position integer,
  question      text,
  answer        text,
  explanation   text,
  page          integer,
  evidence      jsonb,
  due_at        timestamptz,
  reps          integer,
  is_new        boolean
)
language sql
stable
set search_path = ''
as $$
  with today as (select (now() at time zone p_tz)::date as d),
       days as (select * from public.flashcard_deck_days(p_activity, p_tz)),
       nxt  as (
         select min(due_date) as d from days, today
         where not is_new and not is_held and due_date > today.d
       ),
       picked as (
         select dd.* from days dd, today, nxt
         where case
                 when p_early then (not dd.is_new and not dd.is_held and dd.due_date = nxt.d)
                 else (dd.is_new or dd.is_held or dd.due_date <= today.d)
               end
       )
  select c.id, c.position, c.question, c.answer, c.explanation, c.page, c.evidence,
         p.due_at, p.reps, p.is_new
  from picked p
  join public.flashcards c on c.id = p.card_id
  order by p.is_new, p.due_at, c.position;
$$;

grant execute on function flashcard_deck_days(uuid, text) to authenticated;
grant execute on function flashcard_deck_summary(uuid, text) to authenticated;
grant execute on function flashcard_review_queue(uuid, text, boolean) to authenticated;

-- A flashcard cites a MOMENT when its source is audio or video.
--
-- `flashcards.page` was NOT NULL: every card cited a page. A card from a timed source cites the stretch of audio or video it came
-- from instead, stored as real times (start_ms, end_ms) and never as a unit number or a page. A card carries exactly one citation:
-- a page, or a time range.
--
-- Nothing about a document's card changes: existing rows all have a page and no times, and keep satisfying the check. The review
-- queue and the schedule are untouched (the review functions return `page`, which is now null for a timed card; the server action
-- reads the times for those cards from this table).
alter table flashcards
  alter column page drop not null,
  add column start_ms integer,
  add column end_ms   integer,
  add constraint flashcards_one_citation_check check (
    (page is not null and start_ms is null and end_ms is null)
    or (page is null and start_ms is not null and end_ms is not null and start_ms >= 0 and end_ms >= start_ms)
  );

comment on column flashcards.page is
  'The page a card of a DOCUMENT cites. Null for a card of timed media, which cites start_ms/end_ms instead.';
comment on column flashcards.start_ms is
  'Where in the audio or video the card came from, in milliseconds. Real times from the transcript, never a unit number.';

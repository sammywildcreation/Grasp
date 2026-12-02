-- Headings, recorded where they are judged (2 Dec 2026).
--
-- The PDF extractor now reads each line's font size and weight, which is the only place a heading can be told from a sentence with
-- confidence. Re-inferring it on every read from the text alone (`parsePageText`'s tight rule) is blunter and also serves pasted text and
-- Word files, where "an isolated short line is a heading" would be false. So the extractor's judgement is stored once, here.
--
-- headings = the 0-based LINE numbers of `text` (split on "\n") that are headings.
--   null  = nobody judged this page (every row written before today, every pasted/Word/text/link part, and a PDF whose fonts gave nothing
--           to judge by). The reader falls back to the old inference exactly as before.
--   []    = the extractor judged and found none on this page.
-- Additive and nullable: nothing existing changes, and no row needs backfilling.
--
-- DEPLOY ORDER: apply this FIRST. The source page selects `headings`, and a column that does not exist is a PostgREST 42703 that 404s every
-- source page; the extractor writes it, and fails visibly until it exists. Then deploy extract-document, then the app.
alter table source_pages add column headings jsonb;

comment on column source_pages.headings is
  '0-based line numbers of text (split on newline) that the PDF extractor judged to be headings from font size and weight. null = not judged (older rows, parts, uniform-font PDFs): the reader infers as before. [] = judged, none on this page.';

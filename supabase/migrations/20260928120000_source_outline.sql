-- The index needs a PDF's own contents page, and it needs it server-side.
--
-- An outline can only be read from the PDF itself, and the Text view never
-- loads the PDF — that is the whole point of it. So reading the outline in the
-- browser would mean the index worked in Document view and silently degraded
-- to guessed headings in Text view, for the same document. Extracting it once
-- at upload makes the index identical in both.
--
-- SHAPE: a flat array, depth-first, in reading order.
--
--   [{ "title": "1.2 Outputs and outcomes", "page": 14, "level": 1 }, ...]
--
--   title  the bookmark's own label, exactly as the document author wrote it
--   page   1-based, resolved from the destination at extraction time
--   level  0 for a top-level entry, 1 for a child, and so on
--
-- NULL vs []: null means nobody has looked — a source extracted before this
-- column existed. [] means we looked and the PDF has no embedded outline. The
-- index reads the same either way (it falls back to headings and says so), but
-- the two are different facts and only one of them is about the document.
alter table sources add column if not exists outline jsonb;

comment on column sources.outline is
  'The PDF''s own bookmarks, flattened depth-first: [{title, page, level}]. '
  'Null means extraction predates this column; [] means the document has no '
  'outline. Anything else is the author''s own contents page, and is the only '
  'index Grasp can show without inferring one.';

-- No RLS change: the existing policies on sources are row-level, not
-- column-level, so this column is covered by them already. No index either —
-- it is only ever read alongside the row it belongs to.

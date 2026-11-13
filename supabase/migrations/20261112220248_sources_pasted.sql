-- Pasted text (12 Nov 2026): the Document tab's "Paste text".
--
-- A pasted source is a DOCUMENT to the reader and to every function that reads one: kind stays 'document', its text is stored as
-- `source_pages` rows exactly as a PDF's pages are, and none of the generators, the chunker, the citation resolver or the coverage logic
-- is touched. The one thing that differs is what the reader is SHOWN for a place in it: a pasted source has PARTS (runs of whole
-- paragraphs), so its citations read "Part 3", never "Page 3". That is the whole of what this column decides, and it is explicit rather
-- than inferred from a null storage path or an extension so that nothing downstream can mistake a file for text or text for a file.
--
-- `page_count` holds the number of parts for such a source (it is the count of source_pages rows either way). The text itself is kept as
-- the stored object `original.txt` at `storage_path`, which is what a retry reads and what the source delete already removes.
alter table sources
  add column pasted boolean not null default false;

alter table sources
  add constraint sources_pasted_is_document check (not pasted or kind = 'document');

comment on column sources.pasted is
  'True for text pasted into the Document tab. Its source_pages rows are numbered PARTS, not pages; the UI says "Part". kind is always document.';

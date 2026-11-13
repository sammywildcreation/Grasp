-- Sources that have PARTS, not pages (13 Nov 2026). Renames `sources.pasted`.
--
-- `pasted` (12 Nov) said how a source arrived. What it actually decides is something else: that the source's places are numbered PARTS
-- (runs of whole paragraphs, cited "Part 3") rather than the pages of a PDF. Neither a .txt nor a .docx has real pages (Word computes
-- pagination at render time and does not store it; only a PDF has them), so a text file and a Word file are the same kind of source as
-- pasted text, and the flag now says what it means. It stays ONE flag: there is no second column beside it.
--
-- Renaming keeps every existing row's value (pasted text stays true) and the check that a source with parts is a document.
-- DEPLOY: apply this, then redeploy generate-summary, generate-quiz, generate-flashcards and ingest-text at once: the previous versions
-- of those functions select the old column name and fail their start until they are replaced.
alter table sources rename column pasted to has_parts;

alter table sources rename constraint sources_pasted_is_document to sources_has_parts_is_document;

comment on column sources.has_parts is
  'True when the source''s source_pages rows are numbered PARTS (runs of whole paragraphs), not pages: pasted text, a .txt file, a .docx file. The UI says "Part". kind is always document. A PDF is the one document with real pages.';

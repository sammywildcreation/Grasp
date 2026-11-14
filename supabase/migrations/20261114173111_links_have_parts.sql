-- Links are sources with PARTS (14 Nov 2026).
--
-- A web page has no pages, so a link source is read as text and cut into numbered PARTS, the system pasted text and Word and text files already use. `has_parts` was
-- constrained to documents (`sources_has_parts_is_document`); a link is the one other kind that has parts, so the constraint now allows it. `sources.source_url` already
-- exists (it was made for links on 22 Sep) and holds the address the page was read from; `original_name` holds its host.
-- Nothing is rewritten: every existing row still satisfies the wider rule.
alter table sources drop constraint sources_has_parts_is_document;

alter table sources
  add constraint sources_has_parts_is_document_or_link check (not has_parts or kind in ('document', 'link'));

comment on column sources.has_parts is
  'True when the source''s source_pages rows are numbered PARTS (runs of whole paragraphs), not pages: pasted text, a .txt file, a .docx file, a link. The UI says "Part". kind is document or link. A PDF is the one document with real pages.';

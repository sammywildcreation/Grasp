-- The model's own reason for declining a slot, kept on the rejection row.
--
-- The first real flashcard run declined two slots twice, and the replies were
-- about a thousand characters where two nulls are under a hundred: the model was
-- saying something and we were discarding it. "Watch the rejection rate" is a
-- number with nothing to read unless what the model said survives.
--
-- A SEPARATE column, not `detail`: `detail` is written to the function logs on
-- every rejection and holds only counts, lengths, types and numeric tokens. This
-- is the model's own words and may quote the document, so it lives in the
-- database and never in a log. It follows the row's lifetime (cascades with the
-- set, the generation run and the source); there is no age-based pruning.
alter table flashcard_rejections
  add column model_reason text;

-- Documentation only: no data and no behaviour change. `items_rejected` is read by people (the dashboard,
-- the SQL Editor, the diagnostics) long after the code that writes it, and for quizzes and flashcards it is
-- two measures under one name. Said where the figure is read, not only in a test.
comment on column public.generation_runs.items_rejected is
  'CAVEAT: for quiz and flashcard runs this is TWO measures under one name: items our own validation checks rejected, PLUS items that validated and were then not stored (a database drop). A rise can mean the model is writing worse items or that the database is losing writes. Tell them apart in the function logs: "produced no <item>" is a check, "validated but was not stored" is the database. (For summaries it counts citations to chunks the model was never shown.)';

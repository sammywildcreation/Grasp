# Handoff

Current as of 26 Oct 2026, branch `phase-1-foundation`.

**Read `CLAUDE.md` first.** Every ruling, measurement and unproved item lives there with its reason; this file is the short version. The UI specs are the design's written source of truth: `PANEL-UI.md`, `FLASHCARDS-UI.md`, `SUMMARY-UI.md`, `QUIZ-UI.md`.

## What this is

Grasp turns a source (PDF, audio/video, link, recording) into a summary, a quiz and flashcards, each citing the page it came from. Designed and owned by Samuel Balogun (Lagos). The Figma file `wPNvQdnmloIjURczoFkr4r` is the specification: Light `50:4301`, Dark `417:9637`, Mobile `5718:3730`. Next 16 (App Router), Tailwind 4, Supabase, Claude, Vercel `lhr1`.

Reader, summary and quiz are complete. Flashcards are now real spaced repetition — fifteen frames in both themes, and the whole flow driven end to end by Sam in a live session. The quiz and flashcard generation loops are merged behind one core. What remains is listed under State and Open.

## How we work

- **Report before applying.** Diagnose, measure, state cause and proposal, wait for a ruling. Sam rules; the builder builds.
- **Measure, don't assert.** Frames and briefs have been wrong in specifics every time they were checked. Pull the frame; where it is wrong, say so.
- **Sam owns the Figma file.** Name the exact change and get a go-ahead before editing it. Do not restyle anything you were not asked to touch.
- **The design decides colour and style. Where design and build disagree, one side moves — never both stay.**
- **Never invent microcopy.** Sam writes the words. Say a gap exists rather than filling it.
- **Report only what was reported.** Anything else you notice is a question to Sam first, not an extra item in a build brief.
- **Live steps go to Sam one at a time**, written literally — which button, which window, what success looks like. He runs SQL, deploys and dashboard secrets; there are no credentials in this checkout. Never paste a token or password; replace with `XXXX`.
- **Every database proof runs as the signed-in reader** via `reader()`. `reset role` is banned unless superuser behaviour is the subject of the test, and then it carries a comment saying why.
- **Tests are proved red by mutation.** A behaviour change carries its tests; a refactor does not. A refactor whose tests need editing has changed behaviour and is hiding it.

## State

**Verified by Sam in a real session.** Quiz: generation, setup, generating, cancel, taking, results, review, retake, History; after generating, the panel lands on the finished quiz with no flash of the previous result. Flashcards: deck home in all four states, the card flip with grading blocked mid-turn, Got it, a 1 min bring-back holding the counter, the waiting screen, Finish for now, session done, a held card still due immediately after a page reload, All cards with reveal-on-tap, and Review early. Migrations applied through `20261012100000`; both Edge Functions deployed.

**Built, unverified.** The quiz and flashcards Edge Function glue is under a harness (`npm run test:glue`, mutation-proved with `npm run mutate:glue`: 60 of 60) that fakes the HTTP boundary over PGlite; it does not prove PostgREST, the model or the edge runtime. `generate-summary/index.ts` (984 lines) and `extract-document` have no test of any kind — now the largest untested surface. Concurrency: two readers grading one card is unproven, and two simultaneous first ratings of a never-rated card have no row to lock. Dark mode has been seen once and looked right; it has not had a proper pass. Mobile has never been opened on a handset. The quiz failure screen and the whole-sentence evidence rule exist in tests only.

**Planned, not started.** Screen 12 redrawn to its closed (reveal-on-tap) state — deliberately deferred by Sam, and he asked to be reminded. Adding cards to an existing deck. Pricing the cost of reviewing early. Link failure states (paywall, login wall, unfetchable PDF) — do not invent the error copy. Panel minimise control; the ask-thread table; the `resolveQuestions` decline-classification flaw; the lean Cal Sans cut rendering headings lighter than Figma.

## Decisions

- **Flashcards are spaced repetition, so "only the latest activity of each kind is kept" does not apply to them**, because review state carried across weeks is the entire mechanic. Quiz and summary keep the rule.
- **Generating is replace-only.** Adding to a deck needs a duplicate filter and a way to know which parts of the source are already covered; that is its own piece.
- **Cards are read-only.** Rewriting a question while it keeps pointing at its page breaks the product's one promise. The honest action for a bad card is to remove it.
- **Screen 12 shows question, page and state; the response and explanation sit behind a per-card Show answer.** This protects recall without the screen changing according to the date, and keeps the name "in full" true.
- **The badge speaks only when it has something to say**: nothing when cleared, the real wait when the reader asked for the card back, "Due today" when due, "Not seen yet" when never reviewed. It reports what the reader asked for, not what the scheduler decided — so a cleared card and a brought-back card due the same day differ on purpose.
- **One wording ladder everywhere**: minutes, later today, tomorrow, the weekday (2–6 days), in N days (7+). The caught-up screen rounds instead (nearest week to 24 days, then nearest month, "a year" from eleven months) because it summarises a deck, while a card badge stays exact because it answers about one card. Do not flatten these into one wording.
- **"All caught up" has two shapes, chosen by how far away the next card is.** Within a week, Review early is the primary action. A week or more, there is **no primary action at all**, because the only other thing that screen could promote is Make new cards, and that replaces the deck. A screen whose message is "there is nothing to do" must not manufacture a reason to press something.
- **The orange instruction band carries `text/on-primary`, not white** (5.93:1 against 3.16:1).
- **Show answer on screen 12 is an orange outline with no fill.** On that screen the read-only blocks carry no stroke, so a stroke can mean "pressable" unambiguously; grey cannot reach 3:1 there (`stroke/soft-200` is 1.04:1, `sub-300` is 1.46:1). `fill/primary` measures 2.95:1 on the card, accepted because the label and shape also identify the control.
- **The flashcard deck "(2)" suffix stays.** It costs nothing, and the state it guards is live: two deck rows for one source exist together for the whole length of every generation. It can go when the replace stops creating both rows at once, and not before — the overlap is the real decision, the suffix is the symptom.
- **The quiz Title field is removed**, because it was a required field feeding nothing; the history row never showed it. A quiz is named after its source and date. `quizzes.title` is `NOT NULL`, so the panel derives and sends the name; no migration.
- **Finishing a generation lands on the result. Tapping a chip still opens that tool's level 2**, even when a finished result exists. Finishing is not navigation, and these two rules must not be collapsed into one.

## Traps

- RLS helpers are re-resolved on every call, so an empty `search_path` anywhere in a chain turns every unqualified name into a runtime error. `owns_activity` cost a day of debugging and surfaced as "Couldn't load your cards".
- A database proof that runs as superuser proves nothing about what a reader sees: superuser bypasses RLS, so the policy, the helper and the bug are all unreachable.
- "Is there something?" is the wrong question when the real one is "is it the right something?" A presence check let the previous quiz's result render for two seconds after a new generation.
- `text/white-0` inverts in dark, so a token can be correct in dark and wrong in light at the same time. Read bound variables; never match a colour by eye.
- Figma `findAll` returns nodes whose parents are hidden, and does not return hidden children of instances at all; reach those through `instance.children`.
- Canvas notes in the dark Flashcards section were lost once during section edits and had to be rewritten (10 Oct). Check they are still there after moving or resizing a section.
- PGlite has a single connection: it can prove sequences, never races.
- Port 5432 is blocked from this machine. Migrations go through the Supabase SQL Editor with a hand-inserted `supabase_migrations.schema_migrations` row. `supabase link` fails with "has no branches"; deploy with `npx supabase functions deploy <name> --project-ref <ref>`.
- `items_rejected` counts database drops and our own validation rejections under one name.
- macOS has no `timeout`.
- Dates come from the clock: run `date` before writing any date; take a ruling's date from the clock or from the git log of the commit that records it, never from the session's date line, memory or the previous entry; if they disagree, `date` wins. Migration versions come from `date -u +%Y%m%d%H%M%S`.

## Open

- Screen 12's closed-state redraw is parked by Sam, who asked to be reminded rather than have it done.
- Dark mode needs a deliberate pass rather than the single look it has had.

## Next

The substantial piece: bring `generate-summary/index.ts` under the same harness. The two concurrency gaps in `rate_flashcard` are a separate piece that needs a real Postgres with two connections.

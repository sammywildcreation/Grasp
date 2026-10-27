# Quiz UI — every built screen

**The build is the record on the open questions below. Sam ruled on 27 Oct that the frames carry placeholder copy and values that were never decisions. Nothing here reopens unless he reopens it. See CLAUDE.md, 27 Oct 2026, "The build is the record on the quiz divergences".**

**Status:** rewritten 11 Oct 2026 for Sam's review. **Not committed.** Replaces the 5 Oct file, which covered five frames and stopped before the results screen, the failure screen, review, the attempt lock and everything shipped since.

**How to read it.** Each screen gives: the frame (light and dark node ids), what the frame draws (strings exactly as they appear in the frame), what the build does, and which ruling decides any difference. **Where no ruling covers a difference it is listed under "Open questions" and nothing was resolved.** Where the build shows a string no frame carries, it is flagged "build string" with its origin.

**Source of truth:** Figma `wPNvQdnmloIjURczoFkr4r`. Strings and bound variables below were read from the frames' design context on 11 Oct 2026 (the dark frames read separately from the light ones, and compared binding by binding).

**Where a ruling lives.** The quiz has no other spec, so its rulings live in `CLAUDE.md`, under "The quiz generator", "Quiz UI, pieces 1 to 4", "Finishing a generation lands on the result", "The old result flashed… identity, not presence", and "The quiz opening state, the quiz's name, and two rules made sharp". The panel's three levels live in `PANEL-UI.md`. Cited below as *CLAUDE.md §…*.

**The standing rule (Sam, 7 Oct, CLAUDE.md "The design decides every colour and every style"):** the build matches the design; where they disagree one side moves; differing on purpose and remembering why is banned. Several differences below were recorded *before* that rule. They are listed as open, not defended.

---

## Frame index

| Screen | Light | Dark | Dark in step with light? |
|---|---|---|---|
| Quiz home (Get Started + history card) | `380:14966` ("Document - quiz clicked" is `380:15215`, the reader behind it) | **not found** | — |
| Quiz home, form variant | `380:13604` | `5600:24646` | see Open question 9 |
| Setup | `380:13884` | `5600:24932` | **yes**, identical bindings and strings |
| Generating | `380:14164` | `5600:25218` | **no**, dark still has the old copy |
| Failed (first quiz) | `5624:7642` | `5644:11858` | yes |
| Question | `422:3461` | `5600:25469` | **no**, dark still reads `Question N °1` |
| Wrong answer | `422:4097` | `5600:25740` | **no**, dark still draws `3X Streak 🔥` and `Question N °1` |
| Correct answer | `422:4411` | `5600:26027` | **no**, dark still has `Skip`, the section-heading card and `stroke/sub-300` |
| Results | `380:15464` | `5600:26322` | **no**, dark is the old draft (Accuracy, Skipped, Fill the blanc, percentages) |
| File history, viewing a quiz | `5631:8102` | `5644:15809` | stale in both, see below |

**Screens with no frame at all** (built, so specified from the build and flagged): stalled; run-failed notice over a quiz; open-attempt; opening / "Still loading"; save-failed; review of an answered question; the History row. Listed in their own sections.

**Not built, by ruling:** the congratulation popup `380:15841`; `5644:7297` ("No quizzes yet"); `5631:8102` as a screen (stale). See *CLAUDE.md §Quiz UI piece 4*.

---

## The panel

The panel chrome (header, chip row, levels) is `PANEL-UI.md`'s, not this file's. What the quiz frames draw, and what ruled over it:

- **Header** `Quiz · Document`, with a minimise `remove-01` at the right (every frame). Build: header is `<tool> · <source type>` from `lib/panel-view.ts` (Document, Audio/Video, Record, Link). **The minimise is not built — it is piece 9.** (*PANEL-UI.md*, *CLAUDE.md §The panel has three levels*)
- **Chip row** Quiz · Flashcards · Summary. The old file said a `>` overflow chevron follows; **it is gone** (ruled 7 Oct, chevron hidden on 75 frames). Selected chip = grey ground plus stroke (ruled 7 Oct; frames: Quiz is `bg/soft-200` + `stroke/soft-200`, the others `stroke/soft-200`).
- **A chip opens level 2, always; a generation that completes lands on the result.** Do not merge the two rules. (*CLAUDE.md §Finishing a generation lands on the result*)
- **The ask box is not built and not rendered** on any quiz screen.

---

## 1 · Quiz home (level 2) — `380:14966`

**Frame draws:** title `Generate Quiz`, subtitle `Questions written from this document, each one showing the page it came from.`, a **Get Started** button (`text/white-0` on a dark ground), and a card pinned below: `Quiz History` / `View your previously generated quizzes` (ground `bg/white-0` inside a `bg/weak-50` container).

**Build:** `QuizPanel` with `QUIZ_START_COPY`; the same four strings, verbatim. Get Started opens the setup form, or the open-attempt screen if an attempt is open. The history card appears **only when a previous quiz exists** and opens it (results if taken, the quiz if not). (*CLAUDE.md §Panel, tool screens and icons: rulings* and *§Quiz UI piece 3*)

Strings: all four in the frame. **No gap.**
**Dark:** the dark Get Started frame was not found by id. See Open question 8.

---

## 2 · Setup — `380:13884` / `5600:24932`

**Frame draws (light; dark is identical in strings and bindings):**

- Title `Generate Quiz`, subtitle `Questions written from this document, each one showing the page it came from.` (`text/sub-600`).
- Fields, each with a `red/500` asterisk, on `bg/weak-50`, radius `radius-2xl`, no border:
  `Topics` = `This document` · `How Many Questions?` = `5 Questions` · `Question type` = `Mixed` · `Question level` = four radio pills `Easy` `Medium` `Hard` `Mixed` (Medium selected).
- Button `Generate Quiz`, `text/white-0`.

**Build:** `QuizSetup`. Matches, plus:

- **No Title field** (Sam, 10 Oct; all four setup frames agree). The quiz is named by `quizName`: the source's own title and the short date, e.g. "Measuring Social Impact: A Practical Guide · 12 Oct"; a narrower scope uses the scope's label. The server still requires a title, so the panel derives and sends one. (*CLAUDE.md §Finishing a generation…* and *§The quiz opening state, the quiz's name*)
- **Capacity gates the count.** 5, 10, 15, 20 always listed; those above the document's capacity disabled; **one reason line under the field**, not per option. Below 5 every count is disabled and Generate is disabled, not hidden. Asked on arrival and on every Topics change. (*CLAUDE.md §Quiz UI piece 1*)
- **Topics defaults to "This document"**, then the document's own sections. (Ruled over the old frame's "All documents".)
- **Medium preselected; Mixed default type; 5 default count.**
- **Radio pills** measured 86/108/86/94 against the drawn 87/109/86/95. Build wins (within a pixel, from real text metrics).
- **Replace warning** above Generate when a quiz exists. **Generate sits under the last field, as drawn** (not pinned to the foot).
- **Generate is the `primary` button** (`bg/strong-950`, `text/white-0`), which is what the frame draws. (*CLAUDE.md §The design decides…*, divergence #1 closed.)

**Strings the build adds that the frame does not draw:**

| String | Origin |
|---|---|
| `This document supports N questions` | Sam (5 Oct) |
| `This document is too short for a quiz` | Sam (5 Oct) |
| `Couldn't check how many questions this document supports.` + `Try again` | Sam (5 Oct) |
| `Generating a new quiz replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.` | Sam (5 Oct, reworded 5 Oct) |
| Count options `5 Questions` … `20 Questions` | the frame draws `5 Questions` once; the others follow its pattern |
| Type options `Multiple choice`, `True/false` | **mine, flagged 5 Oct.** Results frame `380:15464` now draws both as badges, so the words are in a frame, but not on the setup frame |
| `Starting…` on the button while the request is in flight | not in this file's earlier text; used for the flashcards form (CLAUDE.md piece 6). **Not checked whether the quiz form shows it** — see Open question 12 |

---

## 3 · Generating — `380:14164` / `5600:25218`

**Frame draws (light):** blob with a three-dot loader, heading `Generating Your Quiz`, subtitle `Writing one question for each part of the document. This keeps going if you leave the page.` (`text/sub-600`), a bar (track `bg/weak-50`, fill `orange/600`), the count `4 of 10 questions written` (`text/sub-600`), a quiet `Cancel` (`text/soft-400`).

**Dark frame is stale:** it still reads `Generating Your Quiz Now ...` and `Please wait as our AI crafts a personalized quiz experience just for you.`, with no count and no Cancel. The build follows the light frame.

**Build:** shared `GeneratingPanel` with `QUIZ_GENERATING_COPY`. Bar = questions written out of questions asked for. Cancel is live from the first frame. The real abort (rows deleted, older quiz restored) is *CLAUDE.md §Quiz UI piece 2*. **Verified by Sam against a real session.**

**Differences with no ruling** (Open questions 4 and 5): bar fill (frame `orange/600`, build `orange-500`); Cancel ink (frame `text/soft-400`, build `text/sub-600`).

### 3a · Stalled — no frame

Adds `This is taking longer than it should. You can wait, or cancel and start again.` under a still-moving count. **Origin: Sam (5 Oct); the frame cannot draw a stall.** Threshold is the server's `RUNNING_WINDOW_MS` (4 minutes), defined once. Verified by Sam in a real session.

---

## 4 · Failed, first quiz — `5624:7642` / `5644:11858`

**Frame draws:** `Quiz didn't generate`, `Something failed on our side — your document is untouched. This usually works on a second try.`, a `Try again` button labelled `text/on-primary`, and a third line `If it keeps failing, the file may be scanned pages rather than text.`

**Build:** the first two lines and the button, verbatim. **The third line is not used** (ruled: written for the summary; for a quiz it cannot be true and would send the reader to fix the wrong thing). Reachable only on a **first** quiz with nothing to fall back on. **Seen by nobody yet.** (*CLAUDE.md §Quiz UI piece 4*)

**Differences:** the frame still draws the third line (the **design** should drop it; the ruling is clear, but the frame has not moved), and labels the button `text/on-primary`, i.e. an orange button, where the build's primary button is `bg/strong-950` per the 7 Oct rule. Open question 3.

### 4a · A replacement failed, an older quiz is readable — no frame

`That didn't work. Your previous quiz is still here.` + `Try again`, as a Notice over the quiz, never a failure screen. **Origin: Sam (5 Oct).** Shown when the failure is witnessed live; cleared when the panel is next opened. Verified by Sam by forcing a real failure.

### 4b · Cancelled — no screen

A cancelled run is the setup form (first quiz) or the History view with the older quiz intact. **No copy.** Never "Quiz didn't generate". Verified by Sam.

---

## 5 · Open attempt — no frame

`You have a quiz in progress` / `You're N questions into this quiz. Starting a new one discards it.` (`question` singular at 1) / `Continue quiz` / `Discard and start new`. **Origin: Sam (5 Oct).** This screen is the warning; no second confirm. Shown before the setup form when an attempt is open, and after a 409 `attempt_in_progress` from another tab. Verified by Sam: right count, both buttons work.

## 6 · Opening / "Still loading" — no frame

After a generation completes, nothing is shown for the moment before the new quiz's questions arrive (no new copy), and the setup form never flashes. After 8 seconds the screen says `Still loading` with `Try again`, which re-asks the server and **never routes to the form**. **Origin: Sam (10 Oct).** (*CLAUDE.md §The quiz opening state*; the identity rule is *§The old result flashed… identity, not presence*.) Verified by Sam in a session: the stale flash is gone; the 8-second fallback has not been seen.

---

## 7 · Question — `422:3461` / `5600:25469`

**Frame draws (light):**

- Streak badge `3X Streak 🔥` over the rail card (`bg/weak-50`).
- Rail: seven steps; answered `orange/500` with a tick, remaining `bg/weak-50` with `text/sub-600` numbers `4`–`7`.
- Heading `Question 1 of 7` (`text/strong-950`), stem `What is the difference between an output and an outcome?` (`text/soft-400`).
- Options (radius `radius-2xl`, border `stroke/soft-200`, text `stroke/strong-950`): `An output is what changes for people` / `An outcome is what changes for people` / `They mean the same thing`.
- `Next Question`, disabled (`text/soft-400`).

**Dark frame is stale:** the heading still reads `Question N °1`.

**Build:** `QuizTaking`, `QuizRail`, `QuizOption`.

- **Streak = the current run, hidden below two** (Sam, 5 Oct). A wrong answer clears it. (*CLAUDE.md §Phase 3 rulings: the quiz*) The frame draws `3X` on a rail that reads ✓✓✓ then numbers, which is consistent.
- Badge ground is `bg/fill-primary` with `text/on-primary`; the frame's pill is `bg/weak-50` (`Streak Container`). Open question 6.
- **Choosing an option reveals the answer at once; the answer is final.** Next is shut until the question has one. Options carry state on border and mark, never on colour alone; ground stays `bg/weak-50`. (*CLAUDE.md §Quiz UI piece 3*)
- Stem ink: build `text/sub-600`, frame `text/soft-400`. Open question 4.
- Option border before answering: the frame draws `stroke/soft-200`; the build draws no visible border until a state applies (`border-transparent`). Open question 7.
- **The rail scrolls sideways**, keeps the current circle in view; each circle has a text name for screen readers.
- Mid-quiz reload resumes at the next unanswered question. Verified by Sam.

**Build strings:** `Progress` (rail label), `Question N: correct` / `Question N: wrong`, `Question N, current` (screen-reader only; **build strings, no frame**).
**Last question:** the button still reads `Next Question` while it finishes the attempt. **No frame, no ruled copy.** Copy gap 1.

---

## 8 · Correct — `422:4411` / `5600:26027`

**Frame draws (light):** chosen option `green/400` border on `state/success/lighter`, a tick; result card on `green/400` / `state/success/lighter`: `Correct Answer` (`green/600`), a page chip `Page 1`, the quoted line `“An output is what you produce — 500 people trained. An outcome is what changes for them.”` (`green/800`), the explanation `An outcome is the change for people, not the thing you produced.` (`green/800`); one button `Next Question`.

**Dark frame is stale:** it still shows `Outputs, outcomes and impact` as the card body (the section heading the ruling replaced), a `Skip` button, and binds `stroke/sub-300` in a place the light does not.

**Build:** `QuizResultCard`, `QuizOption`.

- **Anatomy (ruled 5 Oct):** title, page chip, **every evidence sentence as its own blockquote (3px left rule, curly quotes, strong ink)**, explanation underneath as plain body copy with no rule. The reader can tell the document's words from Grasp's at a glance. The frame draws the quote and the explanation in the same ink; **the build wins on this by ruling**, and the frame should move. Evidence is a list of 1–3 sentences; whitespace is collapsed at display time and the stored text is never normalised.
- **One full-width `Next Question`; `Skip` is dropped** (ruled 5 Oct). The dark frame still draws it.
- **The page chip is the summary's citation control:** it takes the document to the cited page. Verified by Sam.
- `role="status"`, so the result is announced.
- **Colours: the build does not use the frame's.** The frame binds the raw palette (`green/400`, `green/600`, `green/800`) and `state/success/lighter`; the build uses `state/success/base` borders, a derived `state/success/text` for the title, and `bg/weak-50` grounds. Reason on record: `state/*/lighter` inverts to a saturated block in dark. **This is divergence #10 in the table in CLAUDE.md and has no ruling.** Open question 1.

---

## 9 · Wrong — `422:4097` / `5600:25740`

**Frame draws (light):** chosen option `red/300` border on `state/error/lighter`; the right answer `green/400` border; result card on `red/300` / `state/error/lighter`: `Wrong Answer` (`red/400`), `Page 1` chip, the quoted line `“An output is what you produce — 500 people trained. An outcome is what changes for them.”`, an explanation paragraph, and a second paragraph `Impact is the share of that change you can reasonably claim once you account for what would have happened anyway.`; one button `Next Question`. **No streak badge** (the streak just broke), which agrees with the ruling.

**Dark frame is stale:** it still draws `3X Streak 🔥` and `Question N °1`.

**Build:** as section 8, with:

- Chosen-wrong option: solid red border and ✕. **The right answer after a miss is a DASHED green border and a tick** ("this was the answer", not "you picked this"). Frame agrees (dashed was the ruling).
- The rail shows an ✕ circle for that question.
- Same colour difference as section 8. Open question 1.
- The frame's explanation is two paragraphs; the build shows the stored explanation as one `<p>` (whatever the model wrote). Whether a stored explanation can hold two paragraphs was **not checked**. Open question 13.

---

## 10 · Results — `380:15464` / `5600:26322`

**Frame draws (light):**

- Title `Quiz Title`; a `help-circle` icon and `5 Questions`; date `Aug 03, 2025`.
- A stacked bar (segments `orange/500`, `alpha/green/alpha-24`, `bg/weak-50`) with legends `2 wrong` and `3 correct`.
- A stats box on `alpha/orange/alpha-10`, border `orange/200`, with two tiles: `3 of 5` over `correct`, and `60%` over `score` (labels `orange/500`).
- Five question rows on `bg/soft-200` with `stroke/soft-200`: `Question N`, badge `Correct` or `Wrong`, kind badge `Multiple choice` or `True/false`, the stem (`stroke/strong-950`), and the answer line (`text/soft-400`): the chosen answer if correct, or `Correct Answer: …` if wrong.

**Dark frame is the old draft** (`Accuracy`, `Answered`, `Skipped`, `Fill the blanc`, `Question N °1`, percentages 85/20/25/30, `19`/`20`). The build follows the light frame.

**Build:** `QuizResults`. Differences, in the order CLAUDE.md records them, each with its ruling:

- **Title:** the quiz's own derived name, not `Quiz Title` (placeholder).
- **Date:** relative ("2 minutes ago"), as History's is, where the frame draws `Aug 03, 2025`. **Build's choice; no ruling.** Open question 10.
- **`help-circle` not built** (the icon set has no such glyph; icons are never hand-drawn). No ruling needed, but the frame still draws it.
- **Headline = two tiles**, `3 of 5 / correct` and `60% / score`, divider between, in an orange-bordered box on `bg/weak-50`. **Sam took the percentage back on 5 Oct; "Accuracy" stays gone; the word is "score".** Box ground and tile-label ink differ from the frame (`orange/50` tint → does not invert; labels `sub-600` not orange). Open question 2.
- **Bar and legend:** counts only (`3 correct`, `2 wrong`). Build uses `state/error` red and `state/success` green; the frame uses orange and a pale mint. Open question 2.
- **`Skipped`, time, `Fill the blanc`, `Accuracy`, `Back to main feature` are not built** (no Skip exists; time is not recorded; there is no fill-in type). Ruled; the dark frame still draws them.
- **Question rows are buttons with a chevron** (ruled: it opens, and says so) that open the question as answered. The frame draws no chevron.
- **`Take it again` and `New quiz`** are in the build and in no frame. **Sam's rulings** (5 Oct). The design should add them.
- **The frame's Question 3 `Wrong` badge keeps a grey dot left over from Skipped;** the build shows the ✕ every Wrong badge has.
- The congratulation popup `380:15841` is not built (ruled).

Verified by Sam against a real session: 6 of 10 at 60% matched what he answered; reopening a taken quiz opens its results; "Take it again" starts clean.

---

## 11 · Review of an answered question — no frame

The same screen as taking, read-only: every option in its final state, the result card with the quoted evidence and page chip, the rail's circles as buttons. No streak badge. **Next moves on; the last one returns to the results list.** There is no "back to results" control in the middle (it would need words nobody chose). **No copy beyond section 7–9's.** Verified by Sam.

## 12 · Save failed — no frame

`Couldn't save your results.` with `Try again` and **no score**; the attempt stays open. **Origin: Sam (5 Oct).** Layout: centred, a `bg/weak-50` disc with the `alert-01` glyph in `state/error/base` (the rebuilt-from-tokens badge, as the delete confirm uses). Built, not seen in a real session.

## 13 · History row and level 3 — frames stale

`5631:8102` (and its dark `5644:15809`) still draw `Question N °1`, `3X Streak 🔥` over a wrong answer, and no quoted evidence. **Do not build from them.** The row the build shows (`components/SourceHistory.tsx`, `QuizRowBody`) is a card and a button: a bordered white card (`bg/white-0`, `stroke/soft-200`, radius 14), a 36px rounded icon tile (`bg/weak-50`) holding the quiz icon, the word `Quiz` in strong ink with the line below it in `text/sub-600`, and an `arrow-right-02` chevron at the right. Pressing it opens the quiz: its results if it has been taken, the quiz itself if not. (An earlier version was flat, with no chevron, while nothing could be taken. That was replaced in piece 3, and this file wrongly described the old one until now.) The line under `Quiz` is:

| State | String | Origin |
|---|---|---|
| Finished | `Made 4 hours ago · 10 questions` (`question` singular at 1) | pattern of the summary's row; **no frame, no ruled copy** |
| Partial | `Made … · 9 of 10 questions` | same |
| Taken | `… · 6 of 10 correct` | Sam's rulings (5 Oct), `QUIZ_RESULT_COPY.headline` |
| Running | `Writing now` | **build string, no frame, no ruling** |
| Failed | `Stopped before finishing` | **build string, no frame, no ruling** |

The row is the same button in every state, so a quiz that is running or has failed also opens the quiz view, where Cancel and Try again live. "New quiz" is disabled while a run is going and live again once it stalls.

---

## Mobile

No quiz frame exists for mobile. The quiz uses the summary sheet's shape: pressing the other pill swaps what the sheet holds, and the pill is marked while open. **Unverified on a handset**, like all mobile work.

---

## Copy gaps

Screen states with **no copy in any frame**, using words that are Sam's rulings or the build's:

1. **Last question's button** reads `Next Question` though it finishes the attempt.
2. **Stalled**, **run-failed notice**, **open-attempt**, **opening / Still loading**, **save-failed**: all Sam's words, none in a frame.
3. **History row** `Writing now`, `Stopped before finishing`, and the whole `Made … · N questions` line: no frame, no ruling on the words.
4. **Cancel that fails** (network): says nothing, by recorded gap.
5. **Discard that fails**, and **the screen while the finish write is in flight**: no copy exists; not checked what shows.
6. **A start that fails for a reason other than the four with codes** goes to the failure screen with the first-quiz copy, which is untrue when an older quiz exists. Recorded in CLAUDE.md, unresolved.
7. **Screen-reader strings** (`Progress`, `Question N: correct`, `The correct answer`, `Correct`, `Wrong`): build strings.
8. **`Starting…`** on Generate: see Open question 12.
9. **A malformed question** is dropped and the rail shows the quiz one short. No copy.

---

## Open questions for Sam

Nothing here was resolved. Each states the two sides and what is on record.

1. **Answer-state colours (divergence #10).** Frames bind the raw palette (`red/300`, `red/400`, `green/400`, `green/600`, `green/800`) and `state/*/lighter` for option fills and the result card. The build uses `state/*/base` borders and marks on `bg/weak-50`, because `lighter` inverts to a saturated block in dark. Under the 7 Oct rule one side moves. Which?
2. **Results colours (divergences #11, #12, #13).** Frame: stats box `alpha/orange/alpha-10` + `orange/200`, tile labels `orange/500`, bar `orange/500` and `alpha/green/alpha-24`. Build: `bg/weak-50` + orange border, labels `sub-600`, bar red and green. Same question.
3. **Failure frame.** It draws the third line the ruling dropped, and an orange (`text/on-primary`) Try again where the 7 Oct rule makes the action button `bg/strong-950`. Both are the frame lagging a ruling. Confirm the design moves.
4. **Soft-400 ink.** Frame draws the question stem and `Cancel` in `text/soft-400`; the build uses `text/sub-600` for both. Contrast on record for soft-400 on these grounds is under AA (2.63:1 measured elsewhere). Not ruled for these two items; the 7 Oct subtitle/count ruling covers subtitles and counts only.
5. **Progress bar fill.** Frame `orange/600`; build `orange-500`.
6. **Streak badge and answered circles (divergence #18).** Frame: badge on `bg/weak-50`, circles `orange/500`. Build: badge `bg/fill-primary` + `text/on-primary`, circles `fill/primary`. The table lists it open.
7. **Unanswered option border.** Frame `stroke/soft-200` (about 1.04:1 on light, so effectively invisible); build has none. Not ruled.
8. **Dark Get Started frame.** Not found by id. Is there one? The light frame is `380:14966`. Separately, `380:13604`, which CLAUDE.md calls the quiz start screen, draws a form with `Select` placeholders in both themes, not Get Started. Which is the frame of record?
9. **Dark frames behind the light ones.** Generating, question, correct, wrong and results in dark all carry superseded copy (list in the Frame index). The build follows the light frames. Is a dark sync pending, or are the dark frames to be treated as drafts?
10. **Results date.** Build is relative; frame draws `Aug 03, 2025`. A build choice with no ruling.
11. **CLAUDE.md says there is no `QUIZ-UI.md`.** The file exists (added `7845982`, 5 Oct) and was five frames short. Once this is approved, that line in CLAUDE.md should change in the same commit. Say if you want that.
12. **`Starting…` on the quiz's Generate.** The flashcards form shows it while the request is in flight (CLAUDE.md piece 6). I did not verify the quiz form does. If it does not, a disabled button with no word is how a second press happens.
13. **Two-paragraph explanation.** The wrong frame draws two paragraphs. Whether a stored explanation can carry a paragraph break, and whether the build should preserve it, was not checked.
14. **Frames to correct at your end, if you agree:** the quote/explanation ink (build wins by ruling); `Take it again` and `New quiz` on results; the chevron on result rows; the third failure line; `Skip`, the section-heading card and `3X Streak` in the dark frames; `Question N °1` in dark.

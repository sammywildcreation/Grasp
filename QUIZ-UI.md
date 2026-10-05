# Quiz UI — transcribed from the frames

**Source of truth:** Figma `wPNvQdnmloIjURczoFkr4r`, Light Theme page `50:4301`, section *Document & Text*.

Pull each frame before building it. This file is what's drawn plus the rulings on where the drawing is wrong. **The frame wins over this file, except where this file says a frame is being changed — those changes will be made in Figma before the UI is built.**

Frames covered here: `380:13884` (setup), `380:14164` (generating), `422:3461` (question), `422:4411` (correct), `422:4097` (wrong).

Not covered yet: results `380:15464`, congratulation `380:15841`, failure `5624:7642`, history `5644:7297` / `5631:8102`. Those come after the run works.

---

## The panel

All five frames share the same right-hand panel. The document and the reader chrome are unchanged underneath.

- Panel header: **`Quiz · Document`** on the left, a **minimise (–)** on the right.
- Below it, the activity chip row: **Quiz · Flashcards · Summary**, then a **`>`** overflow chevron. The active chip has a filled ground; the others are outlined.
- Everything below that is the quiz view.

The chip row is already built for the summary. Reuse it, don't rebuild it.

---

## 1 · Setup — `380:13884`

Title **Generate Quiz AI**, subtitle *"Unlock rapid quiz creation with AI. Effortlessly generate engaging quizzes tailored to your needs."*

Five fields, each labelled with a red required asterisk, stacked, full width:

| Field | Control | Drawn value |
|---|---|---|
| Topics | select | `All documents` |
| Titles | text input | placeholder `Titles of quiz` |
| How Many Questions? | select | `5 Questions` |
| Questions Type | select | `Mixed` |
| Questions Level | 4 radio pills in a row | Easy / **Medium** / Hard / Mixed |

**Generate Quiz** — full width, dark fill, pinned to the bottom of the panel with the field stack scrolling above it.

### Changes I'm making to this frame

1. **Labels.** `Titles` → **Title**. `Questions Type` → **Question type**. `Questions Level` → **Question level**. One quiz, one title.
2. **The question-count select must reflect capacity.** The free `capacity` call runs when the panel opens, and again whenever Topics changes. Counts above what the document supports are shown disabled, with the reason as **one line under the field** — not repeated beside each disabled count, which is noise. If capacity is below 5, every count is disabled, the "too short" line shows, and **Generate is disabled rather than hidden**: a disabled control that says why is clearer than a control that vanishes.
3. **Topics defaults to this document, not All documents.** The panel is opened from inside a source. Defaulting to every document is how someone generates a quiz on the wrong thing and doesn't notice.

Nothing else changes here.

### Where the build is right and the frame is wrong (6 Oct)

These were found while building piece 1 and are accepted. **The build is correct; the frame still needs correcting to match** — until it does, these four lines are the source of truth for them.

- **Field ground:** the weak-grey ground of the existing text input, *not* the frame's white with a hairline border. That hairline measures about 1.2:1 against white, which is not a visible edge — it's a border that exists only in the design file.
- **Subtitle ink:** `text/sub-600`, not the frame's soft grey. Same reason the reading frames were rebound.
- **Question type options:** "Multiple choice", "True/false", "Mixed". The frame draws only "Mixed"; these are the two kinds the generator actually produces.
- **Radio widths:** 86 / 108 / 86 / 94 against the drawn 87 / 109 / 86 / 95. Within a pixel, from real text metrics. The build wins.

---

## 2 · Generating — `380:14164`

As drawn: a centred orange gradient blob with three white dots, **Generating Your Quiz Now …**, the subtitle *"Please wait as our AI crafts a personalized quiz experience just for you."*, and an **empty grey bar** underneath. No count, no phase, no cancel.

**This is the exact shape that cost us a week on the summary.** An indeterminate bar with no numbers is why seven generations got started on one document. **These changes are now made in the frame** — build what's drawn:

1. **The bar carries real progress** — questions written out of questions requested. It is the one number the server already knows.
2. **A line of live text under the bar**, from the same phase-copy map as the summary. The subtitle moves above the bar and stops pretending to be status.
3. **Cancel**, as a quiet text button below the bar. A run that can't be stopped gets reloaded, and a reload is how the duplicate runs started.

The blob stays. The heading is now **Generating Your Quiz** — the trailing "Now …" is gone, because an ellipsis is a promise that something is happening and the count is the honest version of that.

**Done in Figma, 5 Oct.** New nodes: `5898:7756` (progress count), `5898:7757` (Cancel).

---

## 3 · Question — `422:3461`

**Streak badge** — orange pill, `3X Streak 🔥`, sitting on the top edge of the rail card and overlapping it.

**Progress rail** — one circle per question in a light card. Answered circles are orange with a white tick and joined by an orange line; remaining circles are grey outlines showing their number. Seven drawn for a seven-question quiz.

**Question heading** — drawn as `Question N °1`. That's a typo; it becomes **`Question 1 of 7`**, which also gives the count a second home if the rail is scrolled.

**Question text** — one line or two, in the soft/grey ink, directly under the heading.

**Options** — full-width white cards, bordered, rounded, stacked with a gap. Three drawn. Four for multiple choice, two for true/false.

**Next Question** — full width, bottom, **disabled until an option is chosen**. Drawn in its disabled state.

---

## 4 · Correct — `422:4411`

- The chosen option gets a **green tint fill, green border, and a green tick** at its right edge.
- A **result card** below the options: green ground and border, title **Correct Answer**, and a **`Page 1` chip** top-right with a page icon.
- Footer: **two** buttons — `Skip` (outlined) and `Next` (dark).

## 5 · Wrong — `422:4097`

- The chosen option: **red tint, red border, red ✕**.
- The correct option: **green dashed border, green tick** — dashed, so it reads as "this was the answer" rather than "you picked this".
- The rail shows an **✕ circle** for that question instead of a tick.
- Result card: red ground and border, title **Wrong Answer**, **`Page 1` chip**, two paragraphs of explanation.
- Footer: **one** full-width dark `Next Question`.

### Three things wrong across these two frames — all three now fixed in Figma (5 Oct)

1. **The footers don't match.** Correct has `Skip` + `Next`; wrong has one `Next Question`. Same moment, same panel, different controls. It becomes **one full-width `Next Question`** in both. `Skip` belongs before an answer is given, not after one is graded — and there's no Skip on the unanswered frame, so it has no home. Dropping it.
2. **The two cards show different things.** Correct shows the section heading (`Outputs, outcomes and impact`); wrong shows an explanation. Both get the same anatomy:
   - the page chip,
   - **the evidence sentence, verbatim**, as the quoted line,
   - the explanation underneath.

   The heading alone is not checkable, and checkable is the whole product. We already store the evidence sentence — put it on screen.
3. **The streak badge still reads `3X Streak 🔥` on the wrong-answer frame.** The streak just broke. It clears to nothing on a wrong answer, and the badge is hidden rather than showing `0X`.

**The page chip is a link.** Tapping it jumps the document to that page, exactly as the summary's citations do. Same component, same behaviour — don't build a second one.

**One thing the frame doesn't show, and the build must:** the quoted evidence and the explanation are drawn in the same ink at the same size, so they read as two equal paragraphs. In the build the quote is visually distinct — a left rule, or a lighter weight — because the reader has to be able to tell at a glance which words came from the document and which are Grasp's. That distinction is the product.

**Evidence is a list of 1 to 3 sentences**, as of the 5 Oct schema change. The card shows all of them, each as its own quoted line. Whitespace is collapsed at display time; what's stored keeps the document's own line breaks and must not be normalised.

---

## Build order for the UI

1. Setup form, with the capacity call wired before the generate button is live.
2. Generating state, with the real progress bar.
3. Question, rail, streak, Next gating.
4. Correct and wrong, with the shared result-card anatomy and the linked page chip.

Results, congratulation, failure and history come after a quiz can be taken end to end.

---

## Ground rule, again

Build from the frames. Where this file says a frame is changing, wait for the change rather than building what the file describes — I'll confirm each edit in Figma before that part of the UI is built.

# Summary — screens and rules

**Source of truth:** Figma section **"Summary"**, Light Theme `50:4301` and Dark Mode `417:9637`. Every frame carries a note above it on the canvas.

Read `PANEL-UI.md` first — the panel levels, the header rule and the chip row apply here unchanged.

---

## The eight screens

| # | Frame | What it is |
|---|---|---|
| 01 | Source ready — pick a tool | Level 1 welcome. Tapping Summary goes to 02. |
| 02 | Summary — first time | No summary yet. → *Get Started* |
| 03 | Writing the summary | Generating. Cancel live throughout. |
| 04 | Summary ready | The finished summary, plus the ask box at the foot. |
| 05 | Summary — after a question | A question answered, under the summary. |
| 06 | Summary home — already made | Same as 02, plus the *Summary History* row. |
| 07 | File history — panel | Shared with the other tools. |
| 08 | File history — nothing yet | Shared with the other tools. |

---

## The rules

**There is no setup form.** Get Started begins generating straight away. A summary has nothing to configure — no count, no type, no level. This is the one tool where the chip-to-result path has three screens instead of five.

**Cancel leaves the previous summary intact**, same as quiz and flashcards.

**Every point in the summary links back to the page it came from.** That is what the subtitle promises and what the citations deliver.

**Regenerating replaces the last summary.** Summary keeps the "only the latest is kept" rule. Flashcards are the only exception to it.

---

## The ask box — Summary only

The box at the foot of screens 04 and 05 asks questions about the **source**, not about the summary. Answers come from the document.

- **It belongs to Summary alone.** Not Quiz, not Flashcards, not the history views. The welcome panel has its own, for the same reason it has chips — "ask, or pick a tool".
- **Answers appear under the summary**, as a thread you scroll. They do not replace the summary and do not take over the panel.
- **The thread lives as long as the summary does.** Generating a new summary throws the questions away with it. Only the latest summary is kept, so only its thread is.
- **No date dividers.** Removed — a thread tied to one summary doesn't span days worth marking.
- **The word "MCP" never reaches a screen.** To the user this is asking a question about their document.

The summary's toolbar above the thread — edit, copy, *Analyze for insights* — is as drawn. Leave it alone.

---

## Copy fixed on 7 Oct

Four errors, all inherited from the quiz section:

1. Screen 06's header read `Quiz · Document` on a Summary screen → **`Summary · Document`**
2. The subtitle read *"Summary drafted from this document, each one showing the page it came from"* — "each one" is left over from questions and cards; there is one summary → **"A summary of this document, with every point linked back to the page it came from."**
3. The same line began lowercase on screen 06.
4. The history panel read *"This is the quiz made from this document"* under the Summary chip. That line follows the selected chip.

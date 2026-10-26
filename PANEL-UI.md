# The right-hand panel — structure and navigation

**Source of truth:** Figma `wPNvQdnmloIjURczoFkr4r`, Light Theme `50:4301`, Dark Mode `417:9637`.
**Written 7 Oct**, after Sam walked through quiz, flashcards and summary end to end and rearranged all three sections into left-to-right flows.

This file is about *what screen shows when*, and what the header says. The tools' own screens are in `QUIZ-UI.md`, `FLASHCARDS-UI.md` and `SUMMARY-UI.md`.

---

## Standing rule on colour and style

**The Figma design decides every colour and every style. The build matches it. Where the two disagree, the build changes.**

For buttons: **New source is orange. Every other action button is black** (`bg/strong-950`, which inverts to a light button with dark ink in dark mode — that inversion is drawn deliberately, so build it as the tokens resolve).

This replaces the pattern of "the design draws X but we build Y because of a reason agreed in chat". There are no such exceptions. If something in the design looks wrong, say so and the design changes.

---

## The panel has three levels

```
  LEVEL 1   Welcome        "Good to see you. What should we work on?"
     │      header: Document | Audio/Video | Record
     │      chips: Quiz · Flashcards · Summary     + the ask box
     │
     │  tap a chip
     ▼
  LEVEL 2   Tool home      the blob, the tool's headline, its primary action
     │      header: Quiz · Document | Flashcards · Document | Summary · Record
     │      foot: that tool's history row, when there is something to show
     │
     │  tap the history row
     ▼
  LEVEL 3   File history   what has been made from this source
            header: History · Document
```

**Level 1 is what a source opens on.** Not history. Frames: `5590:13604` (Document), `393:5550` (Audio/Video), `391:22437` (Record).

**Level 2 is what a chip opens on — always.** Even when that tool already has a finished result. The result is reached through the history row, never by jumping straight to it.

---

## The header rule

`<tool> · <source type>`, or just `<source type>` before a tool is chosen.

| Where | Header |
|---|---|
| Welcome, document | `Document` |
| Welcome, audio or video | `Audio/Video` |
| Welcome, recording | `Record` |
| Any quiz screen | `Quiz · Document` |
| Any flashcard screen | `Flashcards · Document` |
| Summary of a recording | `Summary · Record` |
| File history | `History · Document` |

The source half comes from what was picked on the new-source screen and never changes. The tool half appears when a tool is picked.

> **Correction to an earlier draft of this file:** it claimed `History · Document` appears nowhere in the design. That was wrong — it is the header on both file-history frames. The build's mistake was never the header string; it was showing the history screen *first* instead of two taps in.

---

## Navigation

- **A chip always goes to that tool's level 2**, from anywhere — mid-quiz, mid-review, from a history view. That rule governs NAVIGATION.
- **A generation that completes lands on the RESULT** (Sam, 10 Oct 2026): the finished quiz, the finished summary, the deck. Finishing is not navigation: it is the end of an action the reader started and sat through, so it lands on what they made, never on a history list to go and find it in.

  **These are two different rules and each must stay as written. Do not "fix" one into the other.** Chip tapped -> level 2, unchanged. Generation completes -> the finished result. (Flashcards already landed on the deck; the quiz landed on History until 10 Oct; the summary lands on its result because Get Started opens it as it writes.) A CANCEL is not a completion and still returns to History with the older result intact (verified in a real session).
- **There is no "← History" back button on the tool screens.** Remove it. The chips are the navigation.
- The back control **inside a viewed past activity**, returning to the history list, stays. That one is locked and is a different control.
- The **minimise (–)** in the header is still unbuilt. It is its own piece, numbered 9 in CLAUDE.md.

---

## History

**Entry is per tool.** The row at the foot of level 2 is labelled for its tool — `Quiz History`, `Summary History` — and appears only when that tool has something to show.

**Flashcards no longer carry a history row.** Once a deck persists and "View all cards in full" lists everything in it, a flashcard history could only show decks that had been destroyed. The panel-level history keeps its Flashcards entry.

**The history panel is one screen.** The chips at the top switch which tool's history is shown, **in place** — nothing navigates away. A tool with nothing made shows *"Nothing made from this yet"* in the same screen, with START SOMETHING NEW beneath it.

Copy on that screen: **"This is the \<tool\> made from this document. Making a new one replaces the last."** It follows the selected chip.

Frames: `5972:14048` / `5972:14335` (quiz flow), `6012:9520` / `6012:9807` (summary flow). **These are the same two screens drawn once per section so each flow reads end to end — build one, not six.** Same for the welcome panel.

---

## The ask input

Only two places carry *"Ask anything about this source…"*:

1. The **welcome** panel — the point of level 1 is "ask, or pick a tool".
2. **Summary**, where answers land under the summary as a thread.

Not on Quiz. Not on Flashcards. Not on any history view.

Everything stripped from that input stays stripped: no attachment icon, no Quick, no Beta, no dropdown, no microphone. Send only.

**The word "MCP" never appears in the product.** To the user it is asking a question about their document.

---

## Chip row

Three chips — Quiz · Flashcards · Summary — and **no overflow chevron**; it is hidden on 75 frames across both themes. Search and Videos stay hidden.

The **selected chip has a background and a stroke**; unselected chips carry the stroke only. The fill is the difference. Grey, not orange — the orange version was withdrawn.

---

## What the build does wrong today

Checked against Sam's session, 7 Oct:

1. Opens a source on a **combined history list** instead of the welcome panel.
2. Header reads **`History · Document`** on every panel screen.
3. The tool screens carry a **`← History`** back button.
4. History has no per-tool entry.

One fault with four faces: the panel was built with history as its home screen.

---

## Build order

1. Level 1 welcome panel as the default for every source type, with the right header.
2. Level 2 for all three tools, each with its own entry row.
3. The file-history panel, reached only from a history row, chips switching in place.
4. Remove the `← History` button.

None of this changes generation, scoring or any tool's own screens. It is routing and chrome.

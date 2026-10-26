# Flashcards — how it should work

**Source of truth:** Figma section **"Flashcards — how it should work"**, Light Theme `50:4301` and Dark Mode `417:9637`. Every frame carries a note above it on the canvas.

**This file replaces every earlier version.** The old Flash Card sections are in the Trash page, renamed `RETIRED 7 Oct`. Do not build from them.

---

## What changed, and why

The old design was a flashcard-shaped quiz. Three things gave it away:

1. **"Again" didn't come back.** The four rating buttons recorded a value and moved on, so they were decoration.
2. **"Card 1 of 7" with a progress rail** said the session had a fixed end. A review queue doesn't.
3. **Regenerating wiped the deck.** Spaced repetition only pays off across weeks; a deck that resets is never due.

The design's own copy already asked for the fix — the history row read *"24 cards · last practised yesterday · 6 still shaky"*, which only means something if the deck remembers.

**This changes a locked rule: "only the latest activity of each kind is kept" no longer applies to flashcards.** Quizzes and summaries keep it.

**What "persists" means, precisely — corrected 7 Oct.** An earlier draft said the deck "accumulates". It does not. Cards are never added to an existing deck, because no screen offers that: *Make new cards* replaces. What persists is **each card's review state** — its due date, its interval, how many times it has been remembered — across sessions, days and weeks. That is the thing the old design threw away and the thing that makes spaced repetition work.

Generating is therefore **replace-only**. If an "add cards to this deck" entry is ever designed, the duplicate-filter rule comes back with it; until then it has nothing to guard.

---

## The model, in one paragraph

A card asks one thing from the source. You try to recall it, then check. You either say **you got it** — and the card goes further away, the gap growing each time — or you say **bring it back**, and pick how soon. A card you bring back returns before the session ends. Nothing is scored, and nothing expires: a card due yesterday is still due today.

---

## The twelve screens

| # | Frame | What it is |
|---|---|---|
| 01 | Source ready — pick a tool | Level 1 welcome. Tapping Flashcards goes to 02. |
| 02 | Flashcards — first time | No deck. Explains the mechanic before asking for anything. → *Make my first cards* |
| 03 | Make your cards — setup | Two fields: Topics, How Many Cards. → Generate |
| 04 | Writing your cards | Real count, Cancel live from the first second. |
| 05 | Deck ready — first run | Shown once. "10 cards ready" + how the timing works. → *Start review* |
| 06 | Card front — recall | The question alone. → *Show answer* |
| 07 | Card back — grade and continue | The answer, its page, its explanation, and the two decisions. |
| 08 | Card comes back | A card you asked to see again, returning later in the session. |
| 09 | Session done | Reviewed · Came back · Due tomorrow · In deck. No score. |
| 10 | Deck home — cards due | Returning with a deck. Only what's due, plus deck shape. |
| 11 | Deck home — all caught up | Nothing due. → *Review early* |
| 12 | All cards in full | The whole deck, read-only. |

---

## The rules the frames can't show

**The counter is cards still owed in THIS SESSION, including the one on screen.**
`10 cards left` → press *Got it* → `9 cards left`.

- Bring it back in **1 min** or **10 min** → the count **stays** where it is. The card re-enters the queue and returns before the session ends.
- Bring it back in **1 day** or **2 days** → the count **drops**, like Got it. The card is settled for today; it just comes back sooner than Got it would have sent it.

**It never goes up.** The earlier draft said every brought-back card returns before the session ends — only the minute-scale ones do. A day-scale delay is still "bring it back", just not today.

**There is no separate Next button.** Every path on screen 07 advances:
- **Got it — next card** (full width, primary) — schedules the card further out and moves on.
- **Not quite? Bring it back in:** `1 min · 10 min · 1 day · 2 days` (outlined, secondary) — schedules it sooner and moves on.

Those timings are the *first* intervals for a card. **They grow each time the card is remembered** — that is why "2 days" is not a ceiling. The exact numbers are tunable; nothing depends on them.

**Nothing expires.** Overdue cards wait. Someone away for a month returns to a bigger pile, not a reset deck. When the pile is large, one line so it doesn't read as punishment: *"Some of these have been waiting a while. Do what you can."*

**Cards are read-only.** Every card stays tied to the page it came from, and that link is the product's one promise. Letting someone rewrite a card while keeping its page reference breaks it quietly. If a card is wrong the honest action is to remove it, not rewrite it. The row icon is a **view** icon — never a pencil, never a bin.

**Generating again is an explicit choice.** "Make new cards" carries its consequence in the row: *"Replaces the cards you have now."* No silent wipe.

**The deck belongs to the source.** A different document gets its own deck.

**No flashcard history row.** See `PANEL-UI.md`.

---

## Deck-home rows

Two rows at the foot of screens 10 and 11, grouped together:

- **View all cards in full** — *"Question, answer, source page and when it comes back"*
- **Make new cards** — *"Replaces the cards you have now"*

---

## Copy that does the teaching

| Screen | Line |
|---|---|
| 02 | "Grasp turns this document into cards. Each one asks you something; you try to remember it, then check. Tell Grasp how you did, and it brings the hard ones back sooner. Five minutes a day is enough." |
| 05 | "Try to answer each card before you check it. Getting one wrong is fine — that is how Grasp learns which cards to bring back." |
| 06 | "Try to answer, then check" |
| 08 | "You said Again, so here it is — try once more" |
| 09 | "You reviewed 10 cards, and 2 came back during the session. Six are due tomorrow — come back then and they will be waiting." |
| 12 | "Every card in this deck, in full. Read-only — each card stays tied to the page it came from." |

State badges are neutral — grey ground, soft border, no coloured mark. **Cleared**, **Tomorrow**, **In 2 days**, **Not seen yet** are states, not results.

---

## What the build needs that it doesn't have

- A **due date and interval per card**, and a deck that persists.
- A **session queue** where bringing a card back re-queues it.
- "Only the latest is kept" **switched off for flashcards**.
- Deck counts for the home screen: new / learning / known.

Generation itself is unchanged and already works.

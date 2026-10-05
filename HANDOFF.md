# Handoff

Current as of 3 Oct 2026, branch `phase-1-foundation`, head `c4fbdd8`. Tree clean
apart from an untracked `.claude/skills/` (the handoff skill, not part of the
product). **Read `CLAUDE.md` first** — it holds every locked product decision, the
token traps and the reasoning behind past calls. This file is the short version.

## What this is

Grasp turns a source you already have — PDF, audio/video, pasted link, or a
recording — into a summary, quiz and flashcards, each citing its page or
timestamp. Built and designed by Samuel Balogun (Lagos). The Figma file
(`wPNvQdnmloIjURczoFkr4r`; Light `50:4301`, Dark `417:9637`, Mobile `5718:3730`) is
the specification. Stack: Next.js 16 (App Router), TypeScript, Tailwind 4
(CSS-first), Supabase, AssemblyAI, Claude, Vercel `lhr1`.

The reader is finished: read aloud (4a, 4b, 4c), the PDF text-layer scale fix, the
Document-view word mark (`3677d91`) and the reading status pill (`c4fbdd8`) are all
committed. Phase 3 has not started.

## How we work

- **Frame before prose.** Open the Figma node and measure it. Briefs, including
  the user's, have been wrong in specifics every time they were checked.
- **Report before applying.** Diagnose, measure, state cause and proposal, wait
  for a ruling. Sam rules; you build. "Commit" is a separate instruction — do not
  commit unasked.
- **Diagnose before fixing; rule candidates out by measurement.** Three plausible
  causes of the PDF paint bug were each wrong; the real one (an undefined CSS
  variable) was found by measuring boxes against canvas ink.
- **Prove a test goes red.** Revert the fix, watch it fail. Several tests stayed
  green with the guard removed until rewritten.
- **Measure, never estimate** — contrast, widths, offsets. Quote numbers. Look at
  a rendered result when Sam asks to see it; computing tokens is not seeing.
- **Never assert something about the reader's document without evidence.**
- **Build the idea you want to kill, if it is cheap.**
- Where a frame contradicts a locked decision, `CLAUDE.md` wins; where it
  contradicts AA, say so, measure it, ask. Record decisions in `CLAUDE.md` the
  same session.
- **When Sam confirms something works, record it as verified here immediately.**
- Commands: `npm test` (not `node --test` directly — it needs the loader);
  `npm run verify` needs no server; `npm run check:overflow` needs :3000 and is
  outside verify on purpose.

## State

**Verified**
- Phase 1 auth end to end, live. RLS on all 11 tables.
- Delete cascade against the **live** database (`supabase/diagnostics/prove-delete-cascade.sql`). Outline migration applied.
- Read aloud 4a, 4b, 4c with real audio (Sam): Read from here, Read selection, mid-flow restart, "Copied" toast.
- Document view with a real PDF (Sam): selection, reading band, search. Copy from the PDF text layer (Sam pasted it).
- Word mark in Document view (`3677d91`): 29/29 words marked against 0/29 without; ≤3.3px of ink at 100%, 7.2px at 200%.
- Status pill, driven in the style guide against a stub engine: light and dark, desktop and 390. Same offset from the pane at the top, middle and bottom of the scroll. Dark rendered and looked at: `#101010` on `#18181b`, faint but visible edge.
- 218 tests; `tsc`, `eslint`, production build, `check:overflow` clean. Every test added was proved red.

**Built, unverified**
- Status pill on a real PDF, with a real voice, on a handset. Not drawn for mobile; built there anyway.
- All mobile work, never on a handset. Sharpest risk: below 1024px the nav drawer is the only route to sign-out.
- 4c on a handset (OS selection handles compete with the menu).
- `.endOfContent` port for Safari and older Chromium: no such engine here. Off in Chromium 148+ and Firefox on purpose.
- Forced-colors mode on the text layer.

**Planned**: Phase 3 (quiz, flashcards, the composer; "Ask about this" returns to the selection menu), recording and transcription, links, settings/share/subscription.

## Decisions

- **Pill pinned top-left of the pane, under the chrome, always visible** (Sam), because it is status, not an annotation — one that moves or hides is not glanceable. It is `sticky` in the pane, told the position by the speaker alone, so it cannot vanish for want of a sentence on screen. It floats over text scrolling under it; it never covers the followed sentence.
- **Follow mode keeps the sentence 44px below the chrome** (`STATUS_PILL_ROOM`), independent of the pill.
- **Pill type is `onest-medium-xs-1` (12/16)**; the frame's 12.5/17 is not a ramp step and none was added.
- **`SpeechState.fromSelection` = whether `speak` was given a `from`**, not its value, because "Read from here" on the first sentence is still from a selection. Mute keeps it; scrub, stop and a whole-document read clear it.
- **Selection menu inverts against the page** (`bg/strong-950` + `text/white-0`), because it matches the toast and passes contrast. Intended, not a bug.
- **"Ask about this" dropped, not disabled**; it belongs to the Phase 3 composer.
- **Selection is placed by re-finding its two ends by words, never by carrying an offset**, because rendered and stored text disagree. Null rather than guess; never a lone-word needle.
- **`fill/primary` and 14/20 on the menu's lead item**, because `orange/500` is 3.16:1 with white.
- **No Custom-Highlight-API selection painter**; it painted the same wrong boxes.
- **Read-aloud bar: follow `409:5567`** (446 drawn, 449 built).
- **Prior rulings still bind** (reasons in `CLAUDE.md`): `fill/primary`/`fill/error` are semantic; delete confirm composed from what exists; Library is a list; no storage meter; index never falls back to a page list; sheet heights tap-driven; pricing not invented.

## Traps

- **pdf.js text layer needs `--total-scale-factor`; the extracted CSS does not define it.** Undefined → every span 16px, every highlight wrong, nothing errors. `setTextLayerScale` sets it; `lib/pdf-text-layer.test.mjs` guards it. After a pdfjs upgrade grep the extracted CSS for `var(--`.
- **pdf.js emits `<br role="presentation">` per line end, not a text node**, so words weld across lines. `collectText` returns `breaks`; `text`/`nodes`/`lengths` must stay byte-identical because search, the index and `SelectionMenu` key off them.
- **A hidden Browser pane does not run `requestAnimationFrame`**: text layers never render, read aloud never speaks. Navigate, take a screenshot, then drive it in one go; it re-hides between turns.
- **`left_click_drag` is an instant jump**; it cannot reproduce a real selection path. Zoom with a region is not supported either.
- **A heading landing measured right after a hot reload can read the page-top fallback** (text layer not mounted). Wait before measuring.
- **The speaker is one module store; every highlighter hears it.** The style guide renders two documents, so a window event from one's "nothing here" cancelled the other's pill. Scope by pane or element, and note both style-guide readers show a pill at once.
- **`position: fixed` under a transformed ancestor** is offset by that ancestor's corner (style-guide frames have one). Prefer `sticky`, or measure where it landed.
- **Dark tokens:** `orange/50` does not invert; `state/*/lighter` inverts to full strength; ink used as a surface inverts; `bg/white-0` dark is `#18181b`. Resolve the dark value before believing a fix.
- **A control can be present, wired and still invisible** (`more-01` read as a drag handle). Automated checks cannot see it.
- **A fixture that cannot fail is not a fixture.**
- **`::highlight()` build warnings are fine.** Do not delete the rules.

## Open

1. **Figma, three remaining (Sam has them):** index menu `409:5831` needs the outline-vs-headings label; selection menu draws 13/18 and `orange/500` (built 14/20, `fill/primary`); stale 385 bar in `5635:7234` / `5644:16479`.
2. **Auth header language picker:** ship inert or wait? No i18n exists.
3. **Mobile on a handset.** Start with whether the nav drawer opens.
4. **"Copied" toast placement** (bottom-centre, 2s) is the build's guess; Sam used it without objecting.

Supabase settings the code depends on, in `supabase/README.md`: Confirm-signup template on `{{ .Token }}`, OTP expiry `600`, Email OTP Length `6`.

## Next

Ask Sam which Phase 3 piece first: quiz, flashcards, or the composer. Nothing else is blocking.

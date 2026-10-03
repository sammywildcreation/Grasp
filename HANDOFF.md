# Handoff

Current as of 3 Oct 2026, branch `phase-1-foundation`, head `3677d91`. Tree clean
apart from an untracked `.claude/skills/` (the handoff skill, not part of the
product). **Read `CLAUDE.md` first** — it holds every locked product decision, the
token traps and the reasoning behind past calls. This file is the short version of
where the work stands.

## What this is

Grasp turns a source you already have — PDF, audio/video, pasted link, or a
recording — into a summary, quiz and flashcards, each citing its page or
timestamp. Built and designed by Samuel Balogun (Lagos). The Figma file
(`wPNvQdnmloIjURczoFkr4r`; Light `50:4301`, Dark `417:9637`, Mobile `5718:3730`) is
the specification. Stack: Next.js 16 (App Router), TypeScript, Tailwind 4
(CSS-first), Supabase, AssemblyAI, Claude, Vercel `lhr1`.

Reader is feature-complete for read aloud (4a, 4b, 4c), verified by Sam with real
audio and a real PDF. The PDF text layer's scale is fixed, and the Document-view
word mark (words welded across `<br>` line ends) is fixed, measured and
committed. The reading status pill is built, pinned top-left of the pane, and committed.

## How we work

- **Frame before prose.** Open the Figma node and measure it. Briefs, including
  the user's, have been wrong in specifics every time they were checked.
- **Report before applying.** Diagnose, measure, state cause and proposal, wait
  for a ruling. Sam rules; you build. "Commit" is a separate instruction — do not
  commit unasked.
- **Diagnose before fixing, and rule candidates out by measurement.** Three
  plausible causes of the PDF paint bug were each wrong; the real one (an
  undefined CSS variable) was found by measuring boxes against canvas ink.
- **Prove a test goes red.** Revert the fix, watch it fail. Several tests here
  stayed green with the guard removed until rewritten.
- **Measure, never estimate** — contrast ratios, widths, offsets. Quote numbers.
- **Never assert something about the reader's document without evidence.**
- **Build the idea you want to kill, if it is cheap.** The Highlight-API
  selection painter was built as a throwaway and drew the same wrong boxes.
- Where a frame contradicts a locked decision, `CLAUDE.md` wins; where it
  contradicts AA, say so, measure it, ask. Record decisions in `CLAUDE.md` the
  same session.
- **When Sam confirms something works, record it as verified in this file
  immediately**, not at the next handoff.
- Commands: `npm run verify` (no server needed); `npm run check:overflow` needs
  :3000 and is deliberately outside verify. Build beside the dev server with
  `NEXT_DIST_DIR=.next-prod npx next build`.

## State

**Verified**
- Phase 1 auth end to end, live (22 Sep). RLS on all 11 tables.
- Delete cascade against the **live** database (`supabase/diagnostics/prove-delete-cascade.sql`, all PASS). Outline migration applied; source pages load.
- Read aloud 4a and 4b with real audio (Sam), in Text view.
- **4c verified by Sam** (3 Oct 2026): Read from here, Read selection, restarting a read mid-flow, and the "Copied" toast.
- **Document view with a real PDF verified by Sam**: selection, reading band and search all land correctly after the scale fix.
- **Copy from a PDF text layer verified by Sam** (pasted successfully).
- **Document-view word mark** (committed `3677d91`): 29/29 words marked on a wrapped sentence against 0/29 without the fix; within 3.3px of ink at 100%, 7.2px at 200%. Search hits (≤3.3px) and index landings identical with and without. Details in `CLAUDE.md`.
- PDF text-layer fix (`e5d7af2`): selection, search hits and the reading band in Document view within 0–6px of canvas-ink word edges at 100% and 200%; were hundreds out. Method and table in `CLAUDE.md` "The PDF text layer was the wrong size".
- Scrubber warning fix (`b56f64a`): multi-chunk read, track fills, no console errors.
- 213 tests pass; `tsc`, `eslint`, production build, `check:overflow` clean. Every test added this session was proved red by reverting its fix.

**Built, unverified**
- Reading status pill (committed): driven against a stub engine in the style guide, light and dark, desktop and 390. Pinned at the same offset across the whole scroll. Never tried on a real PDF page, with a real voice, or on a handset. Not drawn for mobile.
- 4c on a handset: `touchend` triggers the menu, but a phone's own selection handles and OS callout compete with it. Never opened on a device.
- `.endOfContent` / `.selecting` port for Safari and older Chromium: **no such engine on this machine.** Deliberately off in Chromium 148+ and Firefox (it made a drag into blank page select nothing in Chrome 152).
- All mobile work: nothing opened on a handset. Sharpest risk: below 1024px the nav drawer is the only route to sign-out.
- Forced-colors mode on the text layer.

**Planned**: Phase 3 (quiz, flashcards; "Ask about this" returns to the selection menu with it), recording and transcription, links, settings/share/subscription, status pill (frame now redrawn; not yet built).

## Decisions

- **Menu inverts against the page** (`bg/strong-950` + `text/white-0`: dark in light, light in dark), because it matches the toast and passes contrast in both themes. Intended, not a bug. `text/strong-950` as a ground was ink used as a surface.
- **Copy shows "Copied"** in the existing `Toast`, because silence is wrong; only when the copy actually happened. Placement (bottom-centre) and 2s are the build's guess.
- **"Ask about this" dropped, not disabled**, because it belongs to the Phase 3 composer.
- **Menu appears on any selection, running or not; either read item restarts**; "Read selection" stops at its end — `speak(text, from, to)`.
- **Selection is placed by re-finding its two ends by words, never by carrying an offset**, because rendered text and stored text disagree. Returns null rather than guess; menu then offers Copy only. Never a lone-word needle.
- **`fill/primary` for the lead item, `onest-medium-xs` (14/20)**, because `orange/500` is 3.16:1 with white and 13px is not a ramp step.
- **No Custom-Highlight-API selection painter**, because it painted the same wrong boxes; the variable fix was the answer.
- **Read-aloud bar is 446 drawn / 449 built**; follow `409:5567`. `5635:7234` / `5644:16479` still draw the old 385 bar (Sam fixing).
- **Prior rulings still bind** (full reasons in `CLAUDE.md`): `fill/primary`/`fill/error` are semantic; delete confirm composed from what exists; rows deleted before storage; Library is a list; no storage meter; index never falls back to a page list; sheet heights tap-driven; pricing not invented.

## Traps

- **pdf.js text layer needs `--total-scale-factor`; the extracted CSS does not define it.** Undefined → every span 16px, every highlight wrong by a per-font ratio, nothing errors. `setTextLayerScale` sets it; `lib/pdf-text-layer.test.mjs` fails if `PdfDocument` stops calling it. After a pdfjs upgrade grep the extracted CSS for `var(--`.
- **A hidden Browser pane does not run `requestAnimationFrame`.** pdf.js text layers never render, read aloud never speaks, index heading refinement never lands; `document.hidden` is not reliable. Create a foreground tab (`tabs_create`, `foreground: true`), navigate, take a screenshot, then drive it.
- **`left_click_drag` is an instant jump** with no intermediate positions; it cannot reproduce a real selection path.
- **`position: fixed` under a transformed ancestor** is offset by that ancestor's corner (the style guide's frames have one). The menu measures where it landed and corrects.
- **Dark tokens:** `orange/50` does not invert; `state/*/lighter` inverts to full strength; ink used as a surface inverts; `bg/white-0` dark is `#18181b`. Resolve the *dark value* before believing a fix.
- **A control can be present, visible, wired and still invisible** (`more-01` read as a drag handle). Automated checks cannot see it.
- **A fixture that cannot fail is not a fixture** (headings at page tops made scroll-to-heading untestable).
- **`::highlight()` build warnings are fine.** Do not delete the rules.
- **pdf.js emits `<br role="presentation">` per line end, not a text node**, so words weld across lines. `collectText` returns `breaks` for that; `text`/`nodes`/`lengths` must stay byte-identical because search, the index and `SelectionMenu` key off them.
- **A heading landing measured right after a hot reload can read the page-top fallback** (text layer not mounted yet). Wait before measuring.

## Open

1. **Figma corrections, three remaining (Sam has them):** index menu `409:5831` needs the outline-vs-headings label; the selection menu draws 13/18 and an `orange/500` fill (built 14/20 and `fill/primary`); the stale 385 bar in the two 4c page frames (`5635:7234` / `5644:16479`). Done since the last handoff: the reading frame's recede is `text/sub-600`; the status pill is on `bg/weak-50` with `text/strong-950` and the string "Reading · sentence 2 of 46"; both selection menus are rebound to `bg/strong-950`.
2. **Auth header language picker:** ship inert or wait? No i18n exists.
3. **Mobile on a handset.** Start with whether the nav drawer opens.
4. **Is the "Copied" toast placement right?** Not drawn; Sam used it and did not object.

Three Supabase settings the code depends on, documented in `supabase/README.md`: Confirm-signup template on `{{ .Token }}`, OTP expiry `600`, Email OTP Length `6`.

## Next

The reader is done (word mark `3677d91`, status pill committed after it); the next product work is Phase 3 (quiz, flashcards, the composer and "Ask about this" returning to the selection menu), then recording and transcription, links, and settings. Ask Sam which first.

# Handoff

Current as of 3 Oct 2026, branch `phase-1-foundation`, on top of `800ad91`. **Read aloud 4c is built and uncommitted** — see the end of State.

## What this is

Grasp turns a source you already have — a PDF, audio or video, a pasted link,
or a recording made in the app — into a summary, a quiz and flashcards, each
one carrying the page number or timestamp it came from. Built and designed by
Samuel Balogun (Lagos). The design is finished in Figma and is the
specification; the code is catching up to it.

`CLAUDE.md` is the governing document. It holds the locked product decisions,
the design token traps and the reasoning behind every past call. **Read it
before touching anything.** This file is the shorter thing: where the work
actually stands and what to do next.

Stack: Next.js 16 (App Router, RSC by default), TypeScript, Tailwind 4
(CSS-first `@theme`, no config file), Supabase (Postgres + RLS + Storage),
AssemblyAI for transcription, Claude for generation, Vercel on `lhr1`.

Figma file key `wPNvQdnmloIjURczoFkr4r`. Pages: Style Guide, Light Theme
(`50:4301`), Dark Mode (`417:9637`), 📱 Mobile (`5718:3730`).

## How we work

These are not style preferences. Each one exists because its absence cost a
day.

- **Frame before prose.** Open the Figma node and measure it. Do not build
  from a written description of a screen, including a description written by
  the person asking — the reader chrome was rebuilt twice because of this, and
  the second rebuild found six wrong values in the brief that commissioned it.
- **Report before applying.** Pull the frames, measure, state what you found
  and what you propose, and wait. Sam rules; you build.
- **Diagnose before fixing.** Name the cause before changing a line. Three
  read-aloud bugs looked like one bug and were three.
- **Prove a test goes red.** A green test you have not seen fail proves
  nothing. The token-guard test for read aloud stayed green with the guard
  removed, because `start()` overwrote the value it asserted on.
- **A fixture that cannot fail is not a fixture.** The gallery once put every
  heading at the top of its page, which made "scroll to the heading" and
  "scroll to the page" indistinguishable.
- **Measure contrast, never estimate it.** Compute the ratio and quote it.
- **Never assert something about the reader's document without evidence.**
  Saying page 15 was empty when it is not is the worst class of bug here.
- **Where the frame contradicts a locked decision, CLAUDE.md wins.** Where it
  contradicts AA, say so, measure it, and ask.
- **Record decisions in `CLAUDE.md` in the same session they are made.**

Commands: `npm run verify` (actions, tests, deno check, tsc, eslint, build) —
runs without a server. `npm run check:overflow` needs one on :3000 and is
deliberately *not* in verify; it exits 1 on a clip naming the element, 2 when
nothing answers.

## State

### Verified — a human used it, or it was driven and measured

- **Phase 1 auth, end to end** (22 Sep). Sam signed up, received a 6-digit
  code, verified, landed on the dashboard with his name from `profiles` —
  which proves the signup trigger fired and RLS lets the owner through.
  Eleven tables, RLS refusing an anon insert on all eleven, checked from
  outside.
- **Read aloud 4a, with real audio** (29 Sep, Sam's Mac). It speaks; pause,
  resume and stop work; the scrubber seeks and reports honestly; mute is
  immediate; a minute-long read confirmed the Chrome ~15s keep-alive holds.
  Rate's next-chunk delay was heard and accepted.
- **Read aloud 4b, with real audio, in Text view** (3 Oct, Sam): the band
  follows the voice, the word mark holds at 2x, follow mode behaves. **Document
  view was wrong until the PDF text-layer fix** (below) and has been measured,
  not heard, since.
- **The PDF text-layer scale fix** (3 Oct): selection, search hits and the
  reading band in Document view, measured against canvas ink at 100% and 200%,
  within 0–6px of the true word edges where they were hundreds off. See "The
  PDF text layer was the wrong size" in `CLAUDE.md`.
- **The delete cascade, against the live database.**
  `supabase/diagnostics/prove-delete-cascade.sql` makes a source with one of
  every child, deletes it, counts survivors, rolls back. First proved against
  the migration files on a real Postgres (nine foreign keys, every child
  gone), then run by Sam in the SQL Editor on the live project: all rows PASS.
  It proves nothing about Storage, which no foreign key reaches, or about RLS,
  which the SQL Editor's role is not subject to.
- **The outline migration `20260928120000` is applied** (Sam, SQL Editor).
  Source pages have loaded since, and the index, reader chrome and read aloud
  have been used on real documents.
- **`check:overflow`**, proved against a planted 420px element before being
  trusted. 5 public routes × 360/390.
- **The type ramp move** (`body` 14.5/22 → 16/26), A/B'd on the live page:
  nothing fit at 14.5 and clipped at 16.
- **`LibraryRow.test.mjs`**, proved by deleting the control — 5 of 7
  assertions go red.
- **`lib/speech-web.test.mjs`**, every fix proved by reverting it.

### Built, not used by anyone

- **All mobile work.** Nothing has been opened on a handset. A LAN address and
  a Cloudflare tunnel both failed to reach the phone and that hunt was
  stopped. The sharpest risk: below 1024px the drawer is the *only* route to
  sign-out, so if it does not open on a real touchscreen a signed-in person on
  a phone is stuck in the app. Everything there is derived state and a CSS
  transition with no touch handlers, which is an argument for it probably
  working, not evidence that it does.
- **Read aloud 4c, the selection menu** (3 Oct). Built and driven in the style
  guide's source block against a stub engine, in both themes; never heard, never
  tried on a real source page or a handset. See "Read aloud 4c" in `CLAUDE.md`
  for what was and was not proved.

### Planned, not started

Phase 3 (quiz, flashcards — and "Ask about this" returns to the selection menu
with it) · recording
and transcription · the link feature (Phase 7) · settings, share sheets,
subscription, the eight interaction states, the full empty-state set.

## Decisions

Sam's rulings, with the reason each one carries. Do not reopen these.

**Read aloud 4b** (30 Sep, frames `5635:7543`/`5644:16744` and
`5635:7234`/`5644:16479`):

- **Sentence band plus word mark**, because the frame draws a band wider than
  a word and its pill counts "sentence 2 of 46" — a chunk is a 200-character
  engine workaround and does not belong on screen.
- **Do not dim the unread document to `text/soft-400`**, because that is
  2.63:1 light and 3.94:1 dark and read aloud's users are disproportionately
  people who find reading hard. Recede at `text/sub-600` (7.13 / 6.74). Body
  copy already sits there, so nothing is dimmed — the block being read is
  promoted to `strong-950` instead. **Sam is fixing the frame.**
- **Search moves to the grey selection tint, reading keeps the orange**,
  because they measured 1.07:1 apart and the orange is the treatment with a
  frame.
- **Hold the status pill for 4c**, because its string is 4c's and there is no
  drawn string for reading the whole document.
- **`text/strong-950` inside both reading highlights**, because `sub-600` on
  the dark band is 3.88:1.
- **Do not interpolate the highlight from the speech rate** — a highlight that
  drifts out of sync is worse than one that is coarse and correct.

**Read aloud 4c** (3 Oct, frames `5635:7234`/`5644:16479` and
`5636:7362`/`5644:16734`):

- **"Ask about this" is dropped, not disabled** — three items until Phase 3.
- **The menu appears on any selection, running or not**; choosing either read
  item restarts from the new point and the bar stays, because reading has not
  stopped.
- **"Read selection" stops at the end of the selection** — `speak(text, from, to)`.
- **`fill/primary` for the lead item and `onest-medium-xs` (14/20) for the
  type**, because the frame's `orange/500` is 3.16:1 with white and 13px is not
  a ramp step. The menu is wider than drawn; accepted.
- **The menu inverts against the page — intended, not a bug.** `bg/strong-950`
  gives a dark menu in light and a light one in dark, like the toast. Sam
  ruled it; `text/strong-950` as a ground was ink used as a surface.
- **Copy shows "Copied"** in the existing `Toast`, bottom-centre, two seconds,
  only when the copy happened. Placement and duration are not drawn.
- **The bar follows `409:5567`** (446 drawn, 449 built). The two 4c page frames
  still draw the old 385 bar; Sam is fixing them.

**Earlier rulings that still bind:**

- **`fill/primary` / `fill/error` are semantic, not ramp steps**, because the
  value must differ by theme according to the job: `orange/500` cannot carry
  14px white in light (3.16:1) and darkening it in dark would break what it
  fixed.
- **The delete confirm's list is composed, not quoted**, because the frame's
  sentence names three activities that do not exist yet — and because a
  confirm that always says the same thing stops being read.
- **Rows are deleted before storage objects**, because an invisible orphan
  beats a Library row that opens to nothing.
- **`generation_runs` survives the cascade** (`on delete set null`), because
  it records our process, not the reader's work.
- **Library is a list, not a grid**; the dashboard uses cards and Library uses
  rows, because a snippet is a glance and a library is a search.
- **The Library storage meter is permanently out**, because there is no quota
  and rendering "of 5 GB" asserts a limit that does not exist.
- **The index does not fall back to a page list**, because a page list
  labelled "index" claims a structure the document does not have.
- **Zoom means "make this bigger" in both views** — text size in Text, page
  scale in Document.
- **Sheet heights are tap-driven, not drag-driven**, because no mobile work
  has been opened on a handset and a gesture written blind cannot be checked.
- **Radius 8 joined the scale** for the view toggle and page select, and is
  **not** retrofitted to `PageChip` (6) or the sidebar nav (10).
- **Pricing tiers are not to be invented.**

## Traps

Each of these has already caused a bug.

**Dark-mode token inversion.** All four will look right in light.

| token | trap |
|---|---|
| `orange/50` | does not invert — stays `#fff1eb`. A near-white pill on a dark page. Notices use `bg/weak-50` + a 3px orange left border instead. |
| `state/*/lighter` | inverts to a full-strength colour. A gentle tint becomes a saturated block. |
| ink used as a surface | `text/strong-950` as a ground becomes `#ffffff` in dark. |
| `bg/white-0` | was `#000000`, then `#0b0b0c`, both *below* `bg/weak-50` (`#101010`) so a card read as a hole. Settled at `#18181b` on 25 Sep. The first fix measured contrast and not **direction**, which is how a fix that changed nothing was recorded as one. |

Never hardcode a hex. A value not in the token set is a question. Pending
values carry `color-mix` off their base token so they cannot quietly join the
palette.

**Headless Chrome has `speechSynthesis` and zero voices.** So does the desktop
app's browser pane. Nothing is spoken, and neither `onend` nor `onboundary`
ever fires — which is precisely where every read-aloud bug has lived. The
answer is a stub engine, not a skipped test: `lib/speech-web.test.mjs` for the
state machine, and a Playwright script that installs a fake `speechSynthesis`
before the bundle loads for the DOM half. **That harness caught the heading
bug in 4b.**

**pdf.js's text layer needs `--total-scale-factor`, and the extracted CSS does
not define it.** Undefined, every span is 16px whatever its font, and every
highlight on a PDF page — selection, search, the reading band — is the wrong
size by a different ratio per font. `setTextLayerScale` sets it; a test fails if
`PdfDocument` stops calling it. After a pdfjs upgrade, grep the extracted CSS
for `var(--` and check each one is defined or set.

**`requestAnimationFrame` does not fire in a hidden Browser pane.** Read aloud
chains through `afterCancel`, which waits two frames, so driving it from the
desktop app's pane with the pane hidden looks like nothing is ever spoken.
`document.hidden` tells you. Stub `requestAnimationFrame` to `setTimeout` in the
page before driving it; the product is fine.

**`position: fixed` is not relative to the viewport under a transformed
ancestor.** The style guide's frames have an identity `transform`, which made
the selection menu land at the pane's corner plus its coordinates. The menu now
asks where it landed and corrects by the difference. Anything else that floats
over the reader should do the same or be portalled.

**A control can be present, visible, wired and still invisible.** The Library
row's `⋮` was `more-01`, a 3×3 dot grid, which reads as a drag handle
everywhere on the web, and it sat at the *start* of the row where a drag
handle lives. Every automated check passed. None could say it looked like
something else.

**A screen can be unreachable rather than broken**, and the two look identical
from outside. The desktop source page survived a whole restructure unverified
because no route reached it. First question: does a route exist at all?

**`::highlight()` warns at build time and is fine.** Turbopack's CSS parser
predates the selector and prints "Parsing CSS source code failed" per rule.
The rules reach the production bundle intact — checked in `.next-prod/static`.
Do not chase it and do not delete the rules to silence it.

**`replica identity full` does not do what it looks like.** The `new` record
always carries every column. What `full` buys is the `old` record on UPDATE
and DELETE, and the ability to filter DELETE events at all.

**Optimise browser-to-server round trips, not server-to-database ones.** In
production the server sits beside the database in London; users are in Lagos
on mobile data. A local timing that looks alarming is often measuring the
developer's commute. Four queries in one response is fine; four sequential
requests from the browser is not.

**Never give the summary aside a `display` breakpoint override.** `xl:block`
beat `flex`, which killed `flex-col`, which made `min-h-0` on the scroller
meaningless, and everything past the fold became unreachable.

## Open

Waiting on Sam, in rough order of how much is blocked behind each.

1. **Test read aloud 4c with real audio.** Does "Read selection" stop where the
   selection ends and sound right doing it? Does a restart from a new
   selection feel instant, with a read already running? Then try it on a real
   PDF in the Document view — the gallery has no PDF — and on a handset.
2. **Figma corrections**, all measured, Sam is handling them:
   - the reading frame's `text/soft-400` recede → `text/sub-600`
     (`5635:7543` / `5644:16744`);
   - the status pill's `orange/50` ground, which fails AA in both themes —
     2.78 light, 2.20 dark — plus a string for reading the whole document;
   - the index menu `409:5831` needs the outline-vs-headings label.
   - The selection menu items draw 13/18, which is not a ramp step; built at
     14/20.
   - The lead item draws `orange/500` with white ink, 3.16:1 in light; built on
     `fill/primary`.
   - Done: the read-aloud bar frame (`409:5567` / `5600:38696`) now draws the
     pill at 446 with `cancel-01` inside it. **Still stale: `5635:7234` and
     `5644:16479` draw the old 385 bar.**
   - Done: the selection menus now use `bg/strong-950` (inverts; intended).
3. **The auth header's language picker** — ship it inert like the social
   buttons, or wait? There is no i18n and nothing for it to switch.
4. **Mobile on a handset.** Start with whether the nav drawer opens — and now
   whether the selection menu appears over a phone's own selection handles.
5. **Confirm copy from a PDF page** by pasting into a text field. The pane's
   synthetic Cmd+C does not fire the native copy event, so it is unproven here.
6. **Two separate bugs found, not fixed:** the word mark is missing in Document
   view for any sentence that wraps (pdf.js's `<br>` is not a text node, so
   `collectText` welds words across lines), and `ReadAloudBar`'s scrubber mixes
   `background` with `backgroundSize/Position/Repeat`, which React warns about
   in dev once reading runs.
7. **Where the "Copied" toast sits** (bottom-centre, 2s) is the build's guess;
   the frame draws none.

Three Supabase settings the code depends on, documented in
`supabase/README.md` with how each one fails: the Confirm signup template on
`{{ .Token }}`, OTP expiry at `600`, Email OTP Length at `6`.

## Next

**Read aloud is done pending your ears.** 4a, 4b and 4c are built; 4a and 4b are
verified with real audio, 4c is not. What is left of it is the **status pill**
("Reading from your selection"), held until Sam has redrawn it and supplied a
string, and the stale 385 bar in the two 4c page frames.

Then **Phase 3**, quiz and flashcards. They render disabled beside Summary
today, which is deliberate — the row of three tells a reader what a source
could become. "Ask about this" in the selection menu returns with Phase 3
because it talks to the composer.

Suggested first move: commit 4c (it is a coherent piece — `lib/selection.ts`,
`components/SelectionMenu.tsx`, the speaker's end offset, the `::selection` rule,
the tests and the docs), then listen to it.

One behaviour to know before touching the reader: **starting read aloud on
desktop clears an active search.** The bar replaces the left pill, which
unmounts the search field, whose effect clears find marks when it has no
current match. That is correct — hits marked with no way to step through them
would be worse — but it means the two-registry coexistence between search and
reading only actually happens on mobile, where the search field stays in the
bar.

The Playwright harness that drives 4b against a stub engine lives only in a
session scratchpad and will be wiped. It is worth moving into `scripts/` if
you touch read aloud again; it is the only thing that can exercise the
highlighter without a voice.

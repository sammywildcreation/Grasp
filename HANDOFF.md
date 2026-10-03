# Handoff

Current as of commit `8c96f1c`, branch `phase-1-foundation`, 30 Sep 2026.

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
- **Read aloud 4b, driven and measured but never heard** — see below. Treat
  it as verified for logic and unverified for audio.
- **The delete cascade, against the migration files** on a real Postgres.
  `supabase/diagnostics/prove-delete-cascade.sql` makes a source with one of
  every child, deletes it, counts survivors, rolls back. Nine foreign keys,
  every child gone. **This proves the migrations, not the live database**, and
  nothing about Storage or RLS.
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
- **The desktop source page.** It needs a session and this machine has no
  credentials. It was restructured out of `ThreePanelLayout` and nobody has
  looked at the result. What is covered mechanically is the style guide's
  source block at 360 and 390.
- **Read aloud 4b with audio.** Headless Chrome and the desktop app's browser
  pane both report zero voices, so the highlight has never followed a real
  voice. See Traps.
- **The `sources.outline` column.** The migration exists and is not applied.

### Planned, not started

Phase 3 (quiz, flashcards) · read aloud 4c (start from selection) · recording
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

1. **Apply `supabase/migrations/20260928120000_source_outline.sql`** in the
   SQL Editor. Until then `/sources/[id]` selects a missing column, PostgREST
   returns `42703`, `source` is null and **every source page 404s**. The
   Postgres port is blocked on this network and there is no service-role key
   here, so it cannot be applied from the repo.
2. **Test read aloud 4b with real audio**, the way 4a was tested. Does the
   band track at 1x and at 2x? Does the word mark keep up or lag? Does follow
   mode feel like help or like being dragged?
3. **Run `supabase/diagnostics/prove-delete-cascade.sql`** against the live
   database. It rolls itself back.
4. **Four Figma corrections**, all measured and all flagged:
   - the reading frame's `text/soft-400` recede → `text/sub-600`
     (`5635:7543` / `5644:16744`);
   - the status pill's `orange/50` ground, which fails AA in both themes —
     2.78 light, 2.20 dark — plus a string for reading the whole document;
   - the read-aloud bar is **449** wide as built, not the drawn 385
     (`409:5567` / `5600:38696`); `cancel-01` overflows its own container by
     27px in the frame;
   - the index menu `409:5831` needs the outline-vs-headings label.
   - Worth a look while you are there: the dark selection menu
     (`5644:16734`) grounds on `text/strong-950`, giving a white menu in dark.
     Legible, but `bg/strong-950` + `text/white-0` is the ratified pair.
5. **The auth header's language picker** — ship it inert like the social
   buttons, or wait? There is no i18n and nothing for it to switch.
6. **Mobile on a handset.** Start with whether the nav drawer opens.

Three Supabase settings the code depends on, documented in
`supabase/README.md` with how each one fails: the Confirm signup template on
`{{ .Token }}`, OTP expiry at `600`, Email OTP Length at `6`.

## Next

**Read aloud 4c — start from selection.** Frames `5635:7234` (light) /
`5644:16479` (dark); the selection menu is `5636:7362` / `5644:16734`, four
items — "Read from here", "Read selection", "Copy", "Ask about this", the
first filled `orange/500`. Pull all four before writing anything.

Most of the machinery is already there. `Speaker.speak(text, from)` takes a
starting offset; `lib/reading.ts` maps an offset to a sentence and back;
`lib/highlight.ts` can re-find any string on screen in either view. 4c is
mainly the selection menu, turning a DOM `Selection` into a document offset,
and the status pill once Sam has redrawn it. The drawn grey selection tint is
`text/soft-400` at 22% light / 26% dark, already in use as the search tint.

After that: **Phase 3**, quiz and flashcards. They render disabled beside
Summary today, which is deliberate — the row of three tells a reader what a
source could become.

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

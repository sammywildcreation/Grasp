# Grasp

Read this before doing anything in this repo.

Grasp is a study workspace. You bring a source — a PDF, an audio or video file, a
YouTube link, or a live recording you make in the app — and Grasp gives back a
summary, a quiz and flashcards, each one carrying the page number or timestamp it
came from. It works on top of your own material. It does not replace it.

Built and designed by Samuel Balogun (Lagos, Nigeria). The design is finished —
113 screens per theme, 226 total, light and dark — and lives in Figma. The code
does not exist yet. That is what this repo is for.

---

## Who it is for

Three people, one problem: they are studying alone, from material nobody is going
to explain to them.

- A student handed a PDF instead of the teaching, then examined on it.
- Someone working full-time with an hour a night, where re-reading is the hour gone.
- A self-taught learner on free material, with nobody to ask when a section does
  not land.

None of them lack motivation. Design for someone tired, on mobile data, in a room
with bad acoustics.

---

## Locked product decisions

These were settled during design. Do not reopen them, do not "improve" them, and
do not quietly implement something adjacent. If a decision looks wrong once it is
running, say so and wait for an answer.

**Sources and the library**

- Library reads like **history, not saved folders**. The name stays "Library".
  There are no collections, no "New collection", no "N sources" cards.
- The dashboard shows a **snippet of recent files** — file cards with type, size
  and date — and a **Show More** link that opens the full Library page.
- **There is one Library block on the dashboard, and no Recent block beside
  it** (27 Sep 2026). The frames used to draw both; the Recent block was
  removed from all 16 dashboard frames across both themes. They were the same
  list under two names — Library is history, history is ordered by recency, so
  "Recent" was Library's top few shown a second time.

  **The split that does remain is by job and by place, not by data.** The
  sidebar keeps **Recent**: a quick jump to the last few, visible from
  anywhere. The dashboard has **Library** with Show More into the full page,
  and it carries the same word as the nav item it takes you to.

  This is written down because an older frame still exists in someone's memory
  and in every screenshot taken before today. **If you find a Recent block on a
  dashboard frame, it is stale — do not restore it.**
- Clicking any file in Library (document, audio and video, recording, or link)
  opens **that file's history page**: every activity ever made from it, summary
  included.
- **Only the latest activity of each kind is kept per file.** A new quiz on the
  same source replaces the old quiz. Same for flashcards, same for summary.
- From a viewed activity there is always a **back button** to the default history
  view.
- **Deleting a source deletes everything made from it.** Delete the PDF, the quiz
  built from it stops existing. This is a hard cascade, not a soft flag.

**Links**

- The feature is **"bring your link"**, not a YouTube feature. Any link. Most of
  them are web pages — an article, a course page, documentation — and those are
  read as text.
- If a link contains a video, **the video plays embedded inside Grasp** through the
  host's own player. Grasp does not fetch, convert or store the media.
- **There is no download.** A user cannot download a video they pasted. This is a
  product decision as much as a legal one and it is not up for negotiation.
- Grasp's job with a linked video is to play it and generate from it, not to
  acquire it.
- Getting the *text* of a third-party video has no officially supported route —
  YouTube's caption download is restricted to videos you own. So a linked video
  may be playable but not readable. When that happens, **say so**. Never generate
  a summary from a title and a description and present it as a summary of the
  video.

**Recording**

- Transcription runs **when the recording stops**, not live. There is no live
  transcript.
- During recording the user sees a **live audio level meter** and nothing else
  pretending to be a transcript.
- Before recording starts there is a **"what is this about?" subject field** — it
  primes vocabulary and proper nouns, which is exactly where transcription fails.
- There is a **mic check** before the user commits to an hour, and a **low-input
  warning** during recording that fires within seconds, while it can still be
  fixed.
- **Raw audio is saved before transcription starts.** If transcription fails the
  recording is not lost.
- The finished transcript is **editable**, with **low-confidence lines marked** so
  the user knows where to look. (Was "words" until 28 Oct 2026: Groq, the chosen
  provider, reports confidence per segment and not per word, and AssemblyAI is not
  coming back for this. See "Audio and video: the nine rulings".)
- Processing reveals the summary **chapter by chapter** rather than sitting on a
  spinner.

**Reading**

- Read aloud starts **from wherever the user selects**, or reads the full text.
  Text **highlights as it is read**. Selecting from anywhere in the document must
  work.
- The read-aloud control bar has pause, volume, speed (1x / 1.5x / 2x) and cancel.

**Navigation and account**

- The sidebar item is **Home** with a home icon. It is not "New Chat" and it has
  no plus icon.
- **No Projects, no Spaces.** Library covers what "My Space" used to.
- **No role picker at signup.** Anyone can use it for themselves; roles are titles.
- Signup includes an **OTP** step.
- The settings tab that used to hold pricing is a **subscription info page** —
  current package, account info, and an Upgrade button that opens pricing.
- **No keyboard-shortcut badges anywhere.** Every ⌘ badge was deliberately stripped
  out of the design. Do not reintroduce them.

**Brand**

- The logo is the **bracket G**: a white mark on an orange rounded tile. The old
  bolt mark is retired — if you find it anywhere, it is wrong.
- Demo and placeholder content uses a **professional subject** (business,
  management, impact measurement), never a school-science topic.

**Not decided, do not invent**

- Pricing tiers and numbers.

---

## The landing page (7 Dec 2026, Sam's rulings). LIVE at `/`

**`LANDING.md` is the full record** (what was built, where it departs from the frame, how the walkthrough was recorded, what
was and was not proved). This section is what anyone touching the rest of the product needs to know.

- **`/` is the landing page for a visitor with no session.** A signed-in visitor still goes straight to Home
  (`rootDestination` in `lib/route-gate.ts`; the proxy redirects only when it answers `/home`). The page reads no cookies and no
  headers, so it is prerendered as static. There is no `/welcome`.
- **The logo and the name on the auth screens are a link to `/`** (`AuthShell`, Sam, 7 Dec 2026): everyone there is signed out,
  so it is the way back to the landing page. The mark and the name did not move (measured against the live site at 1440, 390
  and 360); `components/AuthShell.test.mjs` holds the link.
- **Built from the Figma frame "Grasp — One-page landing v4"** (file `wPNvQdnmloIjURczoFkr4r`, page "Landing Page — for review",
  node `6451:3935`), Sam's own edit of a reviewed v3. Order: hero, showcase, audience, How it works (the walkthrough), Features,
  phones, Trust, FAQ, closing.
- **Files:** `app/page.tsx`, `app/landing.css`, `components/Landing*.tsx`, `lib/landing-walkthrough.ts` (and its test),
  `public/landing/`. Nothing else in the product imports them.
- **FOUR THINGS THIS PAGE DOES THAT THE PRODUCT DOES NOT, each ruled by Sam for this page only. Do not carry them into the app,
  and do not "fix" them here:**
  1. **It is light only.** Its root carries `.light`, so a visitor who chose dark inside the product still gets the page as
     drawn. This is a third use of `.light` outside the style guide (the second is the theme thumbnails in Settings).
  2. **"Get started" is WHITE on `fill/primary`** (3.16:1), as the frame draws it. Everywhere else the rule stands: nothing white
     on orange at body size, `text/on-primary` on the product's buttons. The class is `text-surface-inverse-text`, the token
     that is white in both themes.
  3. **Every Cal Sans heading is weight 600.** Figma's one cut of Cal Sans is heavier than this font file's 400. The product's
     screens keep the ramp's 400.
  4. **Sizes off the scales:** the hero line up to 104px (the ramp stops at 72) and radii of 32 and 24 (the scale stops at 18),
     declared once at the top of `landing.css`.
- **The gate leaves `landing/` alone** (`proxy.ts`, the matcher). The walkthrough is a `.webm`, an `.mp4` and a `.vtt`, and the
  matcher's extension list lets only images through, so a signed-out visitor was being sent to `/login` for the video. **If a
  public page ever needs another kind of file from `public/`, it meets the same wall:** put it under `landing/` or add its
  folder to the matcher, and fetch it signed out to prove it. A test holds this one (`lib/landing-walkthrough.test.mjs`).
- **The walkthrough ("How it works")** is a recording of the live app in six chapters, narrated by Sam, in two cuts: a desktop
  one and one recorded on the phone layout, which a screen narrower than 640px plays in an upright box. It never starts by
  itself, and carries captions. `WALKTHROUGH_READY` is the switch; a test fails unless the switch and all eight files agree.
  **The recording tools and the raw takes are not in this repo:** they lived in the session that made them. A new cut means
  recording again (LANDING.md says what the film shows and what was helped along).
- **The page's copy follows the product's rules:** "source" for the thing Grasp works on, professional examples from the sample
  document, a link is a web page (nothing says YouTube), nothing offers to answer questions about a source, the file line is
  "PDF, DOCX or TXT, up to 20MB.", no prices, no testimonials, no Privacy or Terms link until those pages exist. **If the
  product changes one of those facts, this page says the old thing until someone changes it too.**
- **Not proved:** a real handset, Safari and Firefox, a slow connection, a screen reader. Chrome only, at eleven widths from 360
  to 1440.

## Mobile

Decided screen by screen in Figma against real frames. Not open to
reinterpretation, and it supersedes anything written while mobile was still
deferred.

### Where the designs are

Figma file key `wPNvQdnmloIjURczoFkr4r`, page **📱 Mobile** (`5718:3730`). Same
file as Light Theme and Dark Mode — there is no second file.

| Frame | Node |
|---|---|
| Home — Mobile · 1 · Home | `5718:3731` |
| Home — Mobile · 2 · Menu open | `5718:12169` |
| Home — Mobile · 3 · 360 check | `5718:12525` |
| Source — Mobile · 1 · Document (after upload) | `5727:3802` |
| Source — Mobile · 2 · Summary (sheet over the document) | `5729:3817` |
| Source — Mobile · 3 · Page check (sheet drops, document jumps) | `5729:12132` |
| Source — Mobile · 4 · 360 check | `5729:12265` |
| Source — Mobile · 5 · New source (full screen) | `5742:3912` |
| Auth — Mobile · 1 · Login | `5740:7914` |
| Auth — Mobile · 2 · Register | `5740:12133` |
| Auth — Mobile · 3 · OTP | `5740:12300` |
| Auth — Mobile · 4 · 360 check | `5740:12471` |

### Unverified on a real device (25 Sep 2026)

**None of the mobile work has been opened on a handset.** It was built against
the frames and checked in a resized desktop browser, which catches layout and
catches nothing about touch. A LAN address did not reach the phone and a
Cloudflare tunnel did not either, and that hunt was stopped rather than
continued.

**The Document view is verified at a narrow width (Sam, 27 Oct 2026):** he toggled the source page to Document view at **440px** and
the rendered PDF displays correctly. Recorded because every earlier mobile screenshot was the TEXT view, and that was nearly mistaken
for the whole reader. It is a narrow width, not a handset: nothing about touch is covered.

Specifically untested, in the order they matter:

1. **Whether sign-out is reachable from the drawer on a phone.** This is the
   risk. Below 1024px the drawer is the *only* route out of the app — there is
   no other sign-out anywhere — so if the drawer does not open on a real
   touchscreen, a signed-in person on a phone is stuck in the app.
2. **Whether the drawer opens at all** from a tap on the hamburger.
3. **Whether it closes on a tap outside it**, on the scrim.
4. **Whether it closes on navigation** — tapping Home from inside the drawer.

Everything there is derived state and a CSS transition, with no touch handlers
of its own, so there is no specific reason to expect failure. That is an
argument for it probably working, not evidence that it does.

**What is covered mechanically:** `npm run check:overflow` drives the installed
Chrome through `playwright-core` and asserts that nothing clips at 360 or 390
across `/`, `/login`, `/register`, `/verify` and `/styleguide`. It exits 1 on a
clip naming the element, and 2 when no server is answering — which is why it is
**not** in `npm run verify`, since verify must run without one. It was proved
against a planted 420px element before being trusted.

It cannot see any route behind a session. `/home`, `/upload` and `/sources/[id]`
are covered only through their components on the style guide, which is why the
mobile navigation block is there.

### The frame

- Mobile is **responsive web, not a native app**. Same codebase, same
  components.
- Designed at **390px**. **360px is the hard floor** — Android sits in the
  360–412 range and nothing may clip at 360. Check there before calling a
  screen finished.

### Navigation

- The fixed sidebar becomes a **slide-in drawer** (296px) over a dimmed scrim,
  opened from a hamburger in the top bar. Same items, same order, profile
  pinned to the bottom. **No bottom tab bar.**
- **A sheet sits over a source you are already in. A full screen is its own
  place.** The hamburger appears on full screens you can navigate to, never on
  a sheet.
- Top bar on Home: hamburger left, logo + wordmark centre, avatar right, 56px
  tall. The logo tile is 32px and **its artwork scales with the tile** —
  resizing only the outer frame leaves the mark oversized inside it.

### Home

**Built 24 Sep 2026**, same `sm` (640px) breakpoint as auth.

- **The sidebar becomes a drawer, and that was the real gap.** Below 1024px it
  was simply `hidden` — which took Library, Recent and the only route to
  sign-out with it. `MobileNav` renders the top bar and a 296px drawer holding
  the real `Sidebar` at `variant="drawer"`, not a second copy that could drift.
- **The drawer's open state is the route it was opened on**, not a boolean
  synced by an effect. Tapping Home from inside the drawer has to close it, and
  deriving `open === (openedAt === pathname)` does that in one render with no
  set-state-in-effect.
- **`bg/overlay` is ratified** (24 Sep 2026, 02-Tokens): `#000000` at 40%, as
  `--bg-overlay`. Declared once and deliberately **not** overridden in `.dark`,
  which is part of the token's own description — a scrim darkens what is behind
  it in both themes, and any token that inverts would turn it into a white wash
  over a dark page.
- **The ramp was re-transcribed on 25 Sep 2026.** Every type question this
  mobile pass raised came from the same root cause, and it is fixed at the
  root now — see **The type ramp** below.
- **The hamburger is three rounded bars, not an icon.** 20x2, 20x2 and 13x2 on
  a 7px pitch, measured off 5718:3742. The exported icon set has no menu glyph
  and nothing was traced by hand.
- **Library and Recent are not built.** The mobile frame draws both full of
  file cards; those lists, the history pages and the delete cascade are Phase
  4 and do not exist on any screen size. `/home` is still the first-run
  dashboard, laid out for a phone.

- **File cards go full width, one per row**, same card shape as desktop, cover
  art 120px instead of 135.
- **Long file names truncate with an ellipsis.** One line, never wrapped, never
  spilling past the card edge.
- Source tiles stay in **one row of three**, compact — icon, title, file types.
  Equal height; the tallest sets the row.

### The source page

**SUPERSEDED 19 Nov 2026 for everything about the sheet's HEIGHTS and its scrim: see "The phone sheet has three states" below.**
Where a bullet in this section says the sheet drops to half height, has two tap-driven heights, has a scrim that starts under the
pill row (so the chips stay live), is closed by pressing its own pill, or is closed by a ✕ in its header, the new section decides.
What it does not change: one `SummaryPanel`, rendered once, a right panel from `xl` and a sheet below it; the pill selected while a
tool is held; the page chip's size and its scroll-and-highlight; `MobileNav` standing down on `/sources/`.

**Built 25 Sep 2026.** The breakpoint here is `xl` (1280px) rather than `sm`,
because that is where the right panel already lived.

- **Below 1280px the summary was unreachable.** It sat in the right panel,
  which is `xl:block`, so on a phone there was no summary on the screen and no
  route to one — the same shape of bug as the sidebar vanishing below `lg`. It
  is now one `SummaryPanel` in one place, presented two ways: the right panel
  at `xl` and up, a sheet over the document below. Rendered once on purpose —
  two instances would be two Realtime subscriptions to the same row.
- **A page chip tells the sheet to get out of the way** through a window event
  (`SOURCE_PAGE_EVENT`) rather than a callback. The chip is inside the summary
  and the sheet is its grandparent's sibling; threading a prop through
  `SummaryPanel` to reach it would couple the two for one interaction.
- **The sheet's two heights are tap-driven, not drag-driven.** The frame has it
  dragging between them and MOBILE.md says dragging down closes it. Dragging is
  a touch gesture, nothing here has been opened on a handset, and building a
  gesture blind is inventing behaviour that cannot be checked. The grab handle
  is a button, the ✕ closes, a page chip drops it to half.
- **`MobileNav` stands down on `/sources/`.** The frame draws a back arrow
  there, not a hamburger — a source is somewhere you arrived from somewhere
  else. That also means the nav drawer is not reachable from a source on a
  phone, which is what the design says and is worth knowing.
- Not built, none of it mobile-specific: Quiz and Flashcards (Phase 3, rendered
  disabled beside Summary because the row is drawn with three), Read Aloud,
  search, and the page-number readout. (The "Ask anything about this source"
  composer the sheet was drawn with is not planned: see "The ask box is removed".) The reader toolbar is the Document/Text
  toggle alone rather than four dead controls.
- **Unverified on a device**, like the rest of the mobile work, and the desktop
  source page is unverified full stop — it needs a session and this has no
  credentials. The layout was restructured out of `ThreePanelLayout`, so the
  desktop view wants a look. What is covered mechanically is the style guide's
  source block at 360 and 390.

- **The document is the only base screen.** Upload a file and you land on the
  document itself, full screen. The activity pills — Quiz, Flashcards, Summary
  — sit under the top bar. **None is selected on arrival**, and nothing is
  generated until one is tapped.
- **Activities open as a sheet over the document. Never a separate page.**
  Tapping Summary raises a sheet over most of the screen, with the top bar, the
  pills and a strip of the document still visible above it. Closing it — the ✕,
  or dragging down — returns to the document exactly as it was. Quiz and
  Flashcards use the same sheet.
- **While an activity's sheet is open, its pill is selected**: `orange/500`
  outline, `orange/500` icon and label, fill unchanged. Closing the sheet clears
  it. **Never mark a pill selected by giving it a grey fill** — that reads as
  disabled.
- Inside the summary sheet, tapping a page chip **drops the sheet to about half
  height and jumps the document behind it to that page**. The tapped chip stays
  marked in `orange/500` with white text. Dragging the sheet back up resumes
  reading. This is **one screen with a sheet at two heights**, not three
  screens.
- Page citations render as **chips under the paragraph they belong to**, one per
  page, reading "Page 3". A chip is the control that opens the sheet.
- The sheet: rounded 18px top corners, grab handle, upward shadow, and a **fixed
  header bar** — activity name (`Cal Sans` 20) with its edit and copy actions
  **grouped immediately beside it**, ✕ pushed to the far right, hairline under
  the row. The header does not scroll with the content.
- **A scrim dims the document while the sheet is raised**, starting below the
  pill row so the top bar and pills stay bright and obviously live. The scrim is
  gone once the sheet drops for a page check — at that point the document is
  what the user is reading.
- Reader toolbar: **[Document | Text] · Read Aloud · search · page number**. The
  zoom control is dropped (pinch does that on a phone) and Index moves into the
  ⋮ menu.

### The phone sheet has three states (19 Nov 2026, Sam's rulings after a real phone)

Sam used the sheet on a handset and found two problems: with it open he could still tap the Quiz / Flashcards / Summary chips behind
it (which wiped what he was doing), and a citation chip dropped the sheet to half height, leaving too little document. Built:
`lib/sheet-state.ts` (the rules, pure and tested), `components/SourceBody.tsx` (the wiring). **Phone only: every `xl:` class of the
desktop panel is unchanged, and a source test pins the exact string.** **Built; unverified on a real handset.**

- **closed, expanded, minimised.** "Half" no longer exists.
- **Expanded:** the sheet over a dim overlay (`bg/overlay`) that covers the WHOLE screen, the top bar and the chips included, and
  swallows every touch (a test taps the Quiz chip's position and asserts the touch lands on the overlay and fires no chip event).
  The single control at the top right is a chevron pointing DOWN (`chevron-down-small`) and it MINIMISES. **Tapping the overlay
  minimises; it never closes. There is no close control on the expanded header, deliberately.** Escape minimises too (mine).
- **Minimised:** a bar docked at the bottom, 56px plus the safe area (about a bottom nav), no overlay. The document is fully visible
  and scrollable, and the reader (and its toolbar) stops ABOVE the bar through bottom padding below `xl`, so the bar never covers
  Read Aloud or search. The bar shows the tool and the source in the panel header's form (`panelTitle`: "Summary · Record"; the
  source's kind is passed from the page as `sourceKind`), a chevron pointing UP, and the x. **The x is the only close control.**
  Tapping the chevron, or anywhere on the bar except the x, expands. The held tool's chip stays marked while minimised.
- **Closed:** by the x, or by dragging down from either state (96px, or a 40px flick at 0.5px/ms; the numbers are pinned and untuned).
  Drag lives on the grab handle and on the bar only (`touch-action: none` there and nowhere else, so the content scrolls normally);
  a drag past 8px is not a tap, and the click a MOUSE drag leaves behind is swallowed (a touch drag leaves none).
  **This is the first drag in the product: CLAUDE.md used to say it was deliberately not built blind. Sam ruled it in; it has been
  driven with real touch events in Chrome and never on a handset.**
- **Minimising keeps everything.** The sheet is the same box slid down until only its top strip shows; its content stays mounted,
  hidden with `visibility` (kept out of the tab order, scroll position retained), so expanding lands on the same tool, scroll
  position and content. A test scrolls the content to 321px, minimises, expands, and asserts 321.
- **A citation chip minimises, then the existing scroll runs.** Page chips and time-range chips alike (`SOURCE_PAGE_EVENT` and
  `SOURCE_SEEK_EVENT`). `scrollToSourcePage`, `highlightSourcePart` and the chip's size (72x20) are untouched; the document lands
  on the reading line as before.
- **Chips, per state (`pressChip`):** closed, opens onto the tool's home (one navigation, as before); expanded, does nothing
  (unreachable by touch; this is the keyboard path); minimised and the HELD tool, restores the sheet WITHOUT navigating (navigating
  would reset the tool's screen); minimised and a different tool, swaps to it, home (one navigation, a deliberate choice).
  **Pressing the held tool's chip no longer closes the sheet** (it used to).
- **Does tapping a different tool chip cancel a running generation? NO. Reported, not a defect, nothing changed.** Quiz and
  Flashcards panels are always mounted (`active` only decides what shows), and `cancelQuiz` / `cancelFlashcards` are called only
  from their own Cancel buttons; the work is server-side and carries on ("This keeps going if you leave the page"). **What a chip DOES
  do, and what "wipes" meant:** it re-opens that tool's home through `openToken`, so the Flashcards review in progress drops to the
  deck home (its queue is discarded; ratings already saved are kept), and a quiz leaves the question on screen for its start screen
  (the attempt stays open and is offered as "continue"); a running generation's screen is replaced by that tool's home while the run
  continues. That is existing, documented navigation ("a chip tapped is NAVIGATION"), and it is exactly what the overlay now stops
  while the sheet is expanded. It remains possible from the minimised bar, by choice.
- **Proof.** `lib/sheet-state.test.mjs` (17) and `components/SourceSheet.test.mjs` (10, source pins); a touch script
  (`sheet.mjs`, 162 checks) drove every state and every transition at 390x844 and 360x800 in both themes, on the style guide's pasted-text
  fixture. **Scratch mutants: 32 of the state machine, all caught after one survivor was fixed (the drag distance was tested
  through its own constant; it is now tested in pixels); 34 of the wiring, 31 caught, 3 recorded below.** The desktop panel is
  proved unchanged: 52 measurements (pixel hashes of every source, panel, reader and audio/video section at 1440 and 1280, light and dark,
  plus the panel's classes and computed styles) are identical before and after the sheet code, with the fixture's explanatory note
  held constant. **The third check is exact: the note under the source fixture was reworded to describe the new behaviour, and that
  shifts the layout below it by a sub-pixel amount (max channel change 9 of 765 in two other sections); restoring the old note text
  makes all 52 identical again.**
- **The three surviving mutants, each reasoned.** Removing `stopPropagation` from the bar's chevron: equivalent (the click then
  expands twice, and expanding is idempotent). Removing it from the x: equivalent (`closeFromBar` then `expand` from closed ends
  closed, because `expand` does nothing from closed). Removing the `closest("button")` guard in `dragStart`: not observable in Chrome
  (the x and the chevron still work); it is kept because Safari's pointer-capture and click retargeting are not tested here.
- **A dev-tooling fault to know about:** with a long-running `next dev` on a scratch dist dir, Turbopack's generated stylesheet
  gets corrupted (garbled class names) after enough hot edits and every page 500s. Several mutation runs crashed this way and were
  discarded, not counted. Restart `next dev` with a clean dist dir. It is not caused by the app code.
- **Not proved:** a real handset (touch, momentum, the iOS safe area, a keyboard opening over the bar); Safari and Firefox; the
  sheet on the real source page (this was the style guide's fixture, which is the same component in a 640px box); the source-kind
  title on a real recording ("Summary · Record" is unit-proved through `panelTitle`, and the fixture shows "Summary · Document");
  the Quiz and Flashcards tools inside the sheet (only Summary was driven); the page-3 scroll in the dark fixture column (the style
  guide's duplicate page ids send it to the light column; the state change is checked there).

### The phone's New source, and the red "too short" line (19 Nov 2026, Sam on a real phone)

Two small fixes. **Built; unverified on a handset** (measured in Chrome at 390, 360 and 1440, both themes).

- **New source on the phone is the desktop button: icon and label.** The source page's top bar had collapsed it to an icon-only orange
  circle (a `cloud-upload` glyph, 32px) and the title took the space. It is now `add-circle` plus "New source", 40px tall, the desktop
  classes exactly, with `shrink-0` and `whitespace-nowrap`, so it can neither shrink nor wrap. **The title gives way**: it takes what
  is left and truncates with an ellipsis (`min-w-0 flex-1 truncate`), and a test sets a 120-character title and asserts the button is
  untouched. At 360 on the style guide's 326px fixture the button is 130px and the title gets about 82px; on the real page, which is
  wider by the fixture's own border, it is about 116px. **This supersedes the CLAUDE.md line that says New source on mobile is "a `+`
  in the source page top bar".** The desktop header is unchanged and proved so: 78 measurements (pixel hashes of every source, panel,
  reader and audio/video section at 1440, 1280 and 1024, light and dark, plus the panel's classes and computed styles) are identical
  before and after.
- **The "too short" line under the count field is red, on desktop and phone, for the quiz and the flashcards.** A real user uploaded
  a short document, found the count control would not respond (every count is disabled), and never saw the grey message saying why.
  **RULING (Sam): red only when the line is a reason generation cannot run.** That is `capacityBlocksGeneration(capacity,
  offerWhatItCan)`: the source can carry no count at all. It is the same condition that leaves the field with nothing to offer
  (a test sweeps capacity 0 to 25 for documents and for audio, video, recording and a picked part, and asserts it equals "the
  line says too short" and "no count can be held").
  - **Red:** "This document is too short for a quiz" / "…for flashcards"; "This audio|video|recording is too short to make a quiz|flashcards
    from. Try one a few minutes long."; "That part is too short to make a quiz|flashcards from. Pick a longer one." (documents below 5;
    timed media only at none).
  - **Not red, and unchanged:** "This document supports N questions|cards" (helper copy: some counts are disabled, generation works),
    "You can make up to N questions|cards from this audio" and "You can make 1 question|card…" (a short file that CAN make some), the
    replace warning, and the capacity-failed alert (already red).
  - **The token is `state/error/text`**, the text-weight red (`state/error/base` is for borders and icons and cannot carry 14px text,
    CLAUDE.md since 22 Sep). Measured on the field's own ground: **5.26:1 light** (`#d02533` on white), **4.84:1 dark** (`#fb3748` on
    `#18181b`). It colours the message only: no red border and no `aria-invalid`, because nothing was entered wrongly.
    `Select` gained a `helperError` prop for this; `invalid` still does what it did.
- **Proved:** `lib/capacity-blocking.test.mjs` (6), `components/SetupMessages.test.mjs` (5), `components/SourceTopBar.test.mjs` (4); a
  browser script (204 checks) for the bar's geometry and the colours at 390, 360 and 1440 in both themes; **29 scratch mutants of the
  rule, the Select, both forms and the top bar, all caught** (28 by the unit tests and source pins, one by the browser script; the
  browser script itself was not mutation-proved for layout, only the pins were).
- **Not proved:** a handset; Safari and Firefox; the real source page's top bar (this is the style guide's fixture); the too-short line
  against a real short upload.

### Read from selection lives in the phone's bottom bar (19 Nov 2026, Sam on a real phone)

The phone draws its own selection menu (Copy, Web search, Share) over a selection, exactly where Grasp's floating "Read from here" sat,
and it cannot be moved. **Built; unverified on a handset.** Phone only (below `lg`); desktop read aloud and the floating menu are unchanged.

- **The control.** In the mobile bar, Read Aloud (`mobileReadAloud` in `SourceBody.tsx`; the desktop `readAloud` is untouched) has one more
  state: with text selected in the reader it reads **"Read from selection"** (same icon, aria-label "Read from selection"). Tapping it does what
  the desktop menu's **Read from here** does: `speak(spoken, from)`, selection cleared, follow mode asked for, same highlighting. With nothing
  selected it is exactly "Read Aloud". **While reading, Stop wins**: a selection never takes the way to end the audio away. Selecting a new
  passage mid-read therefore does not restart from it on a phone (desktop's menu does); say so if that should change.
  "Read from selection" (to the end), not "Read selection" (bounded): the mine-and-flagged choice, matching the status pill's "from your selection".
- **While it shows, the view pair and the page readout step aside.** At 360 the row needs 236px and has 217 with both; the label is not shortened.
  Search and the divider stay. **Mine, flagged.**
- **The floating menu is hidden below `lg`** (`max-lg:hidden` on its element; it still mounts, it is just `display:none`), so two controls never compete.
  Its Copy goes with it: the OS menu has Copy.
- **How the selection survives the tap (`lib/selection-capture.ts`, pure, tested).** It is placed into spoken-text offsets (the existing `targetOf`)
  WHILE it is still a selection, on the debounced `selectionchange` (150ms, handle drags end in no touchend) and on gesture end, and held in a
  store. The press is protected: `onPointerDown` on the button sets `pressing`, and a collapse or an empty settle while `pressing` is ignored
  and cannot clear what is held. The click then `take()`s the held target and never calls `getSelection()`. A collapse with no press on the
  button is the reader clearing the selection, and does clear it, which returns the button to normal. After the press (600ms, so the click lands
  first) `pressEnd` lets go if the selection is gone and nothing took it. A mouse press `preventDefault`s, as the desktop menu does. The store
  keys "nothing here" by publishing reader (`pane`): the style guide mounts many readers and one finding nothing was clearing another's selection.
  The placing work runs only below `lg`.
- **Proof.** `lib/selection-capture.test.mjs` (21: the whole tap sequence in order, the same sequence without protection losing the range, the
  owner rule, snapshot stability, source pins of the wiring). Browser script (56 checks) at 390x844 and 360x800, light and dark, REAL touch taps
  (`touchscreen.tap`) on the real component: the selection collapsed on the tap in every run and the read still began at the selected words;
  Stop shown while reading; Stop returns to "Read Aloud"; clearing the selection returns it; nothing selected reads from the top; no overflow
  at 360; the floating menu present and `display:none`. Desktop: 78 pixel hashes (every source/panel/reader/audio section at 1440, 1280, 1024, both
  themes, plus the panel classes) identical to `HEAD`, and a real mouse drag at 1440 in both themes still shows the three-item menu and Read from
  here still starts at the selection (8 checks). **35 scratch mutants of the store, the button, the bar and the menu: 32 caught first time; two
  survivors were pinned by new tests and re-run caught (the store always notifying, follow mode not asked for); one is reasoned and KEPT:
  removing the gesture-end capture is not observable in Chrome because the debounced `selectionchange` path captures the same selections. It
  stays as a belt for Safari, whose `selectionchange` during handle drags is untested.**
- **What was NOT real touch.** Chrome here did not select text from a touch long-press (it selected nothing in either theme), so every selection in
  the browser run was made by a script range (`Range` + `addRange`); the taps on the button were real touches. A touch-and-drag selection, the
  OS menu itself, and the selection handles were not exercised.
- **Only a handset can settle:** whether iOS and Android Chrome collapse the selection before `pointerdown` reaches the button (if they do, the
  capture has nothing to hold: it is placed earlier, on `selectionchange`, so it should survive, but no handset has run it); whether the OS menu
  covers the bottom bar; whether handle-dragging fires `selectionchange` often enough that the 150ms debounce settles; Safari generally.
- **Existing test changed on purpose:** `NewSourceScreen.test.mjs` pins `text-soft-400` per file, and the phone button copies the disabled state
  (no speech engine) so `SourceBody.tsx` is 2, not 1.

### A screen never shows a working message for work that is not running (19 Nov 2026, Sam's ruling, from the failure-state audit)

**The ruling: silence is worse than an error. A person who sees an error retries; a person who sees a spinner waits.** Three defects the audit found,
fixed with the existing Notice and secondary Button and a sentence the product already had. **Built; not driven in a signed-in session** (see below).

- **`useWatchedRow` now tells its caller when a read fails** (`onError`), when reads work again (`onRecover`) and when `start` rejects (`onStartError`).
  It used to `console.warn` and nothing else, so every waiting screen froze on its last message. **Opt-in: a caller that passes none behaves exactly as
  before** (it still warns), and `lib/row-watcher.ts`'s default is still "report the first failure"; the hook asks for **two failed reads in a row**
  (`FAILED_READS_BEFORE_REPORT`, about 8 seconds at the 4-second poll, UNTUNED) so one dropped poll on a weak connection is not announced as an outage.
  Reported once per streak; `onRecover` fires once, only after a streak that was reported, and never for a watcher that has closed.
- **The one wording is the reset flow's own** ("We couldn't reach the server. Check your connection and try again.", `resetCopy.unreachable`, imported
  in `lib/connection.ts` so the two cannot drift) with the existing "Try again". `components/ConnectionLost.tsx` is nothing but the existing `Notice` and
  `Button`. **No new copy.** Its Try again reads the row now; the watcher keeps polling underneath, so a returning connection takes it down by itself.
- **What each screen shows now (where a working message used to be):**
  - **Summary:** "Writing the summary..." (first batch), the "still writing" line under written sections, and the stalled note (which it overrides: a run
    we cannot see is not "stalled"). Not while its own start is in flight (the optimistic blanking is not an outage). Idle or finished summaries show nothing: no
    poll runs on a terminal row, so nothing can fail.
  - **Quiz and flashcards:** the generating and stalled screens only.
  - **Upload screen (both its watchers):** "Reading your document", "Listening to your audio/video", "Reading your text" and the recording's "Transcribing",
    with the same notice. Starting over clears the flags.
  - **Audio/video reader:** the empty Chapters and Transcripts tabs' "Grasp is still writing this down" / "dividing into chapters" (a slot, `waitLost`, used only while pending).
  - **Link box:** while "adding", a failed read or a failed start ends in the failure it already had for "the service did not answer" ("Couldn't check this
    link"), with its own Try again, which starts over from the preview, as its existing start failure does.
  - **`OriginalNotice` is deliberately NOT changed.** Its "Playback is still being prepared" is bounded by its own upload (this tab) and the clock (the
    ten-minute "left behind" rule), not by a read; it needs no extra state.
- **Defect 1: the upload's job-start.** A `start` that REJECTS (the request never reached the server) was an unhandled rejection in the watcher's subscribe
  callback: the source stayed `pending` and the screen stayed on its working message for ever. The watcher now catches it (`onStartError`), the catch-up
  read still runs, and the upload screen fails the way every other failure there does (`setStatus("failed")` with the error's own text). **`LinkBox`'s
  `start` had the same gap and is fixed the same way.**
- **Defect 2: the summary's Generate.** `startSummary` is wrapped exactly as quiz and flashcards wrap theirs (`catch` returns `{ ok: false, error: "request failed" }`),
  so `starting` clears and the existing failure branch runs ("Summary didn't generate"-style Notice with Try again). It is safe to retry: the server answers 409
  `already_running` to a run that is going and the panel attaches to it.
- **Proof.** `lib/row-watcher-failure.test.mjs` (13) and `components/ConnectionLost.test.mjs` (16: the wiring of every screen, the order of the branches, the
  copy imported not written, the same try/catch shape as quiz and flashcards). **All 1161 existing tests pass UNEDITED** (the one pin that wanted `{...reader}` beside
  `video=` is satisfied by putting the new prop after `onDelete`). **58 scratch mutants, all caught** (the first pass left four, each a test gap, now closed: a recovery
  landing after close, the hook keeping its callbacks current, the summary's `!starting`, the button's click wiring). **The screens that already handle failure are unchanged:**
  every one of the style guide's 57 sections, at 390 and 1440, light and dark (228 screenshots), hashes identical to `HEAD`'s code; the single apparent difference
  (Three-panel layout, 1440 light) varies with page context and is identical to `HEAD` when that section is hashed alone (`c10370f138` on both). The new notice is on the
  style guide ("Connection lost") and was measured at 360, 390 and 1440 in both themes (30 checks): no overflow, 17.18:1 light and 19.03:1 dark, 40px button.
- **NOT proved:** a failing network driven through the real panels. They need a session and the style guide does not mount them with live watchers, so the chain
  (a real failed read, two polls, the screen changing, the connection returning, the screen recovering) is covered by the watcher tests and the source pins, not by a
  browser run. **A session that has really expired was only partly covered:** an expired token makes the read an error (reported), but a read that RLS simply returns empty
  (no session at all) is a `null` row, which the watcher ignored, so that case stayed silent. **SUPERSEDED 22 Nov 2026: it is reported now, see "A row that vanishes, and a sign-in screen that says why".**
- **The orphan `pending` source row. RULED AND BUILT 22 Nov 2026: see "Upload failures" below.** (It was reported here as needing Sam.)

### Upload failures: one screen, a cause for each, a retry that keeps the file (22 Nov 2026, Sam's rulings)

From the frames "Upload failed — retry" (light `5624:6828`, dark `5644:10987`) and "Upload rejected — too large" (light `5624:7036` with the inline line `5626:7058`, dark
`5644:11199` / `5644:11372`). **Built; seen on the style guide at 1440, 390 and 360 in both themes, never through a real signed-in upload (no session here).**

**THE PRINCIPLE (Sam): the sentence never narrates the buttons.** "Try again, or pick a different file" says what the two buttons already say. The sentence says what happened; the
buttons say what to do. **THE STANDING RULE: the raw error text never reaches the user.** It goes to the console (`failWith`, `console.error("[upload] ...")`) and never to the screen.

- **Every failure is sorted into ONE cause (`lib/upload-failure.ts`), and the screen is a function of the cause.** Sam's table, verbatim:

  | Cause | Heading | Sentence | Buttons |
  |---|---|---|---|
  | `connection` (no HTTP answer: a thrown fetch, or a storage error with no status) | Upload didn't finish | The connection dropped. Your file is untouched. | Try again, Choose another file |
  | `refused` (storage answered 400 or another refusal) | Grasp couldn't store that file | That one was refused. Another file should work. | Choose another file |
  | `signed_out` (the action said "Not signed in.", or storage 401 or 403) | You've been signed out | the sign-in-again screen's own sentence | Sign in again |
  | `not_started` (file up, the job did not start) | Grasp couldn't start reading it | Your file is uploaded and safe. | Try again, Choose another file |
  | `unreadable` (the browser can no longer read the file) | That file has moved | Grasp can't open it any more — it may have been renamed, moved or changed. | Choose another file |
  | `known` (the job failed with one of OUR coded sentences) | Upload didn't finish | that sentence | Choose another file |
  | `other` (anything else, including every job failure we do not own a sentence for) | Upload didn't finish | Something went wrong on our side. Try again in a moment. | Try again, Choose another file |
  | too large (413 over OUR limit, or the size check) | no screen: the red line | `<name> is 78 MB. The limit is 50 MB — try a smaller file, or split it in two.` with the limit of the file's kind | none |

  **413 is split by what we know.** On a file over OUR limit for its kind it is the too-large line with the real limit. On a file INSIDE our limit it is `refused`, because storage has a
  stricter cap of its own that we cannot name, and stating our 50 MB to someone holding a 40 MB file would be false (**Sam's rule was "use the too-large wording with the real limit"; this is the one case
  where the real limit is not known**). 401 and 403 go to `signed_out`. A "connection" error that was really the browser failing to read the file is told apart by reading one byte of it
  (`fileIsReadable`).
- **"Dropped at 62%" is NOT built.** `uploadToSignedUrl` reports no progress, so there is no percentage to quote. Upload progress is a separate piece of work for Sam to decide on its own merits.
- **Only our own sentences are shown for a failed job.** `KNOWN_FAILURE_CODES` (and any `link_*`) are the codes whose `error_message` we wrote for the reader; the rest (`download_failed`,
  `extract_failed`, `transcription_failed`, ...) can carry a parser's or a database's own text and are `other`. A test checks every known code is one the functions write.
- **Try again retries the UPLOAD ITSELF, never the empty picker.** `lib/upload-transfer.ts` (pure, dependencies injected, tested and mutated): the screen holds the file (a `File` is a reference to the
  file on disk, not a copy), the ticket and, for audio and video, the squeezed copy as a Blob. A retry reuses the SAME row and the SAME token (good for two hours) and sends the bytes; with the file up it
  restarts the JOB on the same row and uploads nothing (`restartJob`). **The squeezed copy is held and never made twice** (Sam: a failing connection means several retries, and nobody waits a minute each
  time). Measured size of the held Blob: a two-hour file squeezes to **20.4 MB** (`npm run check:squeeze`, CLAUDE.md "Audio slice two"), which the squeeze had already built in memory; holding it is not a
  memory risk, so the re-squeeze fallback was not needed. Nothing is held across a reload (the picker comes back). A token that has expired after hours of retries answers 401 or 403 and reads as "signed out",
  which is Sam's mapping and slightly wrong for that rare case.
- **THE ORPHAN ROW (Sam's ruling).** The file never reached storage: the row is DELETED (nothing to retry, nothing to show). The file is up and only the job failed: the row is KEPT.
  When the row is deleted: storage refused it (400, 413), the file moved, and when the person abandons the upload (Choose another file, or leaving the screen while it is failed). It is NOT deleted for a dead
  session (the delete would fail too) or while a retry is still possible. **A delete that cannot be made is kept and retried** (`lib/orphan-rows.ts`: 5, 10, 20, then 30 seconds, at most 8 tries in a row, and at
  once on the browser's `online` event), by a queue that lives for the TAB, so leaving the upload screen does not drop it. "Already gone" and "Not signed in." count as done.
- **THE READ FILTER IS GONE (SUPERSEDED 23 Nov 2026: see "A stuck source says so, and opening it checks the file" below).** It hid a `pending` row an hour old from the Library, Home and Recent. It could not tell an orphan from a row whose file IS up, so it hid people's own uploads. Every source shows again, as before 5199dc6.
- **The source page offers the retry (REWORKED 23 Nov 2026: it now checks the file first, see below).** A `pending` row older than **two minutes** (`PENDING_RETRY_AFTER_MS`: younger than that an upload may still be
  arriving) opens `UnfinishedSource`: the same failure screen ("Grasp couldn't start reading it" / "Your file is uploaded and safe.") with Try again, which calls `startPendingSource` (the start its kind uses:
  `extract-document`, `ingest-text`, `transcribe-source`, `ingest-link`; a row no longer `pending` has nothing to start). No Library marker, no new word, no frame.
- **Divergences from the frames, all approved by Sam and following rules already set:** the buttons are the dark primary and the grey secondary, not the frame's orange (New source is the one orange button); the
  sentence is `text/sub-600`, not `soft-400` (2.63:1); the badge's disc and the inline error's ground are `bg/weak-50` with the error carried on `state/error/base`, because `state/error/lighter` inverts to a solid
  block in dark; the inline error's text is `state/error/text` (4.82:1 light, 5.20:1 dark, measured on its own ground), where the frame's `state/error/base` is 3.35:1.
- **Scope kept narrow.** Only the too-large line uses the new box; the other inline picker errors (unsupported type, the wrong-pill sentences) keep their plain red line, since only that frame was drawn. The Record
  tab keeps its own screens and its own copy; the only change there is that no raw error is passed to them.
- **Existing tests changed on purpose, each a pin on code this moved (a behaviour change carries its tests):** the seven pins that read the upload screen's source (`ConnectionLost`, `DocumentFiles`, `PastedText`,
  `UploadPills`, `squeeze`, `video`) now name `makeTicket`, `h.blob`, `runAudio`/`sendDoc`, `failWith` and `setTooLarge`; the video rule ("the file a reader chose is never on the wire") is pinned more strongly (the audio path
  never names the document blob). No assertion about the document path's behaviour was loosened.
- **Proof.** `lib/upload-failure.test.mjs`, `lib/upload-transfer.test.mjs` (the retry and the orphan rules run for real with fakes), `lib/orphan-rows.test.mjs`, `lib/stale-pending.test.mjs`,
  `components/UploadFailed.test.mjs` (every cause rendered, plus the wiring pinned as source). **Scratch mutants: 98 of the cause sorting, the transfer and orphan rules, the queue, the read filter, both screens, the upload screen's wiring, the source page and the start action, all caught; 100 were written and the first pass left NINE alive: seven were real test gaps (a test that built its script from the mutated constant, handlers the markup could not show, a rendered condition pinned only by the order of strings) and are closed, and TWO are known equivalents, recorded in the runner and not run (`Number.isFinite(made) &&` before a comparison that is already false for NaN, and clearing the ticket inside `makeTicket`, which is only called when none is held).** Every other style guide block is pixel-identical to a HEAD worktree
  (direct canvas comparison), apart from the known-animated Quiz and Flashcards sections and the Offline banner block, which sits directly below the new block and differs at a maximum channel delta of 2.
- **NOT proved:** a real upload through a signed-in session; a real dropped connection mid-upload (the transfer rules are proved with fakes; `context.setOffline` cannot reach a signed-in page here); the real storage
  errors' `status` values (read from storage-js's source: `StorageApiError` carries one and `StorageUnknownError` does not, not observed against this project); `functions.invoke` failing in the ways assumed;
  a real orphan row being hidden by the PostgREST `or=` filter (the SQL it means is simple, its syntax is the claim filter's cousin and is not proved against PostgREST); Safari and Firefox; a phone.

### Upload progress: a real number, and an honest wait (1 Dec 2026, Sam's rulings; option A)

**Built; the request and the errors proved in a real Chrome against a local mock storage server; never through a real signed-in upload (no credentials here), never on a real Lagos connection.**

- **`uploadWithProgress(path, token, blob, opts)`** (`lib/upload-progress.ts`, wired in `lib/upload-progress-client.ts`) sends THE SAME REQUEST storage-js's `uploadToSignedUrl` sends, through an XMLHttpRequest (the one primitive that reports upload progress; `fetch` cannot): `PUT <project>/storage/v1/object/upload/sign/sources/<path>?token=`, headers `apikey`, `authorization: Bearer <session token, else the key>`, `x-upsert`, and a multipart body of `cacheControl: 3600` then the file under an empty name. It returns storage-js's `{ error }` shape (`StorageApiError` with `status`, `statusCode` taken from the body's `statusCode`, else `code`, else the status; `StorageUnknownError` with NO status for a dropped, refused, timed-out or aborted request), so `storageVerdict` maps 400, 401, 403, 413 and a lost connection exactly as before. **Swapped at all five call sites**: the document and pasted text (`sendDoc`), the squeezed audio/video copy, the video thumbnail, both recording uploads (one `send` helper) and the background listening copy. The avatar upload (Settings) is NOT one of them and still uses storage-js. **Nothing above `send` changed**: `lib/upload-transfer.ts` does not know about progress (a test pins it), so the held file, the same-row-and-token retry, the orphan-row deletion and the held squeezed Blob are as they were.
- **THE 99 PROBLEM.** `upload.onprogress` counts bytes handed to the OS send buffer, which on mobile data can run ahead of the network. The shown number is whole percents, **capped at 99 until the response has arrived, and 100 only then** (`displayPercent`); a failed request never reports 100. Proved with the network throttled to 4 MB/s and a server that answers 900 ms after the last byte: the bar reached 99, waited, and read 100 only with the response.
- **THE PROOF (`npm`-less browser check, scratch, 88 checks):** storage-js's own `uploadToSignedUrl` and `uploadWithProgress` were run against the same local server from the page, and the server compared the two requests: same method, path, token (the only query parameter), `apikey`, `authorization`, `x-upsert`, same multipart parts (`cacheControl 3600`, the file under `""`, same type and size). The errors were compared for 400, 401, 403, 413 and a 500 with a non-JSON body (same name, status, statusCode and message) and for a dropped connection (both have no status). **NOT compared: the real Supabase storage.** The mock proves the request is the one storage-js sends, not that this project accepts it; the first real upload is that proof. **The `/styleguide/upload-progress` page** holds the hook (`window.__upload`) and the five bar states.
- **WHAT EACH PHASE NOW READS AS.** *Squeezing* (unchanged): "Getting your file ready" / "Squeezing it down so it uploads quickly." with the real bar. *Uploading* (changed): the title "Uploading", then **only the number** ("63%") and the bar; **"Getting your file across. This part is quick." is gone** (untrue on a bad connection) and **no new sentence was written**. *Reading / listening / transcribing* (bar changed, words kept): "Reading your document" / "Reading your text" / "Listening to your audio|video|recording" with their existing lines, and an **indeterminate bar** (a 40% segment travelling the track) instead of an empty track, which read as nought per cent and stuck. A recording shows squeeze 0-100, then upload 0-100 for its second file; its first upload (the raw recording) is the same screen.
- **`ProcessingState`** gained `showPercent` (the number where the line goes), `role="progressbar"` with `aria-valuenow` (absent when indeterminate), and the indeterminate state. **It is shared, so the indeterminate bar also appears on the Summary panel's working screens, the unfinished-source screen and the style guide's block** (every place that passed no value and drew an empty track). Under `prefers-reduced-motion` the segment does not travel: the whole fill sits at 35% strength, which says "working" and not a number.
- **Not progress, by design:** the background listening copy and the thumbnail show nothing (the copy uploads after the reader has been taken on; the thumbnail is a few kilobytes). Job start and transcription have no honest number (`transcripts.phase` is two coarse values).
- **TUS IS NOT IN THIS SLICE (Sam).** `tus-js-client` is not a dependency (a test pins it) and nothing is built toward it. Decide resumable uploads after Sam has used this on a real Lagos connection.
- **Proved:** `lib/upload-progress.test.mjs` (16, with a fake XHR), `components/UploadProgress.test.mjs` (12); the source pins of seven older tests moved on purpose from `uploadToSignedUrl` to `uploadWithProgress` (`DocumentFiles`, `squeeze`, `video`, `MediaVideo`, `UploadFailed`, `Recorder`, `ConnectionLost`) and `squeeze.test.mjs` now expects `line: ""` for the upload. **58 scratch mutants** of the percent, the request, the error shape, the XHR events, the bar and the wiring: the first pass left five alive (rounding against flooring, the `statusCode` fallback, the `lengthComputable` guard, the `upsert` default, the segment's width), each a test gap, now closed and re-run caught; one mutant's target text had been superseded by another (reported as a skip, covered by its successor). Browser: the bar's five states at 1440, 390 and 360 in light and dark (no overflow, the number is 4.5:1 or better), and reduced motion.
- **Not proved:** a real signed-in upload; a real slow connection; Safari and Firefox (XHR upload events are standard, not seen there); that the storage URL is always `<project>/storage/v1` (storage-js builds it so for this client; compared against the mock, not against a project that routes uploads elsewhere).

### A stuck source says so, and opening it checks the file (23 Nov 2026, Sam's ruling; REPLACES the 22 Nov hour filter)

**Built; verified on the style guide at 1440, 390 and 360 in both themes; never against a real stuck row (no session here).** The principle: we stop asking "is the file up?" for every row in a list and ask it for the ONE source somebody opens. Nothing is hidden, nothing is lost, no migration, no view over `storage.objects`, no stamp column.

- **Why the filter had to go.** `raw_path` is only ever set for recordings and, like `storage_path` and `transcribe_path`, is written at TICKET time, before a byte is sent. No column on a `sources` row says "the file is up"; only Storage knows. So "pending, no file, older than an hour" is not expressible in a list query (verified against the schema and the actions), and the hour filter hid real uploads. The `or=` filter parsed on the live PostgREST (200; malformed forms 400); the set it returned could not be checked without a session.
- **Stuck** (`lib/stuck-source.ts`, `isStuck`): `status = 'pending'` AND older than `PENDING_RETRY_AFTER_MS` (two minutes). A younger pending row is unchanged. The clock is a default argument (the lint rule `react-hooks/purity` forbids `Date.now()` in a server component).
- **The label** is "Didn't finish" (`STUCK_LABEL`, Sam's words) in the existing NEUTRAL chip (`bg/weak-50`, `text/sub-600`, 7.2:1 in dark, never red). On a Library row it sits first among the activity chips (inline beside the name from `md`, on the second line on a phone); on a Home card it is the chip row. **The sidebar's Recent shows every source and carries no label**: the list comes from the app layout, which does not re-render on navigation, so an age-derived label there would go stale. No frame: Sam will draw the real one.
- **What a `failed` row shows today in these lists: nothing distinguishing.** The Library and Home never selected `status` before this; a `failed` row looks exactly like a `ready` one with no chips. Not changed (Sam may want the same label there).
- **Opening a stuck source asks Storage** (`lib/source-file.ts`, `sourceFileState`), only inside the stuck branch of `app/(app)/sources/[id]/page.tsx`: one `storage.list(folder, { search: name })` matched on the EXACT name, one HTTP request to Storage in the app's region, on a page that is already an exception. The object is the one the job reads: `transcribe_path` when set (audio, video, recording), else `storage_path`. Never asked for a normal source or for a row in a list (a test fails if a list or the sidebar touches it).
  - **file up:** "Grasp couldn't start reading it / Your file is uploaded and safe." with Try again (the 22 Nov screen).
  - **file not there:** `never_arrived`: "Upload didn't finish / The connection dropped. Your file is untouched." and ONE button, Choose another file. No retry (nothing to retry), no delete (the Library menu's job).
  - **the check itself failed:** neither sentence is claimed: the `other` screen ("Something went wrong on our side. Try again in a moment.") and Try again asks again.
  - **a link has no file:** nothing is checked and it keeps the "not started" screen, whose wording ("Your file...") is the upload screen's and a little odd for a link. Not changed.
- **When the job starts by itself** the page clears: `UnfinishedSource` now watches the row from the FIRST frame (it used to watch only after Try again, so a slow upload whose start call landed after two minutes left the false screen up). `ready` fetches the page again, `failed` shows the job's own failure, anything else between is the working screen. **In the lists** the label goes the next time the page is rendered (a visit or a refresh): the lists are not live.
- **Proof.** `lib/stuck-source.test.mjs`, `lib/source-file.test.mjs`, `components/UnfinishedSource.test.mjs`, and the never-arrived cases in `lib/upload-failure.test.mjs` and `components/UploadFailed.test.mjs`. The old `lib/stale-pending.*` is deleted. Style guide block "Stuck sources".

### Four small ones: a failed row's label, a link's wording, the expired-token read, and the OTP countdown (23 Nov 2026, Sam)

- **A `failed` source says so in the lists.** `FAILED_LABEL` = "Couldn't read it" (Sam's words), the same neutral chip as "Didn't finish", never red; Library and Home select `status` and pass `failed`. The chip is 102px wide and one line at 360, 390 and 1440 (6.54:1 light, 7.24:1 dark), so no shorter wording was needed. Sidebar Recent carries neither label (layout data, see above).
- **A link has no file, so its "not started" screen makes no claim** (`link_not_started`): heading "Grasp couldn't start reading it", no body, one button Try again. Nothing is said about what was saved: nobody knows what a link holds at that point. `UploadFailed` leaves the paragraph out when the body is empty.
- **The expired-token read.** PostgREST's error reference names `PGRST301` (401, "JWT couldn't be decoded or it is invalid") and `PGRST303` (401, "JWT claims validation or parsing failed", which is where `exp` is checked). So `isJwtRejected` maps on those two CODES and `lostFromError` answers "You've been signed out." for them; a refused token does not ask the offline monitor to check the network. **What is established and what is not:** the docs never use the word "expired", give no example body, and a real expired-token response could not be obtained (a token with a valid signature and a past `exp` cannot be minted without the project's key; a forged one answers `PGRST301 "No suitable key or wrong key type"`, observed against the live project). The mapping is by documented code, never message text, and `{message: "JWT expired"}` or a bare 401 without a code stays "couldn't reach the server". If Supabase's gateway answers an expired token in another shape, that shape is not covered. The old pin that `{ code: "PGRST301" }` was "unreachable" was changed on purpose.
- **OTP resend countdown: BUILT (23 Nov 2026, later the same day; Sam confirmed 60 seconds from Supabase's rate-limit documentation: the per-address cooldown on the OTP, signup-confirmation and password-reset endpoints).** `lib/auth/resend-cooldown.ts`; frame "OTP — resend countdown". The line "You can ask for a new code in 0:42" (m:ss) replaces "Didn't get it? Resend code" under the code boxes and above Verify while it runs, in `text/sub-600` (7.13:1 light, 6.74:1 dark; the frame's soft-400 is the 2.63:1 token). The time is held as the INSTANT it ends and re-read every second and on `visibilitychange` (a background tab's timer is throttled), never counted down. It starts on arrival (a code was just sent) and again after every resend that WENT OUT. **Where:** there is ONE "Resend code" link, in `OtpForm`, mounted by signup `/verify`, the password-reset code step (`ForgotPasswordFlow`) and the style guide's `ResetFlowPreview`; all three get the countdown. The reset flow's own "Send a new code" after a timed-out session and the expired-state button inside `OtpForm` (unreachable: nothing sets "expired") are not resend LINKS and were not changed. **A refusal is shown, not swallowed:** a resend that returns an error shows it in the existing alert and the link STAYS (no timer restarts on a refusal). **The tension, stated:** the password-reset flow answers every resend as "sent" by the 11 Nov enumeration rule (a per-address refusal would reveal which addresses have accounts), so a server refusal there cannot be shown; only "couldn't reach the server" can. Signup shows Supabase's own refusal text as it always did. Proved in a real Chrome with a controlled clock at 1440, 390 and 360 in both themes (1:00, 0:42, 0:01, link back at 0), and the existing reset previews are pixel-identical to HEAD.

### Document — half loaded: skeleton, a notice that keeps the pages, and a retry (23 Nov 2026, Sam's rulings)

Frame "Document — half loaded" (light `5624:8520`, dark `5644:12806`; the notice is "Inline error — document truncated" `5629:6990` / `5644:12946`). **Built; driven in a real Chrome at 1440, 390 and 360 in both themes against a real 40-page PDF served from a local server; never against a real signed-in source page (the Document view needs one) or a real dropped connection.**

- **The words (Sam's, final).** Heading "Only 40 of 192 pages loaded"; body "The connection dropped while the rest was downloading. Summary, quiz and flashcards still cover the whole document."; button "Load the rest". **The frame's second sentence ("Quiz and flashcards will only cover what you can see until it finishes") was untrue and is replaced by the fact:** the generators read the text extracted from the WHOLE file at upload, so the Document view's download changes nothing about them.
- **The count is "pages you can open"**: the pages the viewer measured before the load stopped, out of the file's page count. Not bytes, not a percentage.
- **"The connection dropped" is said only when the failure looks like a connection** (`isConnectionError`: a browser reporting offline, a `TypeError`, pdf.js's `UnexpectedResponseException` with status 0, a `NetworkError`, or fetch-style message text). Any other cause (a page that will not parse) gets the second sentence alone, which is true either way. **That classification is from pdf.js's documented error shapes, not from an observed real drop.**
- **A load that stops part-way keeps the pages it measured** and the notice follows them; "Load the rest" runs the whole load again and holds the button (disabled, `aria-busy`, no new words) while it does; the pages on screen stay until the new load finishes.
- **A load that gets nothing** is a heading ("The PDF could not be rendered") and Try again, no body, the link screen's shape. **The raw error no longer reaches the screen: it goes to the console** (`[pdf] the document did not load completely:`). It used to print the library's own message.
- **Loading is a page-shaped skeleton with no words** (two blocks, `motion-safe:animate-pulse`, hidden from assistive tech; the busy state is on the container). Nobody drew this state; Sam will.
- **Colours follow the other inline errors, not the frame (DIVERGENCE for the frame to catch up with):** neutral ground (`bg/weak-50`), the error on a `state/error/base` border and mark, the heading in `state/error/text`. The frame's `state/error/lighter` ground inverts to a solid block in dark and its 16px `state/error/base` heading is 3.35:1. The button is the dark primary (New source is the one orange button).
- **The frame's button icon (`upload-square-01`, `5629:6997`) is not exported**, so the button is its label only until it is.
- **What could not be reproduced, and what that means.** With pdf.js a drop usually fails the WHOLE load: the page dictionaries sit with the cross-reference data fetched when the document opens, and the measuring loop is fast, so a real "some pages open, the rest do not" is rare and I could not produce it by cutting a connection (every cut gave all or nothing). The partial state was driven with a PDF whose page tree has one entry pointing nowhere (pages before it open, the one at it does not: 20 of 40). So the common real outcome of a drop is the "nothing loaded" notice with Try again, and a half-loaded state may be reached only by some PDFs. Whether Sam's own 152-page file ever shows it is unknown.
- **`/styleguide/pdf?url=<address>`** (closed on a deployed site with the rest of `/styleguide`) is the real Document view pointed at any PDF, so these states can be driven. The style guide block "Document — loading, half loaded and failed" has static previews.
- **Proof.** `lib/pdf-load.test.mjs` (10), the two document-reader hash pins in `MediaReaderPin.test.mjs` and `MediaRange.test.mjs` moved on purpose (PdfDocument changed), 31 scratch mutants (2 survivors, one an equivalent: `opened` cannot exceed `total`, so `total === 0` implies `opened === 0`; one a real gap, the disabled assertion matched the CSS class, now fixed and caught). Existing blocks (document text, reader toolbar, paste text, source chrome, pinned audio) pixel-identical to HEAD in 20 comparisons.

### The sidebar's Recent list stays current (23 Nov 2026, Sam's rulings)

**Cause (measured on this Next, 16.3.5):** the Recent list is fetched by the app LAYOUT, and a navigation does NOT re-render a layout (a `router.push` left the layout's render stamp unchanged), so a new, deleted or retitled source did not reach it until a reload. Home and Library fetch in their own pages, which is why they were fresh. **Built; verified end to end in a real Chrome (1440, 390, 360, both themes) on a scratch rig that rendered the REAL `AppShell` and sidebar from an in-memory source store with server actions shaped like ours; never against the real signed-in app. The rig was deleted.**

- **Created and deleted: `revalidatePath("/", "layout")` in the actions** (`revalidateRecent` in `app/(app)/actions.ts`): `createUpload`, `createAudioUpload`, `createRecordingUpload`, `createTextUpload`, `createLinkSource`, and `deleteSource` (which also deletes the orphan rows of failed uploads). It runs after the row exists / is really gone, never on a failure return. **Measured:** a server action that revalidates the layout re-renders it INSIDE the action's own response, so it costs no extra request and the page does not move.
- **Late titles: no subscription** (Sam: a live channel on every page for every user is too much machinery for a label that is wrong for a few seconds). The sidebar carries none (a test fails if it grows one). Two paths, both already-existing watchers:
  - **Opened while the job runs** (audio, video, recording): `MediaReaderLive` already `router.refresh()`es when the transcript row settles, and a refresh re-renders the whole route INCLUDING the layout (measured). The title step runs before that, so the sidebar comes with it. Nothing new.
  - **Upload screen to the source** (text, Word and text files, audio, video, recording are named from their content seconds after the row is made): `DocumentUpload`'s watcher sees `ready` and used to `router.push` straight to the source, leaving the old title in the sidebar (reproduced). It now calls the `refreshRecent` action FIRST and then navigates (`lib/refresh-then-go.ts`), **bounded to 1.5 s** so a slow link or a failed action cannot hold anyone back from the source they were waiting for, once per source (an event and a poll can both deliver the same ready row).
- **Why not `router.refresh()` after the push** (measured, and the thing Sam said to stop for): push-then-refresh fetches the source page TWICE (a document's page carries its whole text across the slow link) and the sidebar title swaps a moment after the page appears. Action-then-push is one small request (the upload page, re-rendered) and one navigation, and the sidebar is right when the source opens. The cost is one round trip before the navigation, bounded as above. **Not measured:** that round trip on a real mobile connection (locally it was under 120 ms).
- **What the three stale cases do now:** a new source appears in Recent as soon as its row is created (pending, under the file name; a failed upload's orphan row is deleted by the same action and leaves again); a deleted source leaves at once, so it no longer waits to 404; a late title is right when the source opens from an upload, and updates by itself on a source being watched while it processes. **Still stale, by ruling:** a title that lands for a source Sam is NOT looking at waits for the next navigation that re-renders the layout; the Library and Home are unaffected (their own pages).
- **Proof.** `lib/refresh-recent.test.mjs` (11), 23 scratch mutants (every action's revalidate removed in turn, the hand-off's order, bound, error handling and once-per-source guard; three survived on the first pass, one a skip with wrong search text and two real pin gaps, all fixed and caught). Existing screens: the sidebar, New source, paste, links and delete blocks are pixel-identical to HEAD in 27 of 28 comparisons; the 28th (Sidebar, 1440 light) differs by 39 pixels at a maximum channel delta of 1 with no sidebar code touched, which I read as anti-aliasing noise.

### Settings, slice one of four: the route, the shell and Theme (25 Nov 2026, Sam's rulings)

Frames `Desktop - 149` (General Settings, light `393:26389`, dark `426:36234`) and `Settings profile settings` (`393:26193`). **Built; driven on the style guide in a real Chrome at 1440, 390 and 360 in both themes (182 checks); never through a real signed-in session (no credentials here), and there is NO DOOR INTO IT yet: see "Not reachable" below.**

- **THREE sections, not the frames' five:** Profile Settings, General Settings, Privacy & Security (`lib/settings.ts`, `SETTINGS_SECTIONS`). **Notifications Settings and Subscription are ruled out of v1** (no notification system, no storage quota, no pricing: they would be toggles and a meter that do nothing) and must not appear; a test fails if either word reaches the list. `built` is the one switch a slice flips: **only General is built**. Profile and Privacy are listed but are not links and have no route, so there is no empty shell to look broken. Desktop: a disabled tab (`aria-disabled`, `text/soft-400`, `title="Not available yet"`). Phone: a row that says "Not available yet" (the phrase Home's tiles use, true while the slice is unbuilt). Slices two and three set `built: true` and add the page.
- **THE NAV IS A ROW OF TABS UNDER THE HEADER, NOT A LEFT-HAND COLUMN.** The brief said left-hand; the frame, which this takes layout from, draws it across the top, so that is what is built. Sam to say if he wants a column. The sidebar the frames show (with Projects and Search) is stale and not used: the real `Sidebar` is.
- **Routes:** `/settings` (a phone: the list of sections; a desktop: General itself, with General's tab marked, one URL and two shapes decided by CSS because a server render cannot know the screen) and `/settings/general`. `app/(app)/settings/layout.tsx` is a thin wrapper over `SettingsChrome` (the header, the tabs, the body, the phone's back control), which reads the route in one place (`usePathname`) and hands it to `SettingsChromeView`, the pure markup the tests and the style guide render.
- **Phone:** no tab row. `/settings` is a list (`SettingsList`: the Library row's shape, the `arrow-right-02` chevron); a section opens with a back control (`arrow-left` + "Settings", 42px, to `/settings`) and its own title; the page header ("Settings Page") heads the list only. The app's top bar says "Settings" (`MobileNav` `TITLES`). No frame exists for any of this: Sam approved a plain treatment from existing patterns.
- **Theme: ONE SOURCE OF TRUTH, reported first as asked.** Theme switching already lived in the sidebar (`ThemeSwitch`, in the account block, on desktop and in the phone drawer) over the module store in `lib/theme.ts` (`localStorage` key `grasp-theme`, `useSyncExternalStore`). **Settings is the same control in a second place, not a second implementation:** both go through the new `useTheme()` (`lib/use-theme.ts`), a window onto that one store, and neither touches `lib/theme.ts` directly (a test fails if one does). The OS-follow listener for System moved out of `ThemeSwitch` into that hook (moved, not copied), so any screen that shows the theme keeps the promise on its own. Verified in a browser: a card click moves the sidebar's switch, a sidebar click moves the card, exactly one card is checked, it survives a reload, and System follows `prefers-color-scheme` both ways.
- **Theme applies the moment a card is chosen, so General Settings has NO Save and NO Discard** (the frame's buttons are for the whole page's form; with Theme the only setting there is nothing to save). They come back with the first setting that needs them (Profile). Language, Timezone, Time Format and Date Format are not built and not drawn greyed out (there is one language and nothing in Grasp shows an ambiguous date).
- **The three cards:** real radio inputs (one group, one tab stop, arrows select), a picture above a labelled radio, "Light mode" / "Dark mode" / "System Preference". Selected: `orange/500` border, `orange/50` row, `text/on-primary` ink (dark ink on a tint that does not invert, in both themes; the frame binds `static/static-black`, which does not exist here), an orange disc with the exported `check` tick. Three columns from 560px, stacked below.
- **FRAME DIVERGENCE FOUND, for the design to catch up with: the dark frame draws the thumbnails INVERTED** (the "Light mode" card shows a DARK window and "Dark mode" a LIGHT one), because the thumbnails bind tokens that invert. A picture of a theme has to look like that theme on either page, so each is drawn inside a `light`-scoped wrapper from the tokens whose light values are light and dark. **This is a second use of `.light` outside the style guide** (CLAUDE.md said "nowhere else"), and the reason is the same one that justified the first. System is the light window with the right half of the dark one clipped over it, as drawn. The picture's 2px and 4px corners are its own geometry, not steps of the radius scale (like the logo's 10.667).
- **Icon:** the header's `settings` glyph exported from the frame's own node `393:26503` (`public/icons/settings.svg`, `fill` swapped for `currentColor`, nothing else touched).
- **NOT REACHABLE: there is no way into Settings from the app.** **SUPERSEDED the same day: the account menu is the door, see "The account menu" below.**
- **Proved:** `lib/settings.test.mjs` (6) and `components/Settings.test.mjs` (20); **48 scratch mutants** (the sections and their `built` flags, a Notifications section added, the active-path rule, the System listener, the store wiring of both controls, the cards' selection and `onChange`, the radio group, the pictures' scope and colours, the selected ink, a Save or a Language line added, the tabs on a phone, the disabled items, the back control, the list, the top bar's titles, a Settings item slipped into the sidebar), all caught after five survivors were closed (a path edge, two wiring pins, an `onChange` walked through the element tree, the grid). The existing style guide is **pixel-identical to HEAD at 1440 and 390** (both themes sit in the one page): the only existing screen this touched is the sidebar's switch. `components/NewSourceScreen.test.mjs`' soft-400 list gained two entries (the disabled tab and the disabled row), each a deliberate low-contrast use.
- **Not proved:** the real route behind a session (it redirects to sign-in as it should: `/settings` 307s to `/login?next=%2Fsettings`); the phone's top bar title on the real route (pinned as source, not rendered); a handset; Safari and Firefox (`has-[:focus-visible]`, `clip-path`).
- **Preview:** `/styleguide/settings?at=/settings` and `?at=/settings/general` render the real frame inside the real shell with made-up data (closed on a deployed site with the rest of `/styleguide`).

### The account menu: the door into Settings, and the one way to sign out (25 Nov 2026, Sam's rulings)

Frame "Account menu — open" (light `5635:8258`, dark `5644:17393`; the menu `5637:7361` / `5644:17787`). **Built; driven on the style guide in a real Chrome at 1440, 390 and 360 in both themes (138 checks, with real touch taps on the phone); never against a real sign-out (no credentials here).**

- **THREE things, not the frame's five:** who is signed in (name and email, as drawn), **Settings** (a link to `/settings`), **Sign out**. Dropped: "Keyboard shortcuts" (every shortcut was removed from the product), "Help and feedback" (no help content, no feedback channel: an item that opens nothing is what Grasp has spent weeks taking out) and "Appearance" (a third place that sets the theme; the sidebar switch is directly above and Settings owns it). Tests fail if any of the three words returns.
- **WHERE SIGN OUT LIVED, AND WHERE IT LIVES (reported as asked).** Before: the sidebar's account row WAS the sign-out (a `<form action={onSignOut}>` around the whole row, one tap, labelled "Sign out" by `title`), the same row on a desktop and in the phone drawer, and below 1024px the drawer was the only route out of the app. It was a stand-in until this menu existed (its own comment said so). **Now the row only opens the menu and Sign out is a button inside it: still exactly ONE way to sign out, one tap further away.** It did not become a second way. A test fails if the sidebar grows a form or a "Sign out" again, or if any other component renders one. **A consequence worth knowing: signing out is now two taps, which on a phone means hamburger, row, Sign out.**
- **Behaviour (`components/AccountMenu.tsx`).** The row is the trigger (`aria-haspopup="menu"`, `aria-expanded`). The menu opens ABOVE the row, the row's width, over the theme switch and Recent (as the frame draws). It closes on Escape (focus returns to the row), a press outside, a route change (choosing Settings navigates; the drawer closes with it) and a second press on the row. Opening focuses Settings; ArrowUp/ArrowDown (wrapping), Home and End move. **The open state is the route it was opened on**, the drawer's own pattern, which is what closes it on navigation.
- **ON A PHONE (the frame draws only the desktop case): the same component renders in the drawer, nothing else was invented.** Items are 44px tall below `lg` (37px from `lg`, the frame's); the menu is the row's width (272px in the 296px drawer) and stays inside the drawer and the screen (measured at 390 and 360). The outside press is read on `pointerdown`, which fires for a finger, so a tap on the drawer's scrim closes the menu in the same gesture and the drawer is never found reopened with the menu open (driven with real touch taps). **Escape is caught in the capture phase and stops there**, because the drawer listens for Escape too: found by the first run on a narrow window, where Escape closed the drawer under the menu and left focus on a hidden control.
- **Where it departs from the frame (each a divergence for the frame to catch up with):** the email is `text/sub-600` (the frame's `soft-400` is 2.63:1, the ruling of 14 Nov); "Sign out" is `state/error/text` (the frame's `state/error/base` is 3.35:1 and cannot carry 14px text); the items are 14/20 (`onest-medium-xs`; the frame's 13.5 is not a step) at radius 10 (the frame's 9 is not on the scale). The shadow is the frame's (`0 14 34` at black 16%); in dark the menu is the sidebar's own ground, set apart by its hairline and the shadow, as drawn.
- **The Settings nav's `built` flag: nothing to flip.** General has been `built: true` since slice one, so the Settings link leads to a section that works; Profile and Privacy stay `built: false` (disabled) until their slices.
- **Proved:** `components/AccountMenu.test.mjs` (12); **31 scratch mutants** (every attribute, the placement and width, the colours, item height, the route-derived state, `pointerdown` against `mousedown`, the capture-phase Escape and its `stopPropagation`, initial focus, Home/End, wrapping, close on choose, toggle, the sidebar wrapping the row in a sign-out form or dropping the action), all caught after five survivors were closed (one mutant had hit a comment instead of the code; a dead `returnFocus` parameter was deleted; the sign-out action wiring, the dropped words in the sidebar and the Escape-focus pin were added). The closed account row is **pixel-identical to HEAD** (the whole style guide at 1440 and 390, both themes). `NewSourceScreen.test.mjs`' pin for the account email's class now points at `AccountMenu.tsx`.
- **Not proved:** a real sign-out through Supabase from the menu (the style guide's action is a no-op); a handset (touch was emulated in Chrome with real tap events); Safari and Firefox; a screen reader.
- **Preview:** `/styleguide/settings?at=/settings/general` renders the real shell, sidebar and menu with made-up data.

### Send feedback in the account menu, and a mailto that may do nothing (25 Nov 2026, Sam's ruling)

Added to the account menu (above). **Built; driven in a real Chrome at 1440, 390 and 360 in both themes with the address switched on (122 checks, real touch taps on the phone); the address itself is NOT SET, see the first bullet.**

- **THE ADDRESS IS ONE CONSTANT AND IT SHIPS EMPTY.** `FEEDBACK_ADDRESS` in `lib/feedback.ts` is the only place the address is written (a test fails if any other file contains `mailto:`), so changing it when the domain arrives is a one-line edit. **The brief's address was an unfilled placeholder, and Sam ruled "build it, leave it empty":** while the constant is empty (or not `something@something.tld`) **the Send feedback item is not shown at all**, because a menu item that opens nothing is what Grasp has spent weeks taking out. **Until Sam sets the constant the menu is exactly Settings and Sign out.** Setting it is all it takes.
- **The item is "Send feedback", not the frame's "Help and feedback"** (there is no help content, and "Help" promises one). Order, as drawn: name and email, Settings, Send feedback, Sign out, a separator after the header and before Sign out. It is a `mailto:` link with the subject "Grasp feedback" (`feedbackHref`).
- **THE NO-MAIL-APP CASE, and how it is handled.** A page cannot tell whether a `mailto:` opened anything (on a device with no mail app, common on Android, it simply does nothing). So **pressing Send feedback follows the link AND keeps the menu open and shows the address under it**: a line ("If no mail app opened, send it to", mine, flagged), the address in strong ink (one press selects all of it) and a **Copy address** button (a menu item, 44px on a phone). **Copy** uses the clipboard API, then `execCommand` for a context without it (`copyText`, true only if the text really got there). **The button says "Copied" only when the copy happened; when neither route worked it keeps saying "Copy address" and leaves the address SELECTED so it can be copied by hand.** Chosen over detecting a blur (a heuristic that would be wrong in both directions): it always shows, which costs a mail-app user a line they did not need. Every way the menu closes (Escape, an outside press, a route change, a second press on the row) forgets the line, so it never greets the next opening.
- **Sign out is unchanged** (still exactly one way, inside the menu); Settings' `built` flag is **already true for General** (nothing to flip), Profile and Privacy stay disabled.
- **Proved:** `lib/feedback` and the menu are covered by `components/AccountMenu.test.mjs` (25: the empty constant hides the item for every non-address, the order, the href, the address and Copy only after a press, Copied only when told, the press not closing the menu, every close forgetting the line, a failed copy never claiming Copied and selecting the address, the single place for the address, `copyText` through its three outcomes, the touch sizes, the wiring walked through the element tree); **38 scratch mutants, all caught** after two survivors were closed (the Copy button unwired; a soft-400 caption). The closed account row and the whole style guide are **pixel-identical to HEAD** at 1440 and 390 (both themes).
- **Not proved:** a real mail app opening from the link (headless Chrome here has no mail handler; the link was followed and recorded, not delivered); a device with no mail app; the clipboard on a real phone or an insecure origin (the failed-copy path was driven by making both routes fail); Safari and Firefox.

### Settings, slice two of four: Profile (25 Nov 2026, Sam's rulings)

Frame "Settings profile settings" (light `393:26193`, dark `426:36038`; content `393:26353`). **Built; driven on the style guide in a real Chrome at 1440, 390 and 360 in both themes (218 checks); the save was driven against a FIXTURE (nothing is sent from the style guide), never against a real session, a real bucket or the real migration applied to the live project (no credentials here).**

- **THREE fields, not the frame's six:** the picture, **Full Name** (editable) and **Email Address (READ-ONLY, for everyone, Google and email signups alike)**. **Gender, Phone Number and Address are out entirely** (ruled: nothing reads them, gender is a protected attribute, and there are no billing receipts). A test fails if any of the words comes back.
- **EMAIL CHANGE IS NOT BUILT** (ruled: two inboxes, two codes, an unbuilt in-between state and a template that is still a link, for something almost no tester will do; **we build it when someone asks**). No Change button. Under the address one line: "To change your email address, get in touch." (mine, flagged), which becomes "To change your email address, write to <address>." with a `mailto:` link once `FEEDBACK_ADDRESS` (`lib/feedback.ts`, still empty) is set. The Supabase dashboard's email-change toggle was NOT checked (ruled: it no longer matters).
- **THE PICTURE.** A new PRIVATE `avatars` bucket (`20261125125601_profile_avatar.sql`; NOT `sources`), layout `avatars/{user_id}/{time}.jpg`, JPEG only and 1 MB at the bucket, four owner-only policies. **`profiles.avatar_url` (it existed since 22 Sep, unused) now holds the object PATH, not a URL** (the bucket is private and a URL would expire; the column keeps its name: a rename is a migration for no behaviour). The browser **checks, centre-crops to a square and shrinks it to 512 by 512 as a JPEG BEFORE upload** (`lib/avatar-image.ts`; a 1600x900 PNG became a 512 square under 100 KB), so the bytes thrown away never cross the connection. Min 400 by 400 and PNG or JPEG (the frame's own line), checked in the browser; a transparent PNG is laid on white (a JPEG has no transparency and the default is black); the file's own orientation is honoured. **There is no crop picker (none is drawn): the centre is kept.** **Nothing is written until Save**: choosing a picture stages it (a preview), Discard drops it, and Save uploads then writes.
- **Save (`saveProfile`, `createAvatarTicket` in `app/(app)/actions.ts`).** A ticket for a path that is NEW every time (so a replaced picture can never be served from a cache of the old one). The save re-checks everything on the server: the name (trimmed, not empty, at most 80), the path is in the person's own folder and shaped like a ticket's, the object really exists at exactly the size the browser says (the same check the thumbnail gets), then writes `full_name` and `avatar_url`, deletes the previous object (best effort), revalidates the layout (so the sidebar and menu change at once, inside the action's response) and returns a fresh signed URL. **"Remove" beside Upload is mine, flagged** (not drawn): a picture that cannot be taken off is a trap. Discard and Save Changes are drawn and disabled until there is something to discard or save; "Saved" is a toast that goes by itself; a failed save says "Couldn't save your changes. Try again." and never shows the raw error.
- **THE PICTURE WHERE IT SHOWS.** The sidebar's account row, the account menu's row and the phone's top bar draw one `Avatar` (`components/Avatar.tsx`): the picture, or the initials disc every one of them drew before. **A test fails if anything but `Avatar` draws the purple initials disc.** The layout signs the URL (one in-region call, only for someone who has a picture, valid a day). **A picture that fails to load falls back to the initials**, including a failure that happens BEFORE the page hydrates (React never hears `onError` then; found by the browser check and fixed by looking again once mounted).
- **GOOGLE PICTURES: NO** (ruled). The signup trigger keeps dropping Google's `avatar_url` and `picture` (hotlinking another server is the wrong shape, and a picture that appears on its own is not one the person chose). Initials stay for everyone who has not uploaded.
- **WHAT HAPPENS TO AN AVATAR WHEN THE ACCOUNT IS DELETED: IT STAYS IN THE BUCKET, and so do the source files.** `profiles` cascades from `auth.users`, but a storage object has no foreign key to anything Grasp owns, so deleting a user deletes the row and leaves `avatars/{id}/` and `sources/{id}/`. Nothing in the app deletes an account yet. **SLICE 4 (account deletion) MUST remove the user's objects in BOTH buckets first**; it is written in the migration where that slice will read it. (Whether Supabase's own user deletion refuses a user who owns storage objects depends on the storage schema version; not established here.)
- **FULL NAME CAP: 80 characters** (`NAME_MAX`, `lib/profile.ts`), counted in characters not UTF-16 units (80 emoji are fine), on the TIDIED name (trimmed, runs of whitespace collapsed). Real names run to about 60 at the long end; 80 leaves room. It is enforced in four places: the box (`maxLength`), the server action (refuses a longer one), the register box and `signUp` (which CUT rather than refuse: a signup must never fail over a name), and the signup trigger (`left(..., 80)`, so a Google name or a posted form is cut too). **I did not add a database CHECK**: a long name that already exists, or a Google name, would make the trigger fail and block a signup.
- **WHAT A VERY LONG NAME DID BEFORE THE CAP (measured, 300 unbroken characters and 200 with spaces, at 1440, 390 and 360).** In the sidebar's account row and the account menu's header it truncates to one line with an ellipsis, inside its box, with no horizontal overflow, at every width (the classes were already `truncate`/`min-w-0`). **The Settings header does not show the name at all** (the brief said it did; it reads "Settings Page"). So the cap was not a layout fix. **What the measurement does show: the row has room for about 17 characters (136px at desktop, 168px in the drawer), so a name longer than that is cut in the sidebar today, cap or no cap.** Not changed.
- **Where it departs from the frame:** fields on `bg/weak-50` (the 7 Oct ruling), not white with a border; no red asterisk on the read-only Email; Discard and Save stack as two equal columns below 640px.
- **Proved:** `lib/profile.test.mjs` (14), `components/Profile.test.mjs` (30), the glue harness's `profile-avatar.test.ts` (7, against the real migrations: the private bucket and its limits, owner-only policies in `avatars` only, a person updating their own profile and not another's, the trigger cutting an 81-character name to 80 and leaving a short or missing one alone, and still security definer with an empty search_path); **75 scratch mutants** (the cap and its boundary, units against characters, whitespace, the crop, the byte cap, the path check, the signed-URL life, the white ground, orientation, the picker's type, discard, remove, dirty and valid, the baseline after a save, the read-only email, the layout and page and top bar and menu not using the picture, the register cap, the trigger cut, the bucket being public), all caught after 15 first-pass survivors were closed (7 by pins, 8 by running the BROWSER check against the mutant, because discard, dirty and remove are interactive). The existing style guide is **pixel-identical to HEAD** at 1440 and 390 (both themes), `check:overflow` is clean at 360 and 390, and the account menu's 138 checks still pass. Tests changed on purpose: the five that pinned "only General is built" (`Settings`, `settings`, `AccountMenu`), `source-file.test.mjs` (its pattern forbade ANY `storage.from` in the layout; it now forbids the `sources` bucket's, which is what it was about), and the harness's stand-in `storage.buckets` gained the two columns the real table has (`file_size_limit`, `allowed_mime_types`) in `harness.ts` and `prove-flashcard-review.mjs`.
- **Not proved:** the migration applied to the live project (it must be: **apply `20261125125601_profile_avatar.sql` in the SQL Editor and insert its `schema_migrations` row, version `20261125125601`, name `profile_avatar`, BEFORE using Profile**; until then an upload fails visibly with "Couldn't save your changes"); a real upload to the real bucket and the real signed URLs; the bucket's own 1 MB and JPEG enforcement (PGlite has no Storage: only that the migration SETS them is proved); a handset; Safari and Firefox (`createImageBitmap` with `imageOrientation`, canvas `toBlob`); a HEIC photo from an iPhone (refused as "Use a PNG or JPEG picture", since the browser's file type is not PNG or JPEG).
- **Preview:** `/styleguide/settings?at=/settings/profile` (a fixture: nothing is sent), with `&name=` for a long name and `&avatar=1` or `&avatar=broken` for a picture or one that fails.

### Settings, slice three of four: Privacy & Security, Change Password (1 Dec 2026, Sam's rulings)

Frames `Settings- Privacy & security` (`393:27191`), `Change Password` (`393:27381`) and `Settings- Change Password - error` (`393:27616`, for the error treatment only). **Built; driven on the style guide in a real Chrome at 1440, 390 and 360 in both themes (226 checks, typing and tapping for real); the server action was NEVER run against a real session (no credentials here), and the dashboard's real behaviour on `updateUser` and `signOut({scope:"others"})` is not observed.**

- **ONE PASSWORD RULE, ONE FILE: `lib/password-rules.ts`**, used by register (`signUp`), the reset form (`setNewPassword`) and Change Password, each checking it on the SERVER (the box checks nothing: a submit that is refused returns the rule's sentence). It matches Supabase's own setting, which Sam set in the dashboard on 1 Dec 2026: **at least 8 characters, a lowercase letter, an uppercase letter and a digit.** The letter classes are ASCII (GoTrue's required-character sets are), and length is counted in characters (never more than the server's bytes). **If the dashboard setting changes, this file changes with it.** Sign-in is never held to the rule (an old password is whatever it is). The new-password boxes stop at 72 characters (`PASSWORD_MAX`, bcrypt's limit; **from my knowledge of bcrypt, not observed against this project's GoTrue**); the current-password and sign-in boxes are never capped. The reset screen's subtitle is now the rule's own sentence ("Use at least 8 characters, with a lowercase letter, an uppercase letter and a number."), built from the rules so it cannot drift.
- **FOUR RULES, NOT THE FRAME'S THREE (a divergence for the frame to catch up with).** The frame draws uppercase, number and 8 characters. The server also requires a lowercase letter, and a rule the server enforces and the screen hides is how someone passes the checklist and is refused, so there is a fourth line, "At least 1 lowercase", and the strength bar has four segments. The heading reads "Must contain at least:" (the frame has a stray semicolon). Colour never carries a rule alone: a check on a green disc or a cross on a grey one, and each line has its state in words for a screen reader.
- **THE CURRENT PASSWORD IS VERIFIED WITH A REAL SIGN-IN** (`lib/change-password.ts`, auth client injected): `updateUser` does not check it, so without this the field would be decoration. Order: mismatch, then the rule, then `signInWithPassword` (a wrong one is refused BEFORE anything changes and ends no session), then `updateUser`, then `signOut({ scope: "others" })`. "Require current password when updating" in the dashboard is OFF and stays off (turning it on risks the reset flow, which has no current password). Outcomes are codes and the words are ours; the raw error never leaves (a test plants a marker). A 429 or a 5xx at the sign-in is "couldn't change your password", never "wrong password"; no answer at all is "couldn't reach the server". **The success line says plainly "Password changed. You've been signed out on your other devices." and says it only when `signOut` for the other sessions really succeeded** (otherwise "Password changed.": the password IS changed and a failed second step must not undo that claim). The sign-in inside the check refreshes the session cookie, so the layout is revalidated on success.
- **THE SENTENCES (Sam's, verbatim): "That isn't your current password."** Mine, flagged: "The new passwords don't match.", "Your new password has to be different from your current one.", "That password doesn't meet the rules below.", "You've been signed out. Sign in again to change your password.", the unreachable line (the reset flow's own), "Couldn't change your password. Try again."
- **THE ROW AND THE FORM (`components/PrivacySettings.tsx`).** The landing is the Change Password row as drawn: title, line, masked dots and an Edit button; Edit opens the form in place (Current, New, Confirm, the rules, Discard, Save Changes). **ONLY that row: Delete Account is slice four and is not built, not even disabled** (a test fails on the word, a trash icon or a delete control in the section or its page). Every password field has the show/hide control auth uses: **`AuthField` is the one component** (it gained `value`, `onChange`, `invalid`, `variant` and `id`; its auth markup is byte-identical, 12 existing screens hash the same). The `settings` variant is on `bg/weak-50` with no visible border (the 7 Oct ruling, as Profile's fields are), not the frame's white-with-border. Save is off until the current password is typed, the new one meets every rule and the confirmation matches; a mismatch is said under Confirm; a wrong current password uses the error frame's treatment (the existing `InlineError`: a bordered notice on `bg/weak-50` with the alert mark, because the frame's `state/error/lighter` ground inverts to a solid block in dark) and marks the current field; typing in it clears the mark. The Edit label is `orange/600` (the frame's `orange/500` text is 3.16:1) and **text only: the `edit-03` glyph is not exported and icons are never drawn**.
- **AN ACCOUNT WITH NO PASSWORD gets no second form and no Current Password field. SUPERSEDED 1 Dec 2026 (the section below, "Whether there is a password is the DATABASE's answer"): the token-based detection described here at first was WRONG.**
- **The route and the nav.** `/settings/privacy` (`app/(app)/settings/privacy/page.tsx`); Privacy & Security's `built` flag is now true, so all three sections are links (the tab row on a desktop; the phone's Settings list, which opens it with the back control and the top bar's "Settings", as General and Profile do). Five tests that pinned "Privacy is unbuilt" were changed on purpose (`Settings`, `settings`, `AccountMenu`), and `auth-reset.test.mjs` now allows the reset boxes the password cap and nothing else.
- **THE SPAM LINE (Sam's one unrelated item).** "Check your spam folder if it hasn't arrived." sits under the body on the six-digit code screen. **There is ONE component for every screen that waits for a code (`OtpForm`: the signup `/verify` and the reset flow's code step both render it)**, so it is one line in one place (a test asserts the component is the only place that draws the six boxes and the line appears once). Mine, flagged, in the screen's existing voice and supporting-text colour.
- **Proved:** `lib/password-rules.test.mjs` (7, including 3,000 random passwords where the checklist and `passwordOk` must agree), `lib/change-password.test.mjs` (15), `lib/account-login.test.mjs` (4), `components/Privacy.test.mjs` (21). **73 scratch mutants of the rule, the change decisions, the account check, the section, the checklist, the register and reset checks, the action, the page, the flag and `AuthField`: 56 caught first time and 17 survived; one is a KNOWN EQUIVALENT (`/\d/u` is `[0-9]` in JavaScript, ASCII only) and the other 16 were test gaps** (a zero as a number, and fifteen pieces of the form's behaviour that a static render cannot reach, now pinned at the source and, for the wrong-password and success paths, driven by the browser check), all re-run caught; one mutant's target text appeared three times and was re-aimed. Existing screens against a HEAD worktree (32 comparisons, 1440 and 390, both themes: sign-in, register, session-ended, forgot-password, Settings General, Profile, the Settings list and the code screen): **26 identical; the 6 that differ are the intended changes** (the code screen gains its spam line, four times; the phone's Settings list has Privacy & Security as a live link, twice).
- **Not proved:** a real change of password (the server action and `signInWithPassword`/`updateUser`/`signOut` against the real project), that other sessions really end, what GoTrue answers to a wrong password or a repeated password in the real project, the Google-only detection against a real Google token, the 72-character limit, a handset, Safari and Firefox.
- **Preview:** `/styleguide/settings?at=/settings/privacy` (a fixture: nothing is sent, and the current password "wrong" is refused so the error can be seen), with `&open=1`, `&state=partial|filled|wrong|saved` and `&google=1`.

### Whether there is a password is the DATABASE's answer (1 Dec 2026; FIXES slice three's Google-only detection)

**A real bug, found by Sam on a fresh Google-only account.** He opened Settings > Privacy & Security and was shown the Change Password form asking for a Current Password he had never had. **That is the case slice three said it could not test; it was tested, and it was wrong.** Built; migration, function and page proved here; **never run against a real Google-only session by me, which is what bit us.**

- **What was checked, and why it failed.** The page read the verified token's `app_metadata.providers` (`getClaims`) and treated an account as having a password unless that list was positively Google-only; anything unclear counted as "has a password". I could not reproduce his token, so **I do not know which of these happened to his account, and the fix does not depend on knowing**: the token's list says which logins are LINKED, not whether a password exists; it is baked in when the token is issued (up to an hour old), so it cannot flip when a password is set; setting a password on an OAuth account does not reliably add an email login; and my own fallback ("unclear means has a password") would show the form for any token whose metadata was missing or shaped differently. Each of those is wrong in at least one direction. **Do not infer this from a token or from `identities` again.**
- **The signal is the database's: `public.current_user_has_password()`** (migration `20261201155207_current_user_has_password.sql`). A security-definer function returning ONE boolean about the CALLING user: `auth.users.encrypted_password` is set and not empty. It takes no argument (nobody can ask about someone else), reads the caller's own row by `auth.uid()`, never returns the hash, answers `false` for no session (not an error), has `set search_path = ''` with every name qualified (the standing rule), and is revoked from `public` and `anon` and granted to `authenticated` only. The browser's own role still cannot read `auth.users`; the function runs as its owner.
- **It flips by itself.** The page (`app/(app)/settings/privacy/page.tsx`) asks on EVERY visit; it reads cookies, so it is rendered per request, exports no `revalidate`/`dynamic` flag and uses no cache (a test pins it), and the browser's router does not keep a dynamic page between visits in this Next. A Google user who sets a password through Forgot password sees the Change Password row the next time they open the page, with no cache to clear and no sign-out.
- **Three answers (`lib/account-password.ts`, `passwordState`): yes, no, and UNKNOWN.** A function that is missing (the migration not applied), a network failure or a bad session is `unknown`, and the section says "Couldn't check how you sign in. Reload the page to try again." (mine, flagged) in the existing inline error, with NO form and no sentence about Google. **It does not fall back to a guess in either direction**: guessing "has one" was this bug, and guessing "has none" would hide the form from everyone who has a password.
- **What each account sees.** *Has a password:* the Change Password row as built. *No password:* no form and no Current Password field; one sentence where the row would be, Sam's, verbatim: "You sign in with Google, so there's no password to change. You can set one from the sign-in page using Forgot password." with "Forgot password" a link to `/forgot-password`. It does not say "forgot" in its own words about someone who never had a password (the word appears only as the name of the button being pointed at).
- **Removed:** `lib/account-login.ts` and its test (the token inference). A test fails if the page, the section or the new module mention `app_metadata`, `providers`, `identities` or `hasPasswordLogin`.
- **Proved:** `lib/account-password.test.mjs` (3), `components/Privacy.test.mjs` (the three states rendered, the page's call, the migration's text), and **`supabase/functions/_testing/has-password.test.ts` (8, against the real migration in PGlite, as the signed-in reader)**: a password is true; null and empty are false; no session is false; a person learns only about themselves; the browser role cannot read `auth.users` (revoked in the test, as in production) yet the function works; it flips when the row changes; it returns a boolean and never the hash (no arguments, an empty search_path). The harness's stand-in `auth.users` gained the `encrypted_password` column the real table has (`harness.ts` and `prove-flashcard-review.mjs`). **26 scratch mutants** (every branch of `passwordState`, the page's call, mapping and redirect, the section's branches, the sentence, and the SQL's comparison, `coalesce`, `auth.uid()`, definer, search path and grants), all caught after one survivor (the page's redirect check) was pinned. Browser: the three states at 1440, 390 and 360 in light and dark (238 checks).
- **WHAT COULD NOT BE VERIFIED WITHOUT A REAL GOOGLE-ONLY SESSION (be specific, because this is what bit us):** (1) **what GoTrue really writes into `encrypted_password` for a Google sign-up** (empty, null, or something else): the function treats empty and null as "no password", and PGlite has no GoTrue. **If GoTrue stored a placeholder hash the function would say "has a password" for a Google account and this bug would return.** `supabase/diagnostics/has-password.sql` shows what each account really holds; Sam runs it after the migration and a Google-only account must show `has_password = false`. (2) That `supabase.rpc(...)` from the app returns a bare boolean through PostgREST (the shape `passwordState` expects; anything else is "unknown", which is visible, not wrong). (3) That a password set through the reset flow makes `encrypted_password` non-empty (it is how GoTrue stores any password; not observed). (4) That the signed-in role really has no access to `auth.users` in the live project (the standard Supabase grants; the function does not depend on it either way). (5) The whole flow on a real Google-only account, and the flip after Forgot password.
- **Deploy order:** apply the migration FIRST (until it is applied the section shows "Couldn't check how you sign in" and no form, visibly, never the wrong form), then the app.

### Settings, slice four of four: Delete Account (1 Dec 2026, Sam's rulings). SETTINGS IS FINISHED.

Frames `Settings- Privacy & security` (the row) and the delete panel of `Settings- Change Password - error` (`393:27616`). **Built; the rows' cascade, the order and every failure proved here against the real migrations and an emulated Storage and Auth; the function was NEVER run against the real project (no credentials here), so a real deletion has not happened. No migration: nothing in the database needed to change. DEPLOY THE FUNCTION: `npx supabase functions deploy delete-account --project-ref <ref>`.**

- **WHAT CASCADES (read from the catalog, proved by deleting a user with a full fixture): EVERYTHING in the database.** Every table that carries a user id (`profiles`, `sources`, `activities`, `generation_runs`, `quiz_attempts`, `quiz_rejections`, `flashcard_sessions`, `flashcard_ratings`, `flashcard_card_state`, `flashcard_rejections`) references `auth.users` with `on delete cascade`; the rest (`source_pages`, `transcripts`, `summaries`, `quizzes`, `quiz_questions`, `quiz_answers`, `flashcard_sets`, `flashcards`) cascade through `sources` or `activities`. **`generation_runs` is deleted on an account delete** (its `user_id` cascades; it only SURVIVES a source delete, which nulls its `source_id`), so no per-person telemetry is left. The only non-cascading rules in the whole schema are six pointers set null (`live_run_id`, `live_set_run_id`, `run_id` and the `generation_runs` links) and a test pins that list exactly, so a table added later with the wrong rule fails it. **Nothing is left behind in the database.** Not provable here: GoTrue's own tables (`auth.identities`, sessions, refresh tokens), which GoTrue cleans.
- **STORAGE DOES NOT CASCADE** (no foreign key reaches it; deleting rows of `storage.objects` with SQL leaves the files). The function removes `sources/{id}/` (the originals' two copies, listening copies, thumbnails, raw recordings, pasted-text files) and `avatars/{id}/` through the Storage API, walking folders at any depth (Storage lists one level), paged at 1000, removed in batches of 500, and **verifying by listing again** (a removal that answers 200 and leaves the file is not believed; up to three rounds).
- **THE FUNCTION (`supabase/functions/delete-account`, `_shared/delete-account.ts` for the decisions).** It needs the service role (to delete an auth user and to touch another role's files), which never reaches the browser, so it is a function. **Its shape is the other functions' (`callerClient` and `serviceClient`, one `Deno.serve`) but it is NEW: none could be reused as the action.** The id is the verified caller's own (`auth.getUser(token)`, which asks Auth to verify the token), never anything in a body (a test sends other people's ids in the body and only the caller is deleted); the anon key and a token for a person who no longer exists are refused (401); GET is 405. NO PASSWORD is asked for, for anyone (Sam).
- **THE ORDER, AND EVERY FAILURE (Sam: storage BEFORE the auth user; never half-deleted without saying so).** Storage first, bucket by bucket; if a bucket will not empty the function STOPS: **the account is not deleted, it is left whole**, and the answer is 502 `storage_failed`, which the screen words "We couldn't finish deleting your account. It's still here, though some of your files may already be gone. Try again." (files removed before the failure ARE gone; the screen says so). A retry finishes the job (the sweep is safe to repeat). **If the files are gone and the auth user cannot be deleted:** 500 `delete_failed`, the account whole, "Your files are gone, but we couldn't remove the account itself. Try again."; a retry has nothing left to list and deletes it. **After the user is gone one more sweep runs** for a file that landed in between (an upload in flight); a failure of THAT sweep is logged only (the account is gone, nobody is left to tell). Nothing in a log names a file or a person (a test checks).
- **A JOB MID-RUN WHEN THE ACCOUNT GOES.** Proved for the DATABASE: an account with a summary `processing`, a quiz attempt open and a flashcard session open is deleted and every row goes; the lock triggers do not block it. **The background workers** (an Edge Function mid-run holds its own client) find their rows gone: it is the same situation as deleting a source mid-run (the existing liveness checks `isLive` and the conditional writes on `run_id` stop them at their next step; at most the one model call already in flight is paid for). That is reasoned from the existing glue tests and NOT run against a deleted USER. **A known residual, stated plainly: a SIGNED upload URL cannot be revoked (they live up to two hours), so an upload begun just before the delete can land a file under `sources/{id}/` AFTER the final sweep and be orphaned.** It is small bytes in a folder nothing references, and cannot be closed without rotating the project's signing key.
- **THE ROW AND THE PANEL (`components/PrivacySettings.tsx`).** Under a hairline below Change Password: "Delete Account" / "Manage the process of deleting account." (the frame's words) and a red Delete button with the exported trash glyph (the label on `state/error/text`, the token that carries 14px text; the frame's `state/error/base` is 3.35:1). It is there for EVERY account (with a password, without one, and when the database could not say). Delete opens the warning IN PLACE: the frame's red notice (the existing `InlineError`) reading "This action cannot be undone.", then Sam's body (ending at "made from them." since 1 Dec 2026, see below): "Everything in your account goes with it — every source you've uploaded, and every summary, quiz and set of flashcards made from them." (the frame's "profile, posts, and personal information" is gone: Grasp has no posts; and nothing claims we keep nothing anywhere, because backups are not ours to speak for), Discard and a red "Delete Account" (the destructive button). **No password field, no "Confirm Deletion": the warning panel and its button ARE the confirmation (Sam), a Google account deletes as easily.** Focus opens on Discard, the safe button (as the source delete's confirm does). While deleting: "Deleting…", busy, disabled, and Discard is off (a second press cannot send twice). A failure is shown in the same notice treatment and the panel stays so the person can try again. **SUPERSEDED 1 Dec 2026: the body no longer ends "This cannot be undone."; the heading carries it (said once, not twice).**
- **AFTER DELETION.** The action (`deleteMyAccount`) asks the function with an EMPTY body, ends this browser's session only on success (the session is already invalid; clearing the cookies makes the next load signed out), and returns `{ ok: true }`; **it does not redirect**: the screen does a full page load (`window.location.assign("/login?deleted=1")`), so nothing of the signed-in app stays in memory. The sign-in page shows ONE line, "Your account has been deleted.", in the existing `Notice` (no new component) above the form, only for `deleted=1` (the value reveals nothing and offers nothing; a session that ended is still said first). **Mine, flagged:** the three failure sentences and the unreachable/failed lines; the frame draws no failure.
- **Proved:** `supabase/functions/_testing/account-cascade.test.ts` (4: the real schema, as above), `_testing/delete-account.test.ts` (17 scenarios through the real `index.ts`: who may ask, the id from the token only, the happy path and ITS ORDER, every depth, a bucket over a page and a batch, no files, lookalike folders, a listing failure, a removal failing part way then a retry, a removal that says 200 and does nothing, one that works on the second try, the account failing to delete then a retry, a file landing mid-delete, a failing final sweep, a job mid-run, no names in logs), `_shared/delete-account.test.mjs` (core with a fake Storage), `lib/delete-account.test.mjs`, `components/DeleteAccount.test.mjs` (11). **The harness learned three things**: Storage list and remove, Auth `GET /user` and `DELETE /admin/users/<id>` (service role only), an `events` log in order, and two failure hooks. **55 scratch mutants** of the core, the function, the words, the screen's wiring, the action and the sign-in page, all caught after one survivor (the fixture/real branch of the success path) was pinned. **A real bug was found by the tests on the way:** the path guard accepted `{id}/../{other}/x`; it now rejects any empty, `.` or `..` segment and any listing name that could step out (the sweep fails and the account stays rather than risk another person's files). Browser: the row, the panel, every failure, the busy state and the sign-in page at 1440, 390 and 360 in both themes (108 checks). Existing screens against a HEAD worktree (44 comparisons): **36 identical; the 8 that differ are the intended ones** (the sign-in page with `deleted=1`, and the Privacy page with its new row).
- **NOT VERIFIED WITHOUT A REAL SESSION (be specific):** (1) **a real deletion, end to end**: the function against the real Storage and Auth (their list pagination, what `remove` answers for a path already gone, GoTrue's own cleanup, and **whether deleting an auth user is refused in the real project for a reason PGlite cannot show**: older Supabase had a foreign key from `storage.objects.owner` to `auth.users` that refused it when the user still owned files, which is exactly why the files go first); (2) that `supabase.functions.invoke` surfaces our 502/500 body through `error.context` (the shape the action reads; anything else is "Couldn't delete your account. Try again.", visible, never silent); (3) that `auth.signOut()` after the user is gone clears the cookies (it should treat a missing session as success and clear them; if it did not, the next page load would still be redirected to sign-in by the proxy once the token fails); (4) that the gateway lets the call through (`verify_jwt` is on by default and accepts a signed-in user's token); (5) a mid-run Edge Function against a deleted USER (reasoned, not run); (6) the signed-upload-URL residual above; (7) a handset.

### Three small ones: raw auth text, the delete panel said it twice, and the expired-token residual (1 Dec 2026, Sam)

- **RAW AUTH TEXT NEVER REACHES THE SCREEN (the standing rule from the upload work, now true of the auth screens).** Sam saw "Error sending confirmation email" (Supabase's own words) on sign-up when mail was broken. `app/(auth)/actions.ts` used to return `error.message` for sign-in, sign-up, resend and the new-password step, with a comment saying that was deliberate; **all four now go through `failure()`**, which logs the original and returns a sentence of ours (`lib/auth/auth-errors.ts`). **Sorted by CODE and HTTP status** (what GoTrue documents and the SDK's `ErrorCode` union lists), never by message text, **with ONE deliberate exception**: a 5xx on sign-up or resend whose message names the confirmation email is the mail failing (GoTrue gives it the generic `unexpected_failure`, so the message is the only thing that tells it apart); the same words on a 4xx or with no status are not claimed to be the mail. Sentences (mine, flagged): "We couldn't send your confirmation email. Try again in a moment." / "We couldn't send a new code. Try again in a moment." (resend); sign-in "That email or password isn't right." and "Your email isn't confirmed yet. Check your inbox for the code we sent."; sign-up "An account with that email already exists. Try signing in.", "That email address doesn't look right.", "We can't send a confirmation email to that address right now. Try another one."; the password rule's own sentence for a weak password; "Too many attempts. Wait a few minutes and try again." (rate limits, by code or 429, on every screen); the reset flow's "We couldn't reach the server…" for no answer at all; "Something went wrong on our side. Try again in a moment." for any other 5xx; and a generic per screen ("Couldn't sign you in. Try again." and so on). **The original goes to the server's console** (`[auth] signUp refused: status=500 code=unexpected_failure name=AuthApiError message="Error sending confirmation email"`); a wrong password and an unconfirmed email are routine and are NOT logged (they are not incidents); no address or password is ever passed to the logger.
- **WHERE ELSE A RAW AUTH ERROR CAN STILL SURFACE: nowhere on the screens I could find.** Read: the reset flow (`requestReset`, `verifyResetCode`: codes and our sentences), Change Password (`lib/change-password.ts`: codes), Delete Account (our codes), the Google button (one fixed line, the original to the console), the OAuth callback (outcomes, never text), the sign-in page's session-ended and deleted screens (ours). **What is NOT auth but is still raw, reported not fixed (no new scope): `app/(app)/actions.ts` returns `{ ok: false, error: error.message }` from about twenty database and Edge-Function calls** (startSummary, the quiz and flashcard starts, `createUpload` and friends, the Library actions). Whether each reaches a screen depends on its caller; the upload and the failure-state work routed most through our words, and I did NOT audit every caller in this pass. A function-invoke failure's raw text ("Edge Function returned a non-2xx status code") is the likeliest to be one.
- **THE DELETE PANEL SAYS IT ONCE.** The body dropped its last sentence ("This cannot be undone."): the heading "This action cannot be undone." carries it, and saying it twice in four lines read as nervous rather than serious. A test asserts the phrase appears once in the panel. Everything else about the panel is unchanged.
- **THE EXPIRED-TOKEN RESIDUAL: NOT ESTABLISHED, SO NOT MAPPED, and left exactly as it was.** The question: does a read ever fail with a bare 401, or a body saying "JWT expired" with none of PGRST301 or PGRST303? **What the documentation says (PostgREST's error reference, its auth page and its changelog, read 1 Dec 2026):** the JWT group is PGRST300 (500), PGRST301 (401, "Provided JWT couldn't be decoded or it is invalid"), PGRST302 (401, a request with no Bearer when the anonymous role is off) and PGRST303 (401, "JWT claims validation or parsing failed"); the `exp`, `iat` and `nbf` claims are validated with a 30-second skew; **none of the three pages states which code, status or body an EXPIRED `exp` produces, and none describes a JWT-failure body WITHOUT a `code`.** The changelog's verbatim part shows the codes being introduced or reworked in 13.0.0 (PGRST301 for an empty Bearer, PGRST303 for claims failures, "Improve JWT errors"), and a second-hand summary of its older part gives only "HTTP 401 rather than 400 for expired JWT" (0.4.0.0) with no body. **So a codeless body from an OLDER PostgREST is neither documented nor ruled out, and which version this project runs was not read.** I also could not obtain a real expired-token response (a token with a valid signature and a past `exp` cannot be minted without the project's key; a forged one answers `PGRST301 "No suitable key or wrong key type"`, observed earlier). **Mapping a bare 401 or message text "JWT expired" would be a guess, and was not done.** If someone SEES the shape (a real response body), `isJwtRejected` in `lib/connection.ts` / `lib/lost.ts` is where to teach it; until then a bare 401 reads as "couldn't reach the server", which is the existing, recorded behaviour. **Other Supabase surfaces answer expired tokens differently and are NOT reads** (Storage answers `InvalidJWT` as a 400; the Edge gateway `{"code":401,"message":"Invalid JWT"}`): those are from memory and are not what this residual is about.
- **Proved:** `lib/auth-errors.test.mjs` (10, including a sweep of 2,000+ combinations where every answer must be one of OUR sentences and a planted marker must never appear), the delete tests (the phrase once), **32 scratch mutants of the sorting, the logging, the four call sites and the delete body, all caught**. Browser: the delete panel in both themes at 1440, 390 and 360 (the 108 checks still pass with the shortened body). **Not driven: the auth screens' error lines through a real Supabase refusal** (they are server-action results; no credentials here), pinned at the source and by the unit tests. Existing screens unchanged: only the delete panel's text changed.

### First run: the sample document (1 Dec 2026, Sam's rulings). LIVE: `SAMPLE_READY = true` since the PDF and its markdown arrived (same day).

Frames `First run — dashboard` (`5629:8817` / `5644:14224`), `First run — sample nudge` (`5639:7361` / `5644:14618`) and `First run — sample document` (`5629:9147` / `5644:14625`). **The files, at the paths specified: `public/sample/measuring-social-impact.pdf` (the file that ships; 16,730 bytes, 6 pages) and `content/sample/measuring-social-impact.md` (its source, kept so the wording can be changed later; 2,164 words).** (Replaced in place the same day with a second version: the first had no outline and a capacity of 9.) They were first missing from the project (so the work shipped switched off for a few hours) and arrived afterwards; `SAMPLE_READY` in `lib/sample.ts` is now `true`. **A test fails unless the flag and the file agree** (flag true with no file is a dead tap; the file with the flag false is a file nobody turned on), and the glue test of the real file now runs.

**THE SHIPPED FILE, MEASURED BY THE REAL EXTRACTOR (1 Dec 2026, the second version):** **16,730 bytes, 6 pages** of 2,035, 2,193, 2,102, 2,185, 2,100 and 1,986 characters (about 12,600 in all), **a real PDF outline of 10 bookmarked sections, every one on a real page**, and **a capacity of 12 questions and 12 cards**, so the counts offered are 5 and **10 (selectable)**, with 15 and 20 disabled. The Index reads "Contents" (an outline, with no caveat) and lists all 10. **The Topics picker (quiz and flashcards share it) offers SEVEN options, not eleven: "This document" and six sections, because the picker drops a section that starts on the same page as the next one** (`topicOptions`: it has no page range of its own, by the rule in `lib/generation-setup.ts`). Dropped here: "Introduction" (page 1, shares it with "Outputs, outcomes and impact"), "Choosing what to measure" (page 3, with "Collecting evidence without a research budget"), "Common mistakes in funding applications" (page 4, with "Reporting honestly") and "Working with a funder's framework" (page 5, with "A short glossary"). What is offered: Outputs, outcomes and impact (page 1), The counterfactual (2), Collecting evidence without a research budget (3), Reporting honestly (4), A short glossary (5), A checklist before you report (6). **A section scope is page-granular, so "Outputs, outcomes and impact" also covers the Introduction's text on page 1.** That is the rule working as designed; the file could give each bookmark its own page if all ten should be pickable. A glue test pins the facts a first-time tester depends on and FAILS on the first version: a real outline with every bookmark on a real page, and a capacity of at least 10.

- **THE RULING (Sam): the sample is a REAL source. Can the existing create-a-source path be reused EXACTLY? YES, with the browser as the courier, and that is how it is built.** "Show me" is a link to `/upload?sample=1`; the New source screen fetches the shipped PDF (a static file) and gives it to **`handleFile`, the one function every dropped or picked file goes to** (`fetchSampleFile` in `lib/sample.ts`, started once). From there it is the ordinary upload, unchanged: the same `createUpload` (the row made the normal way: `kind document`, title from the file name, status pending), the same signed upload with the progress bar, the same held file and retry and orphan-row deletion, the same job start (`extract-document`), the same processing screen, the same landing on the source. **Nothing about the row says "sample"** (no column, no flag, no migration) and **a test fails if any file that makes, lists, reads, generates from or deletes a source mentions the word** (`actions.ts`, the Library, the source page, the reader, the panels, the three generators and `extract-document`, the citation code, the upload modules). The ONE addition is the entry (a prop on the upload screen and the fetch); after the hand-off there is no special case. **What stood in the way of the alternative:** a server-side copy would need the PDF readable from a Vercel function (files in `public/` are not guaranteed to be in the function bundle) and a second way to create a source (or the service key, which this app never holds); both are a second class of source.
- **NO PRE-GENERATED OUTPUT.** They press Generate and a real summary writes itself with real citations. Nothing is stored or canned (a test asserts the model is called).
- **WHEN IT APPEARS: while the person has no sources at all**, read from the SAME snippet the dashboard's Library reads (`sources.length === 0`), so "no sources" is one fact. A failed or pending source is still a source. Delete everything and it is back (the rule is the count, with no memory: a test pins that nothing is dismissed or stored). `?sample=1` is honoured only for an account with no sources (the page counts them, and only when the parameter is present; an unreadable count means "has sources"), so a stale link does nothing.
- **THE OFFER (`components/SampleNudge.tsx`)** is the frame's: "First time here?" / "Open a sample document and watch Grasp turn it into a quiz." / "Show me", under a hairline where the Library goes, in the Notice pattern (`bg/weak-50` with a 3px orange left border). **"Show me" is the DARK primary button (the frame draws it orange; New source is the one orange button), and on a screen under 480px the button sits under the text (the frame draws only the desktop).** The frame's copy says "into a quiz"; the sample can equally be summarised and carded, and the words are the frame's.
- **THE FRAME'S SAMPLE-DOCUMENT BANNER IS NOT BUILT, and that is a conflict for Sam to see.** `First run — sample document` draws a banner over the document: "This is a sample document / Try the quiz and the read-aloud on it. Nothing here is yours until you upload something. / Upload mine". **That contradicts the ruling** (the sample is the person's own source: they own it, can rename it and delete it), and a banner would need the source page to KNOW the source is the sample, which is exactly the special case the ruling forbids. The document opens like any source. **RULED BY SAM (1 Dec 2026): the banner is out, and he is updating the frame.**
- **If the sample cannot be fetched** (offline, a 404, or a signed-out redirect that answers 200 with HTML: a `Content-Type` that is not a PDF is refused) the picker comes back with one line, "Couldn't load the sample. Check your connection and try again." (mine), and nothing was created.
- **COST (measured, 1 Dec 2026, second version).** The PDF is **16,730 bytes (about 16.3 KB)**. Per person who taps it: 16.7 KB in `sources/{id}/{source}/original.pdf`, plus the extracted text in `source_pages` (about 12.6 KB of text in 6 rows) and the 10-entry outline in the `sources` row (under 1 KB). **Roughly 17 KB of Storage and about 30 to 35 KB of database per person**, with a few KB more for each summary, quiz or deck they make. Against the 1 GB free tier that is **about 60,000 people** if every one of them tapped it (1,000,000 KB / 16.7 KB); deleting the source frees its file. The 500 MB database limit is the nearer of the two at roughly 15,000 such sources if nothing else were stored. **Neither is the constraint**: audio listening copies and uploaded originals dwarf it. **Bandwidth:** the person's browser downloads 16.7 KB from the app's static hosting and uploads 16.7 KB (about 33 KB on their connection, on top of the ordinary upload); extraction downloads it once inside Supabase. It is not downloaded again unless they choose the Document view (the default is Text).
- **Proved:** `lib/sample.test.mjs` (12), **25 scratch mutants of the rule, the parameter, the response check, the file name and words, the upload screen's hand-off, Home, the upload page and the offer, all caught**; `_testing/sample-path.test.ts` (3 scenarios + 1 skipped) through the REAL functions: a row made exactly as `createUpload` makes one, the real `extract-document` and the real unpdf reading a PDF (**now on the SHIPPED PDF: the test prints which one it used; a hand-built stand-in is used only if the file is absent**), a REAL summary run (the model scripted, everything else real) whose every citation is a page that exists, and a delete that takes everything made from it and sits on the path the app's delete removes (`storage_path`). `_testing/pdf.ts` gained multi-line pages (a page whose text contains newlines is set as several lines; every existing test is unchanged). Browser (72 checks at 1440, 390 and 360, light and dark): the offer's words, the dark button, the layout (a row at 480 and up, stacked under), contrast, no overflow, the link followed, **and `fetchSampleFile` run in a real browser: a signed-out visitor's redirect-to-HTML is refused, a PDF answer becomes the File named for the sample, a 404 and an offline fetch create nothing** (the PDF answer was supplied by the test's own route: a signed-in server could not be reached).
- **NOT PROVED (be specific):** (the shipped PDF was proved on 1 Dec 2026: the real extractor, a summary run and a delete all ran on it); the whole path **through a real signed-in session**: Home showing the offer to a real new account, the real `createUpload`, the real signed upload, the real `extract-document` in the project and the real model's citations on the real document (the glue run reproduces `createUpload`'s row by its documented shape and scripts the model); that a signed-in browser fetch of `/sample/*.pdf` is served as `application/pdf` (the proxy runs on that path; a signed-in request should pass it, a signed-out one was seen to be redirected); a handset. **One thing seen on the way: the proxy's sign-in redirect keeps `next=/upload` but drops the query, so a session that expired mid-tap returns to the plain New source screen, not to `?sample=1`.** Harmless.
- **Existing screens are unchanged while the flag is false** (Home and the upload page render exactly as before; the one new prop is false). Two pins on `<UploadShell initialTab={initialTab} />` moved on purpose (`DeadPromises`, `NewSourceScreen`: the shell now also takes `sample`).

### The extraction path no longer swallows errors (2 Dec 2026)

**Changed an Edge Function: `extract-document` (see the standing rule in the Working agreement).** The outline step caught every error and stored `[]` with no log line, which is why a function two months out of date was invisible. Every error in `supabase/functions/extract-document/index.ts` now leaves a line in the function's log, and every write that makes a source READY or FAILED has its result read. Lines: `extract-document: ready (N pages with text of M, outline: K entries kept of J top-level bookmarks | the PDF has no bookmarks | UNREADABLE (name: message), stored none)`; `extract-document: the outline could not be read: ...`; `extract-document: failed (<code>): <reason>` for every failure; `threw <ErrorName>` when the parser throws; `COULD NOT RECORD THE FAILURE, the source will stay processing (...)`; `could not clear the old pages ...`; `could not mark the source as processing ...`. **No line carries a page's text, a bookmark title or a file name** (a test plants them and checks). **What else in the path swallowed an error the same way (all fixed here):** (1) the write that makes the source `ready`: its error was never read, so a failure (a column the deployed schema lacks, a dropped connection) left the source `processing` FOR EVER with the pages already written and nothing said; **it now ends as a visible failure (`extract_failed`, "Could not save the document: ...")**; (2) `fail()`'s own write was unchecked, so a failed failure also left `processing` for ever; it is now said in the log, the only place left; (3) the delete of the old pages before a retry; (4) the first `processing` write; (5) the outer catch stored the parser's message on the row but logged nothing. **Still raw, not changed here:** `startExtraction` in `app/(app)/actions.ts` returns `error.message` from the function call (noted before: it is shown only where a caller chooses to). **Proved:** 9 new glue scenarios (29 in all for `extract-document`), 13 scratch mutants of the new lines all caught, and the existing extract mutants (21) all caught after one target moved. **Not proved: that the DEPLOYED function logs these: it has to be deployed first.**

### A 454-page PDF killed extraction, and the screen blamed time (5 Dec 2026, Sam's rulings)

**Changed an Edge Function: `extract-document` (deploy: `npx supabase functions deploy extract-document --project-ref <ref>`).**
- **Cause, measured on a real 454-page book:** the layout pass (2 Dec) called `getOperatorList` on every page and nothing released the pages, so the heap grew about 0.7 MB a page and reached 330 MB (405 MB with the plain `extractText` pass before it); old extraction peaked near 70 MB. Under a 200 MB heap cap the shipped path dies "out of memory". **I (the builder) caused this, and my line that the layout pass "can never cost a document" was false: `applyLayout` catches a throw, and a process killed for memory throws nothing.** Time was never the problem: about 5.8 s total locally against a 150 s wall clock. **That the real kill reason was memory is inferred (Supabase's limit is recalled as 256 MB, not checked); the invocation's log would show it.**
- **Fix:** `page.cleanup()` after each page's items are copied out (`readLayout`). Measured on the same file: heap flat at about 100 MB, time unchanged, all four fonts (two bold) still found. **Rejected: sampling weight on a few pages** (smaller, but missed one of two bold fonts, so headings in that font would silently go) **and skipping the lookup above N pages** (quietly worse headings on long books). **The separate `extractText` pass is kept for now**; folding it into the one `getTextContent` pass would save about 1.9 s and is a second step.
- **THE SCALE CHECK, honest about its reach:** `_testing/extract-scale.test.ts` runs in `npm run test:glue` (so `verify`) with a 450-page synthetic PDF through the real function and asserts ready, the right page count and every page written in order (about 1.4 s). **It does NOT reproduce the memory growth** (a synthetic Helvetica page has almost no operator list; measured, no growth with or without the fix). The check that does is `SCALE_PDF=<a real long PDF> npm run check:extract-scale`: the same assertions under `--max-old-space-size=200`. It was proved red (the process dies out of memory with the cleanup removed, on the 454-page file) and green with it (heap 126 MB, 6 s). The real file is somebody's book and is not in the repo, so that mode is not in `verify`.
- **THE STALLED MESSAGE NAMED A CAUSE IT DID NOT KNOW.** A source in `processing` (or a summary running) with no update for four minutes says only that it stopped. `summaryStalled` now reads "Grasp stopped partway through this <document|audio|video|recording> and didn't finish." (reading) and "Grasp stopped partway through the summary and didn't finish." (writing); no time, size or memory is named, and no "usual cause". `components/StalledCopy.test.mjs` fails on any cause word for every stage and noun. The quiz and flashcard stalled line ("This is taking longer than it should…") names no cause and is unchanged.
- **WHAT RETRY A STUCK SOURCE GETS (reported, not changed):** a `pending` row older than two minutes opens `UnfinishedSource` with Try again (`startPendingSource`). **A source that died mid-run is `processing`, not `pending`, and gets NO retry.** The summary panel shows the notice above with no button for the reading stage (a summary that stalled while writing does have Try again). A stuck extraction can only be recovered today by deleting the source and uploading again. Whether to give `processing` past four minutes the same retry is Sam's call.

### Extraction across invocations: the handover (5 Dec 2026, Sam's design, approved)

**Changed an Edge Function (`extract-document`), a migration and the app. ORDER: (1) apply `20261205182846_extract_handover.sql` in the SQL Editor and insert its `schema_migrations` row (version `20261205182846`, name `extract_handover`); (2) `npx supabase functions deploy extract-document --project-ref zinckeasjpvubizwfraj`; (3) the app (pushing it first breaks the upload screen's watcher and the source page: they select the new columns). The temporary 60-page guard is removed in its own commit, to be pushed LAST, after a real long PDF has gone through.**
- **Why:** an Edge Function worker has 2 s of CPU; a dense 454-page book is about 7 s through the old single pass. Now `extract-document` is a chain: a BATCH reads pages for a time budget, stages each page's text items in `source_page_items`, moves `sources.extract_cursor` and hands over (`selfInvoke`); the batch that reads the LAST page then does everything that needs the whole document (layout statistics, the outline, `source_pages`, ready). Layout is unchanged (`layoutPages` on the staged items, the same numbers: 349 headings on 267 pages for the 454-page book as before).
- **Staging** is `source_page_items` (items, view, weightless per page): service role only (RLS on, no policy), cascades from `sources`, deleted at the finish or on a failure. **Run state** is `sources.extract_run_id` and `extract_cursor`. 3.7 MB of staging for the dense 454-page book.
- **The claim** is one conditional update (`planStart`, `claimFilter` in `_shared/extract-job.ts`; the generators' shape): refused for a run touched inside the 4-minute window, resumed from the cursor for a dead one that has a run id and a cursor, started from page 1 otherwise (a new upload, a failure, a run from before this existed), clearing the staging only for the winner. **Every write a batch makes is conditional on `extract_run_id`** (the cursor move, the failure, the ready), checked again at the start of each batch, so a worker that was claimed over writes nothing. The cursor is written only after that batch's pages are staged, and staging is an upsert, so a batch that dies is repeated harmlessly.
- **Time budget, not a page count:** `BATCH_BUDGET_MS = 1000` from the moment the file is in hand (the download is waiting, not CPU), cap `BATCH_MAX_PAGES = 100`, always at least one page. Both are overridable by function secrets (`EXTRACT_BATCH_BUDGET_MS`, `EXTRACT_BATCH_MAX_PAGES`) so they can be tuned from the log without a deploy. **UNTUNED against Supabase's hardware:** every batch logs its download, open, read and stage times against the budget, and the finish its own time.
- **The separate `extractText` pass is gone.** The plain text is built from the same items (`plainTextOf`) and proved byte-for-byte identical to `extractText` on every page of nine real files (the four books, the sample, the Word export and three more) by `compare-extractors.ts` check 5.
- **A real finding of that comparison (predates this change, not caused by it, not fixed):** checks 2 and 4a still fail on two real books: **six pages of a 107-page book that held only a printed page number become empty and get no row** (rule C, by design), and **one page of the 454-page book gets four chunks instead of three** (the blank lines the layout pass adds move a chunk boundary; the page a chunk cites is unchanged and check 4b passes). Sam to rule whether 4a should be an invariant.
- **What the user sees:** the upload screen shows the number only (pages read over the total, `lib/extract-progress.ts`; the first batch sets `page_count`, so it is indeterminate until then), and so does the unfinished-source screen. The source page's summary panel keeps its indeterminate bar.
- **THE RETRY FOR A SOURCE THAT DIED MID-EXTRACTION (approved with this):** a document that is `processing` and silent past four minutes now opens `UnfinishedSource` with `stopped` ("This stopped part-way" / "Grasp stopped partway through this document and didn't finish.", Try again and Choose another file). Try again is `startPendingSource`, which now also starts a `processing` document (the function refuses a run that is really going and otherwise RESUMES from the cursor). Text, Word, audio, video and links are not offered it.
- **Proved:** `_testing/extract-handover.test.ts` (19 scenarios: batches hand over and write the same document as one invocation; progress between batches; a live run is refused without a write; a dead run resumes and does not read pages 1-5 again; a stale worker writes nothing; the race at the claim; ownership lost before the cursor and before ready; a refused hand-over; a deleted source; a missing staged page; RLS on the staging; the plain text equals `extractText`), `_shared/extract-job.test.mjs`, `lib/extract-progress.test.mjs`, the old `extract.test.ts` (35 scenarios) and the sample path **unedited**, and `extract-scale.test.ts`. **Mutants: 34 of the handover and 25 re-pointed older extract mutants, all caught** after seven survived at first and each was the tests' fault (two guards that agreed with each other, a leftover that a later cleanup hid, a failure write nobody checked for, and a hang that the runner counts as a crash: the harness now refuses a 200th hand-over).
- **MEASURED LOCALLY (this Mac, the real function in the harness, the 454-page book; NOT Supabase hardware):** 5 invocations (pages 1-100, 101-200, 201-300, 301-400, 401-454), about 4.5 s end to end, heap 139 MB under a 200 MB cap. Per invocation: open 3-6 ms (a 10 MB file opens in about 60 ms cold), read 880-950 ms (the 100-page cap binds before the 1000 ms budget on this machine), staging write about 55 ms; the finish adds about 220 ms once (reading the staged pages, the layout pass, the outline and the writes). **Transfer: 5 downloads of a 2.01 MB file = about 10 MB for this book.** A 50 MB PDF of the same length would be about 250 MB, and 20 such uploads would be 5 GB.
- **EGRESS AND THE BUDGET (the question and what could be established):** Supabase says CPU time excludes async I/O, so the download should not count against the 2 s; **that is Supabase's statement and was NOT tested on Supabase.** What was measured: the page loop is CPU-bound (no waiting inside it), but process CPU runs 20-25% ABOVE wall time (garbage collection and the JIT run on other threads: 1112 ms of CPU against 896 ms of wall on a 107-page book). If the platform counts that, 1 s of wall is up to about 1.25 s of CPU, and with the open, the staging write and the finish on top it is about 1.5 s: so **the budget stays at 1000 ms**, and raising it to 1300 ms would save one invocation of five for a 454-page book while leaving no margin. **Re-downloading could be avoided by reading only the byte ranges a batch needs (pdf.js supports range requests).** I tried it against a local range-serving server and pdf.js errored ("offset is out of bounds") after the header and trailer reads, so it is NOT established, and whether Supabase's signed URLs honour Range is unknown. It is the lever if egress becomes the constraint; the secrets above are the lever if CPU does.
- **Not proved:** a real run on Supabase (its CPU accounting, the real `selfInvoke` between invocations, Storage egress, the real per-invocation times: the batch log lines are how those will be read), a real signed-in upload, and egress (below).

### After the first real 454-page run: budget, a useless outline, repeated labels (5 Dec 2026, Sam's rulings)

**The handover works in production** (454 pages, 9 batches, about 10 s). The time budget binds, not the cap: Supabase read 52-68 pages per 1000 ms batch where the Mac read 100, with reads landing at about 950 ms of 1000. **`EXTRACT_BATCH_BUDGET_MS` is now 800, set as a function secret (no deploy; its stored digest was checked against sha256("800")).** Cost: about 2 more invocations and 4 MB more egress for that book (each batch downloads the file again: about 18 MB at 9 batches).
- **A DEGENERATE OUTLINE IS REJECTED (`judgeOutline`, `_shared/outline.ts`, one definition used by `extract-document` when storing AND by `buildIndex` when reading, so existing sources are fixed without a re-upload).** The real case: 56 bookmarks that all resolved to page 2, a page with no text, so every Index entry opened nothing. With at least 3 entries: `one_page` (all on one page, in a document of 5 or more pages; the 5 is untuned) or `no_row` (MORE THAN HALF on pages with no row). Smaller or merely concentrated outlines are kept. Logged with the reason and counts only (never titles): `the outline was rejected: ...`, and `outline: REJECTED (...), stored none` on the ready line. How often real PDFs are like this is unknown: a sample of one.
- **An Index entry whose page has no row is plain text, not a button.** A tappable line that does nothing is the silence this product keeps removing.
- **REPEATED TITLES ARE DROPPED FROM THE INFERRED INDEX (`dropRepeatedTitles`, `REPEATED_TITLE_MIN = 3`, `lib/outline.ts`).** Only when building the Index (the extractor and the running text keep the heading treatment) and only for INFERRED headings (a real outline is the author's). A title seen 3 or more times (case and spacing folded; numbers NOT folded, so "Chapter 1" and "Chapter 2" differ) loses every occurrence. Chosen against five real books: at 2, real sections go ("Introduction", "Dark Mode" appear twice); at 3 the entries removed from the four other books were annotation labels or a promo line ("Keep clear", "Our ebooks and courses") and no real section title appeared three times. Before to after: Self-Publish 43 to 43, Design of Everyday Things 36 to 36, UI Design Styles 73 to 65, Designing User Interfaces 262 to 234 (28 removed, including "Typography" x8, which may or may not be a real chapter name), 48 Laws 349 to 44. **It also feeds the quiz and flashcard Topics list**, which share `buildIndex`.
- **The 1.2x heading-size threshold is NOT changed.** 48 Laws' chapter titles ("LAW 1 / NEVER OUTSHINE THE MASTER") are 18.7 against a 15.8 body (1.18x), regular weight, so rule B misses them and its Index has no law titles. Tuning by two hundredths against one book is how a rule ends up working on one book.
- **PARKED, with a reason (Sam): caps plus short plus isolated is a heading signal independent of size.** Those titles are set in capitals. It is a different signal, not a tuned number, and there are five books to test it on. Not built; write it down only.

### REMOVED 5 Dec 2026 (with the handover): a PDF over 60 pages was refused at the picker (Sam). Kept as the record of why and how

**The real limit is 2 seconds of CPU per Edge Function worker (not configurable, the same on every plan); wall clock (150 s) and memory (256 MB) were not close.** The old extractor used about 2.5 s of CPU on a dense 454-page book and the 2 Dec layout pass roughly tripled it (CPU for the whole path, measured 5 Dec on four real books: **7.6 to 15.8 ms a page**, the high end being dense prose at about 2,900 characters a page). The 5 Dec memory fix does not change CPU. So `extract-document` is killed past roughly 126 pages of dense prose on a fast Mac, and the screen said so four minutes later.
- **`TEMPORARY_MAX_PDF_PAGES = 60` in `lib/pdf-page-limit.ts`** (one constant; the file says it comes out with the handover). 60 = 1 s of CPU (50% headroom, Supabase's hardware is not that Mac, and the download, outline and database write come on top) divided by the worst measured 15.8 ms a page, rounded down. **It also refuses ordinary documents that would have fit** (7 to 10 ms a page would allow 100 to 130): one number cannot know the density. **It is a lever: Sam may set it higher knowing the dense end then fails.**
- The page count is made in the browser before anything uploads (`lib/pdf-page-count.ts`, pdf.js through an object URL: 454 pages counted in about 130 ms). A file pdf.js cannot open gives no count and is NOT refused (the upload goes on and extraction says what is wrong). **PDFs only:** Word, text, pasted text, links, audio and video do not pass through it (a test pins the condition). The refusal is the red line under the picker, Sam's words with the real numbers: "This document is too long for Grasp at the moment — it has 454 pages and we can handle about 60. We're working on it." No retry.
- **Proved:** `lib/pdf-page-limit.test.mjs` (4) and six scratch mutants (the boundary, the number, applying to Word and text, the missing return, a count failure blocking, the finite guard), all caught; the count and the message driven in a real Chrome with the real 454-page, a 6-page and an unreadable file, light and dark, 1440 and 360. **Not driven: the picker itself in a signed-in session** (no credentials here).
- **Deploy: app only, no function change.**

### The position-aware PDF extractor (2 Dec 2026, Sam's rulings A, B and C)

**Changed an Edge Function: `extract-document` (new `_shared/pdf-layout.ts`; no other function imports it). Apply the migration FIRST, then deploy, then the app: see the deploy order.** `unpdf.extractText` joins every item with a newline at each line end and nothing else: no blank line at a paragraph gap, no sign a line was a heading, and the printed page number comes out as text. pdf.js knows all of it (position, height, font), so the extractor now reads it once, where the judgement can be made, and records it. Existing sources keep the text they were extracted with: **there is no backfill and no re-extract action (Sam has not asked for one); the only way to better text on an existing document is delete and re-upload.** Pasted text, Word and text parts and links are untouched (they have no font data and never get a marker).

- **A, paragraph breaks.** A blank line where the baseline gap to the line above is more than 1.5x the page's own line pitch (median gap of neighbouring same-size lines; the document's median when a page has under three gaps). pdf.js's reading order is never changed; a jump UP the page (a second column) is not a gap. Risk, said plainly: a table with generous row spacing gains false breaks; a document that indents instead of spacing gains none (it degrades to what the old extractor wrote).
- **B, headings, as a MARKER COLUMN (Sam: not a looser `parsePageText`).** `source_pages.headings jsonb` holds the 0-based LINE numbers of `text` that the extractor judged to be headings; **null = nobody judged this page** (every older row, every part, a PDF whose fonts gave nothing to judge by), **[] = judged, none here**. Reason, his: `parsePageText` also serves pasted text and Word parts, where "an isolated short line is a heading" would be false and nobody is watching that path; record the judgement once, where it is made. `parsePageText(raw, headings?)`: an array is the whole truth for that page (those lines are headings, even one word, even "1. CONTENT", and the old rule does not run); null or absent runs the old inference unchanged (a test asserts the output is identical). A line is a heading when it is at least 1.2x the body size (body = the character-weighted median line height of the whole document, so extraction is two-pass), OR bold at about body size AND standing alone (a gap above of at least 1.5 pitches and below of at least 1.2), AND short (12 words, 100 characters), AND not ending in `.!?,;`, AND with a letter. A wrapped heading (same size, tight spacing) is ONE heading joined with a space. A blank line is put before and after every heading. **Judged-nothing rules:** no line stood out by size or weight (a uniform-font PDF) -> not judged, and the old inference still runs; more than 25% of lines looking like headings -> not judged (the fonts say nothing). **Addition, mine, flagged: a heading-shaped line that repeats on 3 or more pages and on 30% of pages is a RUNNING HEADER and is left as plain text** (it would otherwise put the document's name in the Index once per page); it is counted in the log. Bold comes from `page.getOperatorList()` then the font's real name (`/bold|black|heavy|demi/`); a page where that fails is read by size alone and counted.
- **C, page furniture.** A line that is ONLY 1 to 4 digits, in the top or bottom 8% of the page, equal to its own page number plus a constant offset that holds on at least three pages; one line per page at most. **It is the only rule that removes words, so it is counted: the log says `page numbers: N lines dropped (page number = page + K)` or `page numbers: none found`.** Risks: a real number alone in a margin that happens to match; roman numerals and "Page 3" are not touched. A page that was only a page number becomes empty and gets no row.
- **The log line** (the only place a stale deploy shows): `extract-document: ready (N pages with text of M, outline: ...; layout: page numbers: ...; headings: K on P pages | not judged (reason)[, R running headers left as text]; B blank lines added[; W pages read by size only])`. A layout failure (`layout: FAILED (...)`, `SKIPPED (page counts disagree ...)`) is logged and the PLAIN text is written exactly as before: **the layout pass can never cost a document** (`applyLayout`).
- **CITATIONS: WHAT CHANGES AND WHAT DOES NOT.** Rows stay one per PDF page, numbered `i+1`; a chunk's page is its row's page; `chunkPages` and the citation resolver are untouched. What changes is the text inside a page: blank lines (the chunker splits on sentence ends and treats any whitespace the same, so a blank line only matters inside a sentence, where it is `\n\n` for `\n`, one character longer) and the dropped page number. **Proved, permanently:** `_shared/pdf-layout.test.mjs` (over 300 random pages the new words are the old words in order minus lines of only digits, and every removed word is a counted furniture line), `extract.test.ts` (the same PDF through the real unpdf, old text against stored text: same pages, same words minus the printed number, same chunk count and the same page for every chunk), and `_testing/compare-extractors.ts`, which is run per real PDF (below).
- **`npm run`-less check on real files:** `cd supabase/functions && deno run --allow-all _testing/compare-extractors.ts <file.pdf> ...` prints, per file (headings as word counts only; `SHOW_HEADINGS=1` prints their text, which a report on a confidential file must not paste; `test-pdfs/` is git-ignored for that reason): page count, non-empty pages, the word invariant, chunk count per page, whether every chunk's text is on its own page, the chunks identical at the same index, the layout line, timing, and the headings found (so a person can judge them). Exit 1 on a failed invariant.
- **Reader and Index:** `page.tsx` selects `headings` and parses it (`parseHeadings`: only a list of non-negative whole numbers is a judgement); `inferHeadings`/`buildIndex` and `DocumentText` take it. A real PDF outline still wins over everything. Two document-reader hash pins (`MediaReaderPin`, `MediaRange`) moved on purpose (DocumentText takes `headings`; the branch hands it `p.headings`).
- **DEPLOY ORDER:** (1) apply `20261202082706_source_pages_headings.sql` in the SQL Editor and insert its `schema_migrations` row (version `20261202082706`, name `source_pages_headings`): **the source page selects `headings`, and a column that does not exist is a PostgREST 42703 that 404s every source page**; (2) `npx supabase functions deploy extract-document --project-ref <ref>`; (3) the app. Until (2), uploads extract as before.

### The theme switch is icons (2 Dec 2026, Sam)

The sidebar's Light / Dark / System (desktop and the phone drawer) is three icons. Settings > General's three picture cards are unchanged. **Built; driven in a real Chrome at 1440, 390 and 360, light and dark separately (136 checks, real clicks on desktop and real taps on the phone); never on a handset.**

- **The glyphs came from the design system, found by searching Figma, not drawn:** MY DS `sun-line`, `sun-fill`, `moon-line`, `moon-fill`, `computer-line`, `computer-fill` (the same library the `eye-off` came from), exported as SVG with `fill` swapped for `currentColor` and nothing else touched (`public/icons/`). System is the computer: "follow this machine".
- **Selected is not colour alone and not hover:** the selected button has a raised ground, a quiet 1px ring (`stroke/sub-300`) around it, AND its glyph changes (the ring is deliberately subtle, 2 Dec 2026: the glyph change is the main cue) from the line form to the fill form; the others are line glyphs with no ring. `aria-pressed` carries it for a screen reader.
- **Names:** every button keeps its WORD as `aria-label` and as a `title` tooltip (desktop, an addition, never the only cue); the group is "Theme". No visible words.
- **Targets:** 44px tall below `lg` (and 44px wide or more at 360 and 390, three sharing the track), 28px from `lg` with 16px glyphs (made smaller 2 Dec 2026); a visible keyboard focus ring. Same control, same position, same store (`useTheme`); `SegmentedControl` (Library, the reader's toggle) is untouched.
- **Proved:** `components/ThemeSwitchIcons.test.mjs` (names, glyph map, each selected state, targets, focus, the six files, the handlers walked through the element tree); 19 scratch mutants, all caught (two survived at first: the handler wiring and the icon size, both now pinned). **Not proved:** a handset, Safari and Firefox, a screen reader.

### The three error pages (21 Nov 2026)

Before this there was no `error.tsx`, `global-error.tsx` or `not-found.tsx` anywhere in `app/`: a crashed render or a bad URL showed Next's default
page with Grasp's name nowhere on it. **Built and pushed; seen in a production build with deliberate triggers, never against a real crash behind a session.**
Wording is Sam's, verbatim, pinned by `lib/error-pages.test.mjs`. No new component, no new pattern: the existing `Notice`, the page panel every screen
sits in (`rounded-18 bg-bg-white-0`), the centred Notice-over-action column the upload screen's failure uses, and the dark action button.

| file | catches | renders in | says |
|---|---|---|---|
| `app/not-found.tsx` | a URL that matches no route (and `notFound()`) | the root layout: themed, **no app shell** | "That page isn't here" / "It may have moved, or the link may be wrong." / **Go to Home** (a `Link` to `/home`) |
| `app/(app)/error.tsx` | a crashed render of a page inside the app | the `(app)` layout: **sidebar, top bar and drawer stay** | "Something went wrong" / "That's on our end, not yours. Try again — if it keeps happening, reload the page." / **Try again** |
| `app/global-error.tsx` | a crash in the root layout | itself: **replaces the whole document** | "Grasp couldn't load" / "Reload the page to try again." / **Reload** |

**`loading.tsx` is deliberately NOT added** (Sam: it changes how every navigation feels, a separate decision). A test fails if one appears under `app/`.

- **"Try again" calls `retry`, not `reset`, and the difference was MEASURED, not argued.** This Next (16.3.5) passes both, and its docs say to prefer `retry`.
  `reset` re-renders the boundary's children without fetching, so after a server component crashed it shows the same failure from the same payload.
  Counting requests after pressing the button on a crashing route: **`retry` made 1 (a fresh fetch of the route), `reset` made 0**: a button that visibly does nothing.
  Sam's brief said "reset"; this is the one departure from it, and `reset` is the fallback if a build ever does not pass `retry`.
- **THE THEME FINDING (the part worth keeping): a server crash on a first load is rendered on the CLIENT, and the layout's inline theme script never runs.**
  Next serves an empty `<html id="__next_error__">` shell and builds the whole tree, boundary and shell included, from the RSC payload in the browser; React never
  executes a `<script>` it creates on the client. Measured: the served HTML contained NO `grasp-theme` script, and in dark mode `error.tsx` and `global-error.tsx` both
  came out LIGHT (and the sidebar around `error.tsx` with them). The 404, which is a normal streamed render, was themed correctly, so only the crash pages had it.
  **Both crash pages therefore apply the remembered theme themselves, in a `useLayoutEffect` (`applyTheme(getTheme())`, the existing plain functions in `lib/theme`)**, which runs
  before the first paint of a client render, so there is no flash. `global-error` first used the inline script (which looked right and did nothing), which is why a test now fails on
  any `<script>` in it. **A general consequence, not fixed here and not specific to errors:** any client state that only the layout's inline script sets is missing on a page
  that was client-rendered after a server crash.
- **How `global-error.tsx` is theme-correct without the provider** (Sam asked for this): it imports nothing from the layout, no stylesheet, no Tailwind, no `next/font`, no component. The colours are CSS custom
  properties in one `<style>` element, declared for `:root` and `html.dark` (an inline `style=""` attribute cannot switch on a class); the theme is the layout effect above. **The values are the design tokens' own,
  copied by hand, because the stylesheet that holds them is not loaded in that document** ("never hardcode a hex" cannot be kept by reference when the reference is unavailable): a test reads `globals.css` and
  fails if any of the eight drifts from its token, light or dark. The font is the system's (Onest is a `next/font` the layout loads). The page still sets the tab title ("Grasp").
- **What each catches, and what falls through (so it is not a surprise):**
  - A layout that throws (the `(app)` layout reads the profile and the recent list: **the database or Auth being unreachable while it renders is a layout failure**) is ABOVE `error.tsx` and lands on `global-error`.
  - A crash in an `(auth)` page has no boundary of its own and lands on `global-error` too ("Grasp couldn't load"), without the app shell, which is true to the case.
  - `not-found.tsx` is at the root, so a `notFound()` thrown inside an `(app)` page (a source id that does not exist) shows the 404 WITHOUT the sidebar. An `(app)/not-found.tsx` would keep it; it was not asked for.
  - **The closed style guide on Vercel is a 404 by rewrite; it now shows this page instead of Next's default.**
  - A signed-out visitor to a made-up URL is redirected to `/login?next=...` by the proxy before any 404, as before.
- **The button is the DARK primary on all three** (`bg/strong-950`). Every other "Try again" in the product is the grey secondary, but those sit on a white card; these sit on the panel
  directly, where grey on grey does not read as a button. **Mine, flagged.**
- **Proof.** `lib/error-pages.test.mjs` (11), **26 scratch mutants all caught** (the copy, the destination, `retry`/`reset`, both theme effects, each of three drifted token values, the stylesheet import, the missing
  `<html>`, a second button, a button inside the anchor, a loading file, `error.tsx` moved to the root; the first pass showed one survivor that was my mutant hitting a comment). A production build, three servers
  (style guide closed, a throwaway crashing route under a layout with a stand-in "CHROME" bar, and the root layout armed to throw), each at 390 and 1440 in light, dark and **system-dark**: 42 + 48 + 42 checks (status,
  wording, tab title, theme applied, contrast at 6.5:1 or more, no horizontal scroll, button height, and for `error.tsx` that the layout's bar is still there). "Try again" re-requested the route and kept the layout;
  "Reload" replaced the document. **Existing screens unchanged: all 228 style-guide section screenshots (57 sections, 390 and 1440, both themes) and all 20 auth-page screenshots are byte-identical with and without the three
  files.** The throwaway triggers were removed; `app/layout.tsx` is byte-identical to `HEAD`.
- **NOT proved:** `error.tsx` inside the REAL `(app)` shell with a session (the shell was a stand-in bar: no credentials here, and the structure, not the sidebar, is what was proved); a real database outage
  producing the layout failure (an env-gated throw stood in); a handset; Safari and Firefox; a crash on a SOFT navigation (client-side) rather than a first load.

### The offline banner, and a 404 that keeps the app shell (21 Nov 2026, Sam's rulings)

**Built; verified in a real Chrome against a harness that rendered the real `AppShell` with fake data (no session here), never on a handset.**

- **Everywhere in the app, not only the dashboard** (Sam): losing signal matters most mid-upload and mid-generation. `ConnectionBanner` lives in `components/AppShell.tsx`, which is the `(app)` layout's JSX moved into a component so it can be rendered without a session (`app/(app)/layout.tsx` still does the data and hands it over). **Not dismissable, and it goes by itself.**
- **The design and words are the frame's** ("Offline — dashboard banner", light `5624:8194`, dark `5644:12408`): a pill, radius 999, Onest Medium 14/20, an 8px `state/error/base` dot, and (SUPERSEDED 22 Nov 2026: the sentence is no longer the frame's, see the next bullet) the copy. **The ground is the frame's `text/strong-950`, an INK token used as a surface** (`#0e121b` in light, white in dark, about 18.7:1 against its own text in both), where the existing Toast uses `bg/strong-950` (`#242424`): open divergence #16, two near-blacks for the same job. Followed the frame; the design should settle which.
- **WHAT DECIDES "OFFLINE", and why not `navigator.onLine`** (`lib/connection-state.ts`, pure, 24 tests): `false` is certain, `true` proves nothing (a network with no route is common on mobile data), so `true` and the `online` event are never believed. (1) The browser saying offline: believed at once. (2) `useWatchedRow`'s failed-read streak (two polls in a row) is **evidence that triggers a probe, never a verdict**: a failed read also happens with the network fine (session expired, Supabase down), and "You're offline" would then be false. (3) The probe is a `HEAD /favicon.ico?probe=<now>` to the app's own origin, `no-store`, 5s timeout; any HTTP response proves a route, only an error or a timeout does not. It runs on evidence and then, while offline, on a backoff of 5, 10, 20, then every 30 seconds; **it never polls while the app is fine**. (4) A successful read after a reported failure clears it at once. An epoch counter stops an older probe's answer from undoing something definite. A watcher unmounting withdraws its evidence but does not clear the banner (leaving proves nothing about the network).
- **WHAT IT CANNOT SEE:** an idle screen on a network that is up but dead while nothing is reading and the browser still says online. There is no evidence to act on until something reads. **Mid-upload the same applies when the connection dies silently: only the browser's `offline` event or a watcher's failed reads show it.** A hook for an upload to report its own failure (`suspect()`) was NOT built.
- **A ROW, NOT THE FRAME'S OVERLAY, and why.** The frame floats the pill over the bottom of the page. That lands on the reader's bottom toolbar (desktop and phone) and the minimised sheet's `fixed bottom-0` bar, and moving it to the top lands on the top bar. So it is a row in the layout, one element placed by `order`: at the TOP of the content column below `xl` (under the mobile top bar) and at the BOTTOM from `xl`, centred, where the frame draws it. One live region (always in the tree, `sr-only`, says the copy once) and the pill is `aria-hidden`. **The price: appearing moves the page** (by the pill's height plus 8px: 50px on desktop, 78px on a 390 phone where the copy wraps to two lines and the pill reads as a stadium, not a one-line capsule). The page is exactly where it was when the banner is absent (proved below).
- **A FIXED SHEET MEASURED FROM THE TOP HAD TO BE TOLD.** `SourceBody`'s expanded sheet is `position: fixed` with `top` = the chrome's height, assuming the chrome sits at the top of the viewport. With a banner above the chrome the sheet would have covered the chrome by the banner's height. The banner publishes `--app-banner-h` (height + the 8px gap) on `<html>` while it shows and removes it when it goes, and the sheet's `top` adds it (`var(--app-banner-h, 0px)`, so with no banner it is the old value to the pixel). **A source test pins that the two use the one name.**
- **COLLISION CHECK (390 and 360, light and dark, the harness with the mobile top bar hidden as on a real source page):** the expanded sheet's top is 188px with the banner (chips bottom 180px + the 8px gap) and clears the pill (8 to 70px); the minimised bar is the bottom 56px and the reader's toolbar sits above it untouched; nothing `fixed` or `sticky` that has size overlaps the pill. On the dashboard and other pages the pill sits under the 56px top bar, never over it.
- **REPORTED, NOT DECIDED (Sam judges): offline AND a screen already showing "We couldn't reach the server".** Both appear at once, unchanged. Screenshots of that composition, both themes, are in the report and on the style guide ("Offline banner — the pill, and beside a screen that already says it"). The existing notice was not touched.
- **THE SENTENCE IS NO LONGER THE FRAME'S (Sam, 22 Nov 2026).** The frame's "Grasp keeps everything and syncs the moment you're back" promised what the product does not do (an upload cut mid-way does not resume; a recording not yet saved lives only in the tab). It now reads, exactly, **"You're offline. Keep this tab open — anything still running will wait for your connection."** The frame is NOT changed here: **Sam updates Figma himself**, so until he does the frame and the build disagree on purpose, and the build is the record.
- **PIECE 2: `app/(app)/not-found.tsx`.** A `notFound()` inside `(app)` (today only an unknown or deleted source id) renders inside the app layout: sidebar, mobile top bar and drawer stay. **The content is shared with the root 404** (`components/NotFoundContent.tsx`: the wording in `NOT_FOUND_COPY` and the Notice and button), and both files are only frames around it, so one wording change changes both. The root 404 is byte-identical in its markup (a test pins the exact string) and unchanged for URLs outside the app.
- **FOUND WHILE VERIFYING, PRE-EXISTING, NOT CAUSED BY THIS: a `notFound()` thrown by a PAGE is served as Next's client-rendered error shell (`<html id="__next_error__">`), with or without a nested `not-found.tsx`** (measured with a bare page and the root file alone, in dev and in a production build). The root layout's inline theme script never runs there, so **in dark mode the existing source-not-found page already came out light, sidebar and all**: the same finding as the crash pages. A URL that matches no route at all is a normal streamed render and is themed correctly. **The new in-app 404 applies the remembered theme itself** (`ApplyRememberedTheme`, a layout effect, the same call `error.tsx` makes) and was measured dark in dark at 1440, 390 and 360. The root 404 was left alone at first, **and fixed on 22 Nov 2026 (Sam): it applies the remembered theme the same way** (measured before and after on a page that throws `notFound()` and falls to it: light in dark at HEAD, dark in dark after, at 1440, 390 and 360; its markup is unchanged because `ApplyRememberedTheme` renders nothing).
- **Proof.** `lib/connection-state.test.mjs` (27: every rule above, including THE LIE), `components/ConnectionBanner.test.mjs` (18: the frame's values, not dismissable, one element two places, the shell's classes, one wording source for both 404s, the root 404's exact markup, the theme call), the two pins that moved on purpose (`ConnectionLost.test.mjs`: the hook's `onRecover` is a block now; `error-pages.test.mjs`: the Notice import is behind the shared content). **EXISTING SCREENS UNCHANGED, by pixel hash against a worktree of HEAD:** the old layout markup versus `AppShell` (banner absent) at 1440, 1024 and 390 in both themes: 6 of 6 identical; the style guide, 110 sections at 390 and 1440 in both themes: 440 of 440 identical (taken before the new style-guide block was added). Browser: with `context.setOffline(true)` the pill appears at 1440, 390 and 360 in both themes, `--app-banner-h` is published, and on `setOffline(false)` it clears by itself within the first backoff step and the page returns to its exact old rectangle. **Scratch mutants: 66 of the connection logic, the hook's reporting, the banner, the shell, the sheet's offset, both 404s and the theme call, 0 surviving.** The first pass caught 55 and left TEN, each a test gap and none a defect, now closed: the backoff not starting again from 5 seconds after a recovery; an online event landing while a check is in the air (its answer must be stale and the watching must go on, or the banner is stuck for ever); the probe's default 5s patience and the literal-`false` reading of `navigator.onLine` (both pinned, tests passed their own values); and four banner behaviours no test could see because the server renders online, so **`ConnectionBanner` is now a thin reader over `ConnectionBannerView({ offline })`, which is what the tests render**. One mutant ("the probe never aborts") **hangs** the suite rather than failing it: a hang is a catch, and the mutation runner now has a per-run timeout and restores a half-applied mutant on its next start (an earlier runner without one stalled on that mutant for most of an hour and left it applied in `lib/connection-state.ts` until found by a test that would not finish: **always give a mutation runner a timeout, and check the mutated file is the original before trusting a green**).
- **NOT proved:** a real handset; the real `(app)` layout (it needs a session: the harness used the same component with fake data); the lie case against a real network with no route (driven only through the monitor's tests, since Chrome's offline switch also flips `navigator.onLine`); a probe failing while the browser says online in a real browser (same reason); `useWatchedRow` feeding the monitor through a real failing poll in a browser (covered by the monitor's tests and the source pins).

### A row that vanishes, and a sign-in screen that says why (22 Nov 2026, Sam's rulings)

**Built; the screens and the redirect verified in a real Chrome against the live dev server; the watcher by its tests. Not driven through a real signed-in session (none here).**

**Piece 1: a row that WAS there and is now empty is a failed read.** The silence the 19 Nov work left: a session that is simply gone makes row-level security return no row, not an error, and the watcher ignored a `null`, so every waiting screen froze on its last working message. Same ruling as before (silence is worse than an error), by another door.
- **The rule (`lib/row-watcher.ts`, rule 6):** an empty read counts as a failed read, in the SAME streak and at the same threshold (two in a row), **only for a row the watcher has seen**. A row that was never seen is not gone: a screen waiting for a job that has not been created yet reads nothing, correctly, and stays quiet. A row coming back (by a read or by an event) takes the message down through the existing `onRecover`. An empty read that raced a newer event is not counted.
- **CAN THE CODE TELL A DELETED ROW FROM A DEAD SESSION? Partly, and what it cannot tell it reports.** `RowGoneError.kind`: **`deleted`** (a DELETE event for this very row arrived: certain, reported at once, polling stops); **`session`** (after two empty reads the watcher asks the auth service, `getUser`, and gets no usable session: the row is very likely still there but unreadable); **`missing`** (the session is fine and the row is empty and no DELETE was seen: almost surely deleted, in another tab, but NOT proved); **`unknown`** (the auth check could not answer, usually the network: the safer reading is applied). **All four are reported**, because silence is the worse error. **SUPERSEDED THE SAME DAY (22 Nov 2026, see "The words for a vanished row" below): the first build showed the one "We couldn't reach the server" notice for all four, which is accurate of only one; the kinds now map to three messages.**
- **A DELETE used to reach screens as an empty object.** `openWatchChannel` handed every event's `new` to the screen, and for a delete `new` is `{}`: a screen was told "here is the row" and given nothing. Deletes never go to `deliver` now; they go to `deleted(old)`, and the hook counts one only if it is THIS watch's row (the column, then every `match` key; when Realtime carries only the key it is ignored there and the empty read finds it).
- **The connection banner is not told about a reason we know.** A `session`, `deleted` or `missing` gone-row does not ask the offline monitor to check the network (it is not evidence about the network); an `unknown` one still does.
- **WHICH SCREENS THIS CHANGES AND WHAT EACH NOW SHOWS (the same screens as 19 Nov, a new trigger, the same notice):** the **summary** (in place of "Writing the summary..." and the "still writing" line, and the stalled note it overrides); **quiz and flashcards** (in place of the generating and stalled screens); the **upload screen's** two watchers (in place of "Reading your document", "Listening to your audio/video", "Reading your text" and the recording's "Transcribing"); the **audio/video reader's** empty Chapters and Transcripts tabs while pending; the **link box** while "adding" (it ends in its existing "Couldn't check this link"). **`OriginalNotice` is unchanged** (it passes no `onError`, so it still only warns). A finished or idle screen is not affected: polling stops on a terminal row, so nothing reads and nothing can vanish unnoticed.
- **Cases that look like they might misfire and do not (read, not run):** an activity row is never deleted except by deleting its source, so a regenerate does not vanish it; a recording that fails before it is saved removes its empty source, but by then the screen has left its working state; deleting a source from the player navigates away at once.
- **Proof.** `lib/row-gone.test.mjs` (17: the rule and its streak, never-seen quiet, each reason, a check that throws, recovery by a read and by an event, a bad read between two good ones, the race with an event, a close during the check, a recovery during the check, DELETE with and without a seen row and polling stopping, the auth classification including a name with a neutral message, the channel never delivering a DELETE, and the hook's pins). **The 25 watcher tests that existed pass UNEDITED.** **Scratch mutants: 56, 0 surviving.** The first pass caught 53 and left THREE, each a real gap now closed: a row returning while the reason is still being worked out must cancel the report; a row arriving by an event after a gone report must take the message down; and the dead-session error name was never tested apart from its message.
- **NOT proved:** a real expired session through a real panel in a browser (a signed-in session is needed); that Realtime delivers a DELETE with the old row's columns on `sources` and `activities` (both are `replica identity full`, so it should; not observed); `supabase.auth.getUser()` answering as `classifyAuthCheck` expects on a really dead session (its error shapes are from the library's documented types, not observed).

**Piece 2: the sign-in screen says why a session ended.** Frame "Session expired" (light `5647:8656`, dark `5656:9025`). **The redirect is unchanged**: the proxy still sends a request with no valid session to `/login?next=<the page>` with a 307, and signing in still returns the person there (checked through the real proxy with and without a stale cookie).
- **How it knows (`lib/auth/session-ended.ts`): a Supabase auth cookie (`sb-<project>-auth-token`, or its numbered chunks) came with the request and no longer verifies.** Then the same redirect gains `&session=ended` and the login page shows the screen instead of the form. A visitor with no auth cookie (never signed in, or signed out: that clears it) gets the plain form exactly as before; the PKCE verifier cookie is not a session and does not count. "Sign in again" goes to `/login?next=...` (the flag dropped, `next` kept through `safeNext`, a path inside the app only).
- **Words: the TITLE and the button are the frame's; the DESCRIPTION is Sam's of 22 Nov 2026, not the frame's.** "You've been signed out" / **"Sign in again and we'll take you back to where you were."** / "Sign in again". The frame's description ("You were away long enough that we ended the session. Everything you had open is saved.") promised two things that are not reliably true (the cookie says a session existed, not why it ended: a password reset signs every OTHER session out on purpose, and an unreachable Auth service looks the same; and an unsaved recording lives only in its tab), so it was replaced. The frame is NOT changed here: **Sam updates Figma himself**, so until he does the frame and the build disagree on purpose and the build is the record. The new sentence is true when the person came through the redirect or a waiting screen (both carry the page they were on); it would land on Home for someone who typed the flagged address by hand.
- **Built as the frame, with two differences on record:** the **button is the dark primary** where the frame draws orange (New source is the one orange button, Sam 14 Nov; the frame is to be corrected, like the other frames that draw an orange non-New-source button); the badge disc is built from tokens (the frame's `state/error/lighter` inverts to a solid block in dark). The language picker is not built (no i18n), as on sign-in.
- **The flag rides in the URL**, so anyone can type it and see the screen; it reveals nothing and offers one link, so that is harmless, and a stale bookmark can show it to someone who is not signed in.
- **THE OPEN REDIRECT SEEN IN PASSING IS FIXED (22 Nov 2026, its own commit `70118c3`, before anything else).** `signIn` followed `next` if it merely started with `/`, so `/login?next=//evil.com` signed a person in and then sent them to another site. It now takes `next` only through `safeNext` (the validator the Google callback uses; no second one), and a refused value lands on Home. `lib/auth-oauth.test.mjs` tests `safeNext` against every shape that could leave the site (`//`, `///`, the backslash forms, absolute and `javascript:`/`data:` addresses, a leading space, a tab, newline, carriage return or NUL inside the path, non-strings) and every path that must be kept, and pins that `signIn` uses nothing else; nine scratch mutants (each old weakness put back, each `safeNext` rule removed), all caught. **Not exercised end to end:** a real sign-in with a hostile `next` needs an account.
- **Proof.** `components/SessionEnded.test.mjs` (10), measured in a real browser at 1440, 390 and 360 in both themes (title 32/36 Cal Sans, 52px badge, 42px button, no overflow, dark applied), the whole journey (a stale cookie and a deep link, the screen, the button, the form with `next` kept), and the five existing auth pages (`/login`, `/login?next=`, `/register`, `/verify`, `/forgot-password`) **pixel-identical to HEAD in all six theme and width combinations.**

**Piece 3.** (a) the offline banner sentence (above); (b) the root 404 applies the remembered theme (above).

**Existing screens unchanged, as measured against a worktree of HEAD:** the five auth pages, 30 of 30 identical; **the style guide: every section that does not contain the offline block is identical in the first gallery column.** The comparison also showed two kinds of noise, found by comparing the working tree with itself: two sections are animated and differ run to run on their own (Quiz taking, the Video player), and **the second gallery column, which sits below the offline block whose sentence got longer (it wraps one more line at 390), differs from HEAD by a handful of pixels at a channel delta of 1 to 11 in nine sections that use nothing that changed.** I read that as sub-pixel anti-aliasing from the shift, not as a change, and did not prove it more than that: the same sections are identical against themselves and identical in the first column.

**The words for a vanished row (22 Nov 2026, Sam's ruling): the watcher's four kinds became three messages, each true.** The first build showed "We couldn't reach the server" for every kind; that sentence is correct for ONE of them.

| watcher says | message | action |
|---|---|---|
| `deleted`, `missing` (one message on purpose: the person does not care whether Grasp can prove it was deleted, and often it cannot) | **"This <thing> isn't here any more."** | **Go to Library** or **Go to Home**, whichever the screen sits under |
| `session` | **"You've been signed out."** | **Sign in again**: the sign-in screen built for the redirect (`/login?next=<this page>&session=ended`, one screen, not a second one) |
| `unknown`, and any plain failed read | **"We couldn't reach the server. Check your connection and try again."**, unchanged: it is correct for this case and only this one | Try again |

- **One module holds every sentence: `lib/lost.ts`** (`lostFromError`, `lostCopy`, `goneTitle`, `BACK`, `SESSION_LOST_COPY`, `mostSpecific`). `ConnectionLost` takes `reason`, `thing`, `plural` and `back`; its default is the old behaviour byte for byte. The two actions that leave are `Button`s doing a full-page navigation (no router hook, and a page that went stale gets a fresh server render). The session sentence is the sign-in screen's title plus a full stop, derived, so the two cannot drift; "Go to Home" is a test-pinned copy of the 404's button.
- **Wording per screen:** summary "This summary isn't here any more." (Library); quiz "This quiz isn't here any more." (Library); flashcards **"These flashcards aren't here any more."** (plural: the grammar forces it) (Library); audio/video reader "This audio|video|recording isn't here any more." (Library); the upload screen "This document|text|audio|video|recording isn't here any more." (**Home**: it sits under Home, not under a source); the link box **"This link isn't here any more."** with its existing **Try again** (start over) and no Library/Home button, because the box already sits on Home or New source, and "You've been signed out." with "Sign in again" in place of Try again. **Beyond Sam's lines, mine, flagged:** the labels "Go to Library" (the pattern of the 404's "Go to Home") and the plural. Two watchers on the upload screen: the more specific reason is said (session, then gone, then a failed read).
- **STILL INACCURATE, KNOWN AND NOT FIXED:** a read that FAILS (a thrown error, as opposed to reading empty) is shown as "couldn't reach the server" even when its real cause was an expired token. Nothing has been observed about the error PostgREST returns for one, so it is not guessed at; when someone sees it, `classifyAuthCheck` is the place to teach it.
- **Proof.** `lib/lost.test.mjs` (14: the mapping of all four kinds and of a plain error, the more-specific rule, every sentence verbatim, each screen's noun, the destinations, a hostile path never carried into the sign-in address, and each of the three renderings plus what pressing each button does), the link box's two new states in `components/LinkBox.test.mjs`, the screens' wiring pinned in `components/ConnectionLost.test.mjs` (nine pins changed on purpose, each with a note: they pinned a boolean). **Scratch mutants: 53 (the mapping, every sentence, every destination, the component's reasons and default navigation, the link box, the session address and the new description, each screen's noun and way back), 0 surviving.** The first pass caught 51 and left TWO real gaps, now closed: the button's default navigation (every test injected a fake one) and the summary's first notice (only the second was pinned). **Existing screens unchanged, against a HEAD worktree:** the five existing auth pages **30 of 30 identical** (only the sign-in-again screen differs, by its new description); the style guide's first column: all 46 sections above the blocks that grew are identical apart from the known-animated Quiz section; the sections BELOW the Links block (Sidebar, Three-panel layout, Icons, Offline banner) differ by 1 to 10 levels on a few pixels, **all of them sit after a block that grew by about 340px** (the working tree compared with itself is identical for them), which is the position effect seen before, not a change. Measured at 1440, 390 and 360 in both themes: every notice and card renders its own sentence and action, no overflow, every button 40px.
- **NOT proved:** a real signed-out or deleted-row screen through a real panel (no session here), and a real navigation from "Go to Library" while signed in.

### Starting a new source

**Built 24 Sep 2026** (`/upload`).

- **"Choose a document", not "Drag and drop your document".** There is no drag
  and drop on a phone. The drop handlers stay in the code because they cost
  nothing and never fire on touch, but the promise comes off the screen.
- **A full-screen destination gets a titled top bar** — its name where Home
  puts the logo, on `bg/weak-50` under a hairline. Which top bar shows is keyed
  off the route inside `MobileNav`, because a layout cannot read a prop from
  the page inside it. A stopgap the source-page pass will likely replace with
  something that also carries that screen's `+` and pills.
- **`ProcessingState`'s track was a flat 368px** and overflowed a 360 phone. It
  is fluid now, capped at the drawn width. It renders here during an upload,
  not only on the source page, which is why it was fixed in this pass.
- Three things on the frame are still not built, all pre-existing and none of
  them mobile: the Document / Audio & video / Record tabs (two go nowhere), the
  link field (Phase 7), and Paste text (its own screen). The frame's format
  line also reads "PDF, DOCX or TXT" where the build says "PDF, up to 50MB" —
  the accept filter is `application/pdf`, so the frame is ahead of the code.

- **Starting a new source never requires going Home.** On the web this is the
  **"+ New source"** button on the source page. On mobile it is a **`+` in the
  source page top bar**, and it opens a **full screen, not a sheet** — same
  three tabs (Document, Audio & video, Record), the Upload file / Paste text
  toggle, and the paste-a-link field.
- That screen is a **top-level destination**, so its top bar carries the
  **hamburger** and opens the nav drawer, not a back arrow.
- **There is no drag and drop on a phone.** The Document tab shows "Choose a
  document", the size and format line, and a **Browse files** button that opens
  the phone's own file picker. Do not ship "Drag and drop your document" on
  mobile.

### Auth

**Built 24 Sep 2026.** One breakpoint carries the whole screen: below Tailwind's
`sm` (640px) is the mobile frame, at 640 and up is exactly what was there
before. 640 is a build-time choice — the frames are 390 with a 360 floor, but
the thing that actually forces the breakpoint is the social button row, which
needs about 390px of its own and clips on any viewport under roughly 460.
One breakpoint for the screen beats three that each need remembering.

Two deviations from the frame, both deliberate and both flagged to Sam:

- **The header has no language picker.** The frame draws one (flag, "EN",
  chevron) and MOBILE.md names it. There is no i18n in the product and nothing
  for it to switch, so it is not built — pending an answer on whether it ships
  inert like the social buttons, or waits.
- **The OTP boxes are fluid, capped at the drawn size.** The frame's six 48x56
  boxes 9px apart are 333px of row, and at the 360 floor there are 320px
  between the margins. There is no 360 frame for the OTP screen, so the rule
  decided it: nothing clips. Each box flexes and caps at 48, which is the frame
  exactly at 390 and above, and 45.8px each at 360.

- **Auth drops the orange marketing panel entirely on mobile.** It is a desktop
  device; there is no room beside a form on a phone and no reason to stack it
  above one. The form column becomes the screen — logo and language picker in
  the header, form below.
- **Auth forms are top-aligned, not vertically centred.** Register is taller
  than a 390×844 viewport and centring makes it collide with the header. Forms
  scroll from the top.
- **The Google and Apple buttons stack, full width, one per row.** This is the
  answer to the 360px overflow: side by side they clip — "Sign in with Apple"
  loses its last letters. Do not shorten the labels and do not drop to icons;
  stack them. The row goes vertical, each button fills the width, 10px between
  them, 48px tall.

### Naming — already applied in Figma, must match in code

- **"New Chat" is retired everywhere.** The button on the source page is
  **"+ New source"**. Grasp is not a chat. Renamed across all 158 instances in
  both themes in Figma. If you find "New Chat" in the code, it is wrong. (As of
  24 Sep 2026 there is none.)
- The sidebar item is **Home** with a home icon. Unchanged.

### On the token traps

MOBILE.md restated the three design token traps. They are not repeated here
because the list under "Design token traps" below is longer. On `bg/white-0`
MOBILE.md was right and this file was wrong: it said the dark value was
`#000000`, and the claim here that it was `#0b0b0c` "in both the code and the
Figma variable" was never true — nobody had ratified it and the variable had
not been changed. Settled 25 Sep 2026 at `#18181b`. The traps still bite on
mobile exactly as they do on desktop.

---

## Scope right now

Stated 26 Oct 2026, from what this file and HANDOFF.md record. **"Verified" means a
person used it; passing tests is "built, unverified".** Where a status is not
recorded below, it is not known.

The scope is still four things. Nothing else.

1. **Bring in a source** — upload a document, paste text, upload audio or video, paste a link.
   *Documents: built. Audio: slice one built, unverified (28 Oct 2026): one small file, no
   chunking, no transcript view. Video and links: not started* (the Home tiles still render
   disabled with "Not available yet"; the link field is inert until Phase 7).
2. **Record and transcribe** — record in the browser, transcribe on stop.
   *Not started.* Nothing writes transcripts yet.
3. **Generate** — summary, quiz, flashcards, each citing its page or timestamp.
   *Built, all three.*
4. **Library and per-file history** — with the latest-of-each-kind rule (flashcards
   are the recorded exception) and the delete cascade. *Built.*

**Verified by Sam in a real session.**
- Quiz: setup, generating, cancel, taking, results, review, retake, History, and the
  landing on the finished quiz.
- Flashcards: deck home in all four states, the flip, grading, bring-back, the
  waiting screen, session done, All cards, Review early.
- Summary: generation on real documents and its live updating (3–4 Oct), and a 152-page PDF run through `generate-summary` after the
  liveness fix (27 Oct): complete, coverage reported, no duplicated sections.
- The Document view (the rendered PDF) at a 440px width (27 Oct); a narrow width, not a handset.
- Read aloud: heard on real audio (29 Sep, 3 Oct) for reading, highlighting and
  follow mode.
- Migrations applied through `20261012100000`; both Edge Functions deployed.

**Built, unverified.**
- Auth, recorded as "verified end to end against the live project" (22 Sep); it does
  not say by whom.
- The reader (Document and Text views, page jump, search, index, zoom). Sam used the
  Document view and found the selection defect, but no full pass is recorded.
- The read-aloud selection menu (4c): never heard, never tried on a real PDF.
- Library, per-file history and the delete cascade. The cascade is proved against
  the migrations, not the live database.
- Mobile (auth, home, new source, source page): built to the frames and checked at
  360 and 390 in a desktop browser. Never opened on a handset.
- Dark mode: seen once and looked right; it has not had a proper pass.
- The Edge Function glue: all four functions (`generate-quiz`, `generate-flashcards`,
  `generate-summary`, `extract-document`) are under a harness (27 Oct, mutation-proved) that
  does not prove PostgREST, the model or the edge runtime. The summary worker has a known
  defect the harness found, now fixed in the code (and its silent run-row insert; both need `generate-summary` redeployed; see "The summary glue").
- Concurrency (two readers grading one card), and the quiz failure screen.

**Planned, not started.** Each is already written down above.
- Recording and transcription, audio/video upload, links, and their failure states
  (no error copy exists; do not invent it).
- The panel's minimise control. (The ask box and the ask-thread table are NOT planned: see "The ask box is removed".)
- Adding cards to an existing deck; the scheduling cost of reviewing early.
- The closed-state redraw of screen 12 in Figma (Sam parked it and asked to be
  reminded).
- Capturing the section heading at generation time; the `last_rating` column; an
  interactive-stroke token.
- The `resolveQuestions` decline-classification flaw.
- Waits, as before: the rest of the settings pages (Privacy; General, Profile and the account menu are built), share sheets, subscription,
  the eight interaction states, the full empty-state set.

**Next:** no piece is queued. The two concurrency gaps stay on the unproved list (a real Postgres is deliberately not being installed).
Ask before starting anything.

A finished design system is not a to-do list. When something feels like it belongs
in scope, it probably does not. Ask.

---

## Stack

- **Next.js 16** (App Router), TypeScript, React Server Components by default.
- **Tailwind CSS** with the design tokens below mapped into the theme.
- **Supabase** — Postgres, Auth, and Storage. Row Level Security on from the first
  table, not retrofitted.
- **Groq `whisper-large-v3-turbo`** for transcription (free tier; async, not streaming,
  which matches the transcribe-on-stop decision). Chosen over AssemblyAI on 28 Oct 2026;
  the cost is that confidence is per segment, not per word. See "Audio and video: the
  nine rulings".
- **Claude** for summary, quiz and flashcard generation.
- **Vercel** for hosting.

See `BUILD-PLAN.md` for why each one, what it costs, and where the free tiers run
out.

### Scaffold decisions (21 Sep 2026)

Settled while running `create-next-app`. Versions pinned by the scaffold:
Next 16.3.5, React 19.2.8, Tailwind 4, TypeScript 5, ESLint 9.

- **No `src/` directory.** `app/` and `components/` sit at the repo root, which is
  what the `components/` convention below assumes.
- **Import alias is `@/*`**, rooted at the repo root.
- **Turbopack** is the dev and build bundler — it is the Next 16 default, so
  `next dev` already uses it and the scripts carry no `--turbopack` flag.
- **Tailwind 4 has no `tailwind.config.js`.** Theme configuration is CSS-first:
  the design tokens go in an `@theme` block in `app/globals.css`, wired through
  `@tailwindcss/postcss`. Anything written for Tailwind 3 config files does not
  apply.
- The folder is `Grasp` but npm names cannot carry capitals, so the package is
  named `grasp` in `package.json`.

### Phase 0 decisions (22 Sep 2026)

Settled while building the design system in code.

- **The foundations board is the source of truth for colour**, not the 19,406px
  swatch dump on the same page. The board is named "Grasp — design foundations
  (current)"; the dump is legacy. 19 colour tokens and six radii. The ten
  type steps read off that board were wrong — see **The type ramp** below.
- **Spacing was measured off the Light Theme frames.** The file sits on
  Tailwind's own 4px grid — 8, 12, 14, 20, 24, 40 all land on it — so the base
  scale is kept and only one recurring off-grid value is named
  (`--spacing-source-card-gap`, 15px, the gap between the three source boxes).
- **Cal Sans is vendored**, the lean "cossui" variable cut from
  github.com/calcom/font, SIL Open Font License, with `OFL.txt` beside it.
  Onest comes from Google via `next/font`. No new package dependencies.
- **Tokens ship exactly as drawn, and components avoid the broken pairings.**
  `bg/white-0` still goes pure black and the "lighter" state tokens still
  invert. Notices use `bg/weak-50` with a 3px orange left border instead of a
  state tint.
- **Icons are exported assets, never hand-drawn.** They live in `public/icons`,
  committed rather than linked because Figma's asset URLs expire after a week.
  The one edit made to them is swapping the baked stroke hex for
  `currentColor`; `Icon` renders them as a CSS mask so they take a token colour.
- **Where the frames contradict a locked decision, CLAUDE.md wins.** The
  sidebar is Home and Library — the Search item and the "+ New Chat" header
  button are not built. As of the copy pass of 22 Sep 2026 that item reads
  "Search" rather than "Search Chats", which settles the vocabulary clash but
  not the lock on the sidebar, so it stays out until Sam says otherwise.
- **Responsive**: desktop layout holds from 1024px. Below that the right panel
  goes first, then the sidebar. That drop order still holds. What has changed
  since it was written is that mobile is now designed — see **Mobile** above —
  so below 1024px the frames decide, not the build.
- **A variant owns its ground and its ink.** Do not re-colour a Button by
  passing `bg-*` or `text-*` alongside a variant — two utilities of the same
  kind resolve by stylesheet order, not by the order written, which produced an
  unreadable toast in dark.
- **The error state does not use a state tint as a ground.** Inputs keep
  `bg/weak-50` and carry the error on a `state/error/base` border and red helper
  text, the same reasoning as Notice.
- **Hover is a token per variant** (`--hover-*`). The brightness filter that
  preceded them is gone. `bg/weak-50` to `bg/soft-200` was a 0.8% move in light,
  which is why the token pair could not do this job.
- **Anything that floats uses `--surface-raised`** — toast, menu, dropdown,
  popover. In dark it sits lighter than its ground and carries a hairline
  border. A dark surface with neither is invisible: the toast measured 1.00:1
  against the page before this existed.
- **Error copy uses `--state-error-text`**, a text-weight red (`#c0332f` in
  light, 5.13:1 on `bg/weak-50`). `state/error/base` is for borders and icons
  only — it is 3.35:1 on weak-50 and cannot carry 13px text.
- **Pending tokens carry `color-mix` off their base token, never a guessed hex.**
  That way an unratified value is obviously derived and cannot quietly become
  part of the palette.

### Tokens ratified (22 Sep 2026)

No colour token is pending any more. `surface-raised` and
`surface-inverse-raised` were deleted rather than filled in — the toast uses
`bg/strong-950`, `text/white-0` and `bg/surface-800`, all of which invert, so
it needs no border to read against the page.

- **Hover tokens are named by the surface, not the component**: `hover/primary`,
  `hover/weak`, `hover/strong`, `hover/error`. Weak and ghost grounds share
  `hover/weak`; dark grounds share `hover/strong`.
- **`state/error/text`** is `#d02533` / `#fb3748`, for error copy only. Borders
  and icons stay on `state/error/base`.
- Colour quarantine is empty: the required asterisk is `state/error/base` and
  the divider rule is `stroke/soft-200`. `purple/200` is ratified as the avatar
  accent.
- **The radius scale is six values**, from the Style Guide's Radii board: 6
  chips and tags, 10 small buttons and menu items, 12 buttons, inputs and OTP
  boxes, 14 cards, toasts and inline notices, 18 dialogs, panels and big cards,
  full for pills, avatars and status dots. Nothing else is a radius. The
  **03-Border Radius variable collection in Figma is stale** and disagrees —
  ignore it, the board is what counts.
- The screens were drawn before that settled and used 8, 15, 16, 24 and 30.
  They are mapped onto the six by role, not kept as exceptions. The logo's
  10.667 corner is the artwork's own geometry, not a scale step, and lives
  inline in `Logo.tsx`.

### Phase 1 decisions (22 Sep 2026)

- **Next 16 renamed `middleware.ts` to `proxy.ts`.** The build still accepted
  the old name; the dev server did not, and every route 404'd. The exported
  function is `proxy`.
- **Routes**: `/login`, `/register`, `/verify` are the auth group; the app lives
  at `/home` behind an `(app)` group that is `force-dynamic`. `/` is still the
  Phase 0 stub and `/styleguide` still exists. **SUPERSEDED 7 Dec 2026: `/` is the
  landing page for anyone without a session. See "The landing page" near the top.**
- **Auth inputs are not product inputs.** The frames draw them on `bg/white-0`
  with a border at radius 10 and a leading icon. `AuthField` is separate from
  `Input` on purpose.
- **The full name lives in `profiles`.** `user_metadata` is only the transport
  that carries it through `signUp` to the trigger that writes the row — never
  read it as the store. The trigger is `security definer` with an empty
  `search_path` because at signup there is no session to satisfy RLS with.
- **Submits are disabled until the form is valid**, on Login, Register and the
  OTP screen. That is a drawn state, not an embellishment.
- **The OTP lockout promise is dropped permanently.** "2 attempts left before
  we lock this for 15 minutes" is gone from the code and from the frame.
  Nothing counts attempts and nothing locks.

### Phase 1 is complete (22 Sep 2026)

Verified end to end against the live project: sign up, receive a 6-digit code,
verify it, land on the dashboard, with the sidebar showing the name from
`profiles` — which proves the signup trigger fired and RLS allows the owner
through. Eleven tables, RLS enforcing on every one (checked from outside: an
anon insert is rejected with `42501` on all eleven).

What Phase 1 does not include, by design: no upload, no generation, no Library
page. The three source boxes and the link field on `/home` are present and
inert until Phase 2.

Three Supabase settings the code depends on — the Confirm signup template on
`{{ .Token }}`, OTP expiry at `600`, and Email OTP Length at `6`. They are in
`supabase/README.md` with how each one fails. `supabase/verify.sql` re-checks
the schema after any migration.

**GoTrue cannot distinguish an expired OTP from a wrong one.** Every failure
returns code `otp_expired`, message "Token has expired or is invalid", HTTP
403. The designed expired screen is therefore unreachable, and failures report
invalid, which is true either way. Separating them needs our own send
timestamp, not the API.

### Realtime (22 Sep 2026)

`sources`, `activities` and `summaries` are in the `supabase_realtime`
publication. `sources` and `activities` are `replica identity full`;
`summaries` is left at the default.

**`replica identity full` does not do what it is often assumed to do.** The
`new` record always carries every column, so a status change reaches the UI
with its `error_code` regardless. What `full` buys is the `old` record on
UPDATE and DELETE, and the ability to filter DELETE events at all — which
Phase 4 needs for the delete cascade to clear rows from the UI live.

### What extraction can and cannot recover (23 Sep 2026)

A PDF text layer carries no semantics. `lib/document-text.ts` recovers only
what is genuinely present — bullet markers, blank-line paragraph breaks, short
unpunctuated lines whose next line does not continue in lower case, and runs of
decorative characters, which become a real divider rule.

**Some PDFs have no line breaks in their text layer at all.** Those pages
extract as one unbroken run and will render as a wall of text. That is a limit
of the source, not a bug to fix: without line breaks there is nothing to infer
structure from, and guessing sentence boundaries would invent headings that are
not there. Leave it alone. The fix, if one is ever wanted, is a better
extractor — not cleverer heuristics over the same input.

**The heading rule is deliberately tight, and should stay that way.** Missing a
real heading costs a wall of text, which is honest. Inventing one puts words on
screen that are not in the document, which is the same failure as a wrong page
number. A wrap can fall inside a proper noun — "…on Amazon Kindle Direct" /
"Publishing (KDP)…" — so a capitalised next line proves nothing. Headings are
therefore capped at 8 words and 60 characters, and rejected outright if they
fill the page's wrap column. Single-word headings like "Introduction" are
currently missed as a consequence; loosening for them would reopen this.

### Latency: which round trips actually matter (23 Sep 2026)

**Optimise browser-to-server round trips. Do not optimise server-to-database
round trips.**

In production the server sits beside the database — `vercel.json` pins
functions to `lhr1`, which is the same London region as the Supabase project
in `eu-west-2`. That link is a few milliseconds. The browser-to-server link is
not: users are in Lagos on mobile data, and that stays slow no matter what is
deployed where.

This inverts how a dev-machine measurement reads. Locally the server is in
Lagos and the database in London, so every query looks expensive and it is
tempting to optimise queries. That is measuring the developer's commute, not
the product. A page making four database queries is fine. A page making four
sequential requests from the browser is not.

Practical consequences:

- Fetch on the server and send one response. Never make the browser fetch
  something the server could have included.
- Watch payload size, not query count. The document page ships 32.7KB of
  extracted text for an 18-page PDF, and that crosses the slow link.
- Queries that do not depend on each other still go in one `Promise.all` —
  three trips is wrong at any latency, it is just cheap to be wrong in
  production.
- A local timing that looks alarming may be nothing. Ask which link it crosses
  before optimising it.

### Theme (23 Sep 2026)

Light, Dark or System, chosen in the sidebar's account block and remembered in
`localStorage` under `grasp-theme`. **Default is LIGHT** (2 Dec 2026, Sam; it was System): a device that has never chosen sees light whatever its operating system says. System is still a choice, and a stored "system" keeps following the OS live.

- **The class is still the only thing the stylesheet sees.** "System" is a
  stored *choice* that resolves to `dark` on `<html>`; it is not a third mode
  and there is no `prefers-color-scheme` media query in `globals.css`. While
  System is the choice a `matchMedia` listener keeps following the OS, so the
  page changes when the OS does. An explicit Light or Dark never follows it.
- **The choice is applied before first paint** by an inline script that is the
  first node in `<body>`, built from `themeScript` in `lib/theme.ts` so it
  cannot drift from the store beside it. In an effect this would be a visible
  flash of the wrong theme on every load. That script writes to `<html>` before
  React hydrates, which is why `<html>` carries `suppressHydrationWarning`.
- **The default is LIGHT, resolved in the same inline script (2 Dec 2026, Sam).** With nothing stored, or anything that is not exactly `dark` or `system`, the script puts no `dark` on `<html>`: a first-time visitor on a dark phone sees light, signed-out pages included. Only a stored `system` follows the OS, and **the script itself now keeps the change listener for that case** (it re-reads the stored choice each time, so a later Light or Dark is never overwritten): before this, nothing listened on a signed-out page, because only a mounted theme control attached one. Nobody who has chosen anything sees a change. **Someone who never touched the switch and had been following a dark OS now sees light** (that is the point, and the one visible change for existing users). Proved in a real Chrome at 1440, 390 and 360 with the OS light and dark separately, for nothing stored, system, dark and light: the class and the painted background, no theme change after first paint (mutation observer against the paint timing), nothing stored by a visit, and a live OS flip (122 checks); `lib/theme-default.test.mjs` runs the real script in a fake page; 11 scratch mutants all caught.
- **`.light` is an escape hatch for the style guide, and nowhere else.** The
  page puts light and dark side by side, and once `<html>` carries `.dark` the
  left column is a descendant of it. `.light` re-declares the raw token values,
  and `@custom-variant dark` carries a `:not(:where(.light, .light *))` so
  `dark:` utilities stay out of that subtree too. Do not reach for it in the
  app.
- **Theme state is a module store, not component state.** `useSyncExternalStore`
  over `lib/theme.ts`, because the sidebar can be on screen more than once —
  the style guide renders three — and six switches each holding their own copy
  would disagree the moment one was clicked.
- **SUPERSEDED 2 Dec 2026: the sidebar switch is three ICONS, see "The theme switch is icons" below.** (It was: no icons, because the set had no sun, moon or monitor; three words.)

### Document and Text are two views of one source (24 Sep 2026)

Document is the rendered PDF, Text is what was extracted from it. Document is
the default. Text is not a fallback: it is how someone on mobile data reads
their own document without paying for it twice.

- **The saving is the PDF download, not the text.** For an 18-page source that
  is megabytes against 32.7KB. So when the remembered view is Text,
  `PdfDocument` is never mounted — which means `pdfjs` is never imported and
  not one byte of the file is requested. Withholding the *text* would save
  almost nothing and cost a round trip on every toggle, so the text always
  ships with the page in both views.
- **The choice is a cookie, not localStorage**, and that is the whole design.
  A choice the server cannot read until hydration is a choice made too late:
  the first render would have to guess Document and start fetching a file the
  reader did not ask for. The cookie is on the request, so the server knows
  before it renders. It is written from the client on toggle, so toggling
  itself costs nothing.
- **The URL is signed even when the opening view is Text.** A signed URL is a
  string, not the file — one in-region call, nothing across the slow link —
  and having it already means switching to Document is instant rather than a
  Lagos-to-London round trip for something the server knew.
- **Once loaded, the PDF is hidden rather than unmounted.** Toggling back and
  forth would otherwise re-download it. Hiding reads to the page virtualiser
  as "scrolled far away", which is a path it already takes: canvases are freed
  and redrawn on return.

### The PDF view (24 Sep 2026)

Built in four pieces, each reviewed on its own: one page rendering, then all
pages virtualised with selectable text, then the Document/Text toggle, then
the page chip scrolling to its page.

- **A PDF is a printed artifact and paper is white.** The page stays white in
  both themes, dimmed to 85% in dark rather than inverted. The chrome around
  it follows the theme normally.
- **Only pages near the viewport are drawn**, but every page is measured up
  front, so the scrollbar is honest from the first paint and never jumps.
  Pages that scroll away have their canvas freed (`width = 0`) and their text
  layer emptied; the container keeps its height either way.
- **The invisible text layer over each canvas is load-bearing**, not a nicety.
  It is what makes the text selectable, and read-aloud will depend on it.
  Canvas renders at `devicePixelRatio` with a transform; the text layer uses
  the CSS-pixel viewport. Mixing those up misaligns selection from the glyphs.
- **The worker is resolved with `new URL(..., import.meta.url)`** so the
  bundler and the library cannot disagree about the version.
- **The page chip scrolls to its page, in whichever view is being read.** That
  is the point of it: a page number you have to go and find yourself is a
  weaker claim than one that puts the page in front of you. It is a button
  now, and its accessible name is still just "Page 7" — the role says it can
  be pressed and no new copy was invented for it.
- **Pages carry one id per view** (`pdf-page-N`, `text-page-N`) because both
  views can be in the DOM at once. The chip scrolls to whichever is visible,
  tested with `offsetParent`, which is null inside the hidden one.
- **The sticky header's height is measured, not guessed**, and published as
  `--source-header-h` for the pages to use as `scroll-margin-top`. The header
  has a second line only when the page count is known, so a constant would be
  wrong half the time and the chip would scroll its page under the header.

Known and open: the scale is fit-to-width from page one's dimensions, so a
document mixing portrait and landscape will size the odd pages wrongly. A chip
clicked in the second or two before the PDF has loaded does nothing.

### The type ramp (25 Sep 2026)

**`app/type-ramp.css` is generated. Do not edit it.** It comes from the table
in `TYPE-RAMP.md`, which is the Figma file's own text styles emitted from
`getLocalTextStylesAsync` — 79 steps. Regenerate with `npm run gen:type-ramp`.

The old ramp was ten steps measured off frames and named by role. It was wrong
in four separate ways, and every type question the mobile work raised traced
back to one of them: sizes that are not steps in the file (19, 14.5, 13, 11), a
leading family the board never listed (`/26`), an entire Cal Sans scale folded
into role names, and `page-title` at 32/40 where `Cal Sans/3XL` is 32/36.
Generating removes hand-transcription, which is what produced all of it.

- **Weight is part of the token, not a separate axis.** Leading varies by
  weight at the same size — `onest-regular-sm` is 16/26 where
  `onest-medium-sm` is 16/24 — so putting a `font-*` utility on top of a step
  gives a leading that belongs to a different one.
- **Leading is never computed.** Cal Sans runs size + 4 until 20 and then
  drifts. Every value is read from the table.
- **Role aliases survive, but they point at a step rather than carrying
  numbers.** That is the whole failure mode being closed off: an alias with its
  own numbers is a place the code can drift from Figma unnoticed. 148 call
  sites keep working; prefer the canonical names in new work.
- **Four aliases had no canonical home.** Sam placed them by role rather than
  by nearest neighbour, which is the right basis: there are four size steps
  below 18 and a role for each, with weight separating the pairs that share a
  size. Nearest-neighbour had put two roles on 12 and left 16 empty.

  | alias | was | now | change |
  |---|---|---|---|
  | `card-title` | 19/26 | `onest-semibold-md` 18/26 | −1px |
  | `body-large` | 16/24 | `onest-regular-md` 18/28 | +2px, +4 leading |
  | `body` | 14.5/22 | `onest-regular-sm` 16/26 | **+1.5px, +4 leading** |
  | `small` | 13/19 | `onest-regular-xs` 14/20 | +1px, +1 leading |
  | `caption` | 12/16 | `onest-regular-xs-1` 12/16 | unchanged |
  | `micro-label` | 11/15 | `onest-medium-xs-1` 12/16 | +1px, +1 leading |

  **`body` going up is deliberate.** Grasp is a reading product and the mobile
  frames set every reading passage at 16/26. **`micro-label` staying at 12 is
  deliberate too**: 10px uppercase is unreadable on a phone in poor light.

  Proved rather than assumed, because it is the largest visual change in the
  mobile pass. `check:overflow` passes on all five routes at 360 and 390, and
  an A/B on the live page — forcing `.text-body` back to 14.5/22 and diffing
  the set of clipped elements — found **nothing that fit at 14.5 and clips at
  16**, on the style guide, `/login` and `/register`, at both widths. The
  elements that do truncate are `text-ui-label` and `text-cal-md`, neither of
  which the change touched, and they truncated before it too.

- **One role per step, the whole way up.** When `body` took 16/26 it collided
  with `body-large`, so `body-large` moved to `onest-regular-md` 18/28 rather
  than being left as a name with no meaning.
- **`body`'s base rule was outside the ramp**: `body { font-size: 14.5px }` sat
  in `@layer base` where no ramp change could reach it. It follows `--text-body`
  now.
- **A Cal Sans element takes a Cal Sans step.** `text-card-title font-display`
  gave Cal Sans glyphs Onest metrics; those call sites are on `text-cal-md` and
  `text-cal-lg` now.

### Generation must say which kind of failure it hit (25 Sep 2026)

"We could not reach the model" and "the model had nothing to say about this
page" are different facts, and only one of them is the reader's document. The
second is a limit of the material; the first is Grasp's problem and the copy
has to own it.

- **A batch that cannot reach the model stops the run and keeps what is
  written.** It used to throw out of the loop into the outer catch, which
  marked the whole activity `failed` — and `SummaryPanel` returns the failure
  notice before it ever reaches the sections branch, so pages that had been
  generated and paid for vanished off the screen. With an almost-empty API
  account that is the common case, not the rare one.
- **The reason is carried, not flattened.** `error_code` on a `partial`
  activity is the classified API code (`no_credit`, `generation_auth_failed`,
  `generation_rate_limited`, `generation_overloaded`, `generation_truncated`,
  `generation_handover_failed`) when the run was stopped, and
  `incomplete_coverage` only when the model was reached and had nothing usable
  to say. The notice picks its second line from that.
- **`generation_runs.error_code` records it** so the next occurrence does not
  need a person to guess, alongside `batches_empty`. An empty batch and a
  fully-rejected batch are told apart by `items_returned`: zero means the model
  returned nothing, non-zero with `batches_empty` means it cited chunks it was
  never shown.
- **A resume prunes before it appends.** Re-running from the first uncovered
  page would otherwise append a second set of sections for every page after it
  that had already worked. Only a user-initiated retry prunes; a continuation
  is doing work nobody has done yet.

### A truncated batch splits rather than fails (27 Sep 2026)

The 20-page document that stopped at page 12 was `generation_truncated`, with
`items_rejected: 0`, no blank pages, 11s of wall clock and credit never
involved. The batch reply hit the output ceiling. Citations, timeouts, billing
and the prompt were all ruled out by the run record before anything changed.

- **`stop_reason: "max_tokens"` means "too much to ask for in one reply", not
  "this document cannot be summarised".** A batch that truncates now halves and
  retries — 8, 4, 2, 1 — and only a single chunk that still truncates ends the
  run, at which point it goes `partial` with the pages it did get.
- **Raising the ceiling instead would move the cliff, not remove it.** The
  ceiling is per-reply and cannot know how much a particular batch needs, so a
  denser page finds it again. Halving asks a smaller question until the answer
  fits, needs no number guessed in advance, and tunes itself per document.
- **The smaller size sticks**, including across a handover — it rides on the
  job. A document dense enough to truncate once is usually dense throughout,
  and resetting would pay for the same discovery at every batch.
- **Only the truncated batch is redone**, so the cost is one wasted call per
  halving: at most three from a batch of eight.

**The ceiling is a flat `MAX_OUTPUT_TOKENS = 4000`.** It was
`min(3000, 300 + maxSections * 220)` — 520–1620 in practice, with the 3000
unreachable. That formula encoded an assumption about how long a section would
be, and the truncation proved the assumption wrong; scaling it up would have
kept the cause and moved the symptom, so it is deleted rather than adjusted.
`maxSections` still scales how many sections the prompt *asks* for. What it no
longer does is set the reply's ceiling — those were tied together, which is how
one wrong assumption set both.

**`max_tokens` is a ceiling, not an allocation.** Billing is on tokens
generated, not tokens permitted, so headroom is free until it is used. The
trade is not headroom against waste per truncation — it is that truncation
becomes rare. 4000 is about 3% of the 128,000 `claude-sonnet-5` allows, which
leaves halving as the backstop rather than the mechanism.

**The overview has its own ceiling, `MAX_OVERVIEW_TOKENS = 1000`.** It is not
4000, because the overview genuinely should be two or three sentences and a
real backstop against a runaway reply is worth keeping. It is not 400 either —
that was derived from the specified length, which is the assumption the batch
truncation disproved. 1000 is about fifteen times the ~60 tokens asked for.

**A dropped overview is recorded.** A cut-off overview is replaced with nothing
rather than shown half-written, which is right for the reader and a dead end
for whoever later asks why a summary has no overview.
`generation_runs.overview_truncated` says so. It is a column and not an
`error_code` because the run did not fail, and having to decide whether an
`error_code` on a complete run meant failure is the guessing this removes. It
is in the diagnostic query; it is deliberately not in the UI.

**Known behaviour, benign: the model writes longer sections than the prompt
asks for.** The prompt says 2–3 sentences, about 35 words, never more than 50.
Six of those is roughly 600 tokens, and the old 1620 ceiling still truncated —
so the output is several times longer than specified. A fuller summary is not a
wrong one, so this is recorded rather than corrected, and the prompt stays
untouched. It matters if section length ever needs to be relied on: it cannot
be, today.

### The coverage sweep, and pages with nothing on them (27 Sep 2026)

Two runs of the same 20-page document missed different pages — 13, 14 and 20 —
with `items_rejected: 0`, `progress_done 20/20`, no truncation and 17.8s. Every
chunk was sent and every batch returned sections. The model simply did not
write about those pages. That is judgement, not a fault.

- **The sections cap made two of the three structural, and it is fixed.**
  Chunks never span a page, and a sparse document is one chunk per page, so
  `BATCH_SIZE = 8` means a batch spans 8 pages. The old rule was
  `min(6, ceil(pages * 1.5))`: it wanted 12 and allowed 6, so **two pages per
  batch could not be represented** no matter what the model did. Pages 13 and
  14 were in batch two. Page 20 was in the last batch — 4 pages against a cap
  of 6 — and that one is genuine consolidation.

  `sectionsForBatch` in `_shared/citations.ts` now reads
  `max(1, pages, min(6, ceil(pages * 1.5)))`. **One section per page is a
  floor the ratio cannot drop below**; the 1.5x ratio still governs dense
  documents, where several chunks share a page and a page can carry more than
  one idea. It is a named function with tests rather than an expression inline,
  because breaking this invariant is silent: the model consolidates, a page
  goes unrepresented, and nothing errors.

  **The sweep is the right net for judgement and the wrong fix for
  arithmetic.** A defect that guarantees gaps on every sparse document — which
  is most of what gets uploaded — would have been hidden by paying for extra
  sweep calls forever.
- **Watch for truncation at 8 sections.** A sparse batch now asks for 8 where
  it asked for 6, against the flat 4000-token ceiling: 500 tokens per section
  before it truncates, about 10x the specified body length and ~1.9x what the
  model was measured actually writing. Halving is the backstop and it still
  shrinks the ask monotonically — 8 chunks ask 8, then 4 chunks ask 6, 2 ask 3,
  1 asks 2, which is covered by a test. **If truncation does start appearing on
  sparse documents, the batch size is wrong for them, not the cap.**
- **Coverage is swept, not hoped for.** We already measure exactly which pages
  are uncovered, so each gets its own small call about that page alone — the
  opposite of the question that lost it, since the batch prompt invites
  consolidation across a stretch of document. Only the gaps are redone, so it
  costs one small call per missing page and converges.
- **The sweep prompt may answer "nothing".** It says so explicitly, because a
  model with no way to say "there is nothing on this page" can only comply by
  inventing something — the failure the citation rule exists to prevent.
- **Three outcomes, not one.** The model could not be reached; the pages were
  never asked about; the pages were asked about directly and had nothing in
  them. Only the middle one is worth a retry. `pages_without_content` is the
  third, and it offers no Try again, because retrying cannot change it.
- **"Couldn't be generated" and "had nothing in it" are different sentences.**
  The notice reads "Pages 13–14 and 20 had nothing to summarise." and drops the
  "Missing:" line, which would otherwise say the same numbers twice.
  `formatPageSentence` joins for prose where `formatPageRange` joins for a
  label; neither ever bridges a gap it did not measure.

**An API failure cannot produce a scattered gap.** `callClaude` throws on any
non-OK response and the loop had no catch of its own, so a billing or
rate-limit failure always killed the entire run rather than skipping a batch.
Gaps at scattered pages are empty or fully-rejected batches, not billing. Worth
remembering before reaching for the prompt: check `items_returned` first.

### One generation per source, and a heartbeat (3 Oct 2026)

One source was generated **seven times in seventeen minutes**, gaps of 39 and 51
seconds, every run succeeding and every one paid for. Found from
`generation_runs`, which is also what disproved two wrong explanations: three
overlapping executions in the logs were three different sources, not duplicates,
and the 4-minute stall was not the cause of the seven.

**Two separate problems. Do not merge them.**

- **The seven runs were caused by a latch in `useWatchedRow`.** The first
  terminal row it saw set a flag that made every later event and poll a no-op for
  the life of the component, and `enabled` / `filter` never change on a new
  generation, so the effect never re-ran. A panel opened on a finished summary
  was deaf to the next run. Confirmed, not inferred: source 9c0aaeaa was
  generated at 18:04:02, the page was opened 45 minutes later on a `ready` row,
  generate was clicked at 18:49:01, the server wrote `ready` at 18:49:51 and the
  screen sat on "processing" for eight more minutes until a reload. A frozen
  screen, a reload, and a History "New summary" button that is enabled while a
  run is going is how a person starts a second run 39 seconds after the first.
  **The gaps are why it was not the stall:** a stall needs at least four minutes
  of silence.
- **The false stall is a real defect, found by construction and never observed
  to fire in those seven runs.** The coverage sweep wrote to `summaries` and
  never to `activities`, so `updated_at` went stale while the run was busy, and
  the UI calls a row stalled after 4 minutes and offers Try again. A sweep that
  took long enough would have shown it. Fixed by the heartbeat below.
- **The server had no guard in either case**, so any second request started a
  second run on top of the first and wiped the summary the first was still
  appending to. That is why both problems cost money, and why the guard is right
  whatever triggered the second request.

- **The server refuses, with 409 `already_running`.** A run whose row was
  touched inside `RUNNING_WINDOW_MS` (4 minutes) is alive. The claim is one
  conditional `update ... returning`, not a read then a write, so two requests
  arriving together cannot both win; a first-ever request that loses the insert
  gets `23505` and the same answer. A refused request writes no `generation_runs`
  row, so attempts are not inflated by phantom runs.
- **`RUNNING_WINDOW_MS` equals `STALLED_AFTER_MS`, on purpose.** The UI offers Try
  again at exactly the point the server stops treating the run as live. A test
  reads the function's source and fails if they drift, because the failure is
  silent in both directions.
- **A 409 is not an error to the client.** `startSummary` returns `ok` with
  `alreadyRunning` and the activity to watch, and the panel restores what its
  optimistic blanking hid. Reporting it as a failure would tell a reader their
  summary had failed while it was being written.
- **`activities.phase` / `phase_pages` are the heartbeat and the progress line.**
  Written before each unit of work (`summarising`, `covering`, `finishing`); the
  write bumps `updated_at`. Not folded into `progress_done/total`: a bar that
  reaches 20/20 and restarts at 0/3 is a small lie.
- **The sweep is grouped: up to 6 uncovered pages or 12 chunks per call.** A page
  is never split across calls. The multi-page prompt cannot be answered by
  consolidating — it demands one entry per page named, with an explicit shape
  for "nothing here". Each section is resolved against *its own page's* chunks
  only, so one filed under page 13 citing a page 14 chunk is rejected. **A page
  the model never mentioned is not an answer**: it is asked again by itself and
  never reported as empty on the strength of silence. A truncated or unparseable
  grouped reply falls back to the old page-by-page sweep, so it can only ever
  have cost one wasted call. If the API itself refuses a group, the sweep stops:
  the identical request page by page would be refused once per page.
- **Copy: "Covering page 15 of 27"** / "Covering pages 13–14 and 20 of 27", from
  the pages the server wrote before the call. The `finishing` phase has **no new
  copy** — it falls back to the existing line; no string was invented for it.
- **Known and left alone:** a retry after a partial run resumes from the first
  gap's chunk and re-summarises every page after it, not just the gaps, which
  contradicts "a retry does not re-spend on pages that worked". Not touched.
- **Deploy order:** the migration (`20261003140000_generation_phase.sql`) first,
  then the function, then the app. The source page selects `phase`, and a column
  that does not exist is a PostgREST `42703`, which 404s every source page — the
  same trap as `sources.outline`.
- **Not proven:** the PostgREST `or=(status.not.in.(...),updated_at.lt....)`
  filter syntax (the SQL it expresses is proven in PGlite), the grouped-sweep
  prompt against the real model, and the start path as a whole — the edge
  function has no tests and no local runtime here.

### The quiz generator (3 Oct 2026)

`generate-quiz`, no UI. The form, the run screens and every word of quiz copy
wait for Sam's transcription of the frames (380:14164 onward), built from the
frame and not from prose. **Not deployed, and the migrations are not applied.**

- **Coverage is by slice, not by hope.** The chunk list is cut into as many equal
  contiguous slices as there are questions, one question owed from each, and a
  question must cite a chunk from *its own* slice. `kind` and `level` are
  assigned in code and recorded from there; the model's claim about either is
  ignored. A quiz drawn from the first pages of a long document looks exactly
  like a good one, which is the summary's lesson again.
- **Mixed is 2 multiple choice to 1 true/false**, and levels are balanced
  (remainder medium, then easy). Kind and level are shuffled from *different*
  seeds: from one seed the same permutation lands on both and six of seven
  true/false come out "hard" (a test pins that). The seed is the quiz's run id,
  so a handover rebuilds identical slots and identical option order.
- **Evidence is a verbatim sentence, checked against the cited chunk.**
  25–300 characters; matched `exact`, then with whitespace collapsed, then with
  typography folded (curly quotes, dashes, ellipsis, soft hyphens) — **no case
  folding, no fuzzy match**. The step that let it through is stored on the
  question (`evidence_match`). What a match proves: the chunk contains the
  sentence. It does **not** prove the question is supported by it; that is still
  the model's claim.
- **A question dropped for failing evidence is coverage loss.** Its slot is
  unfilled, so the quiz is `partial` with `questions_not_written`. It cannot
  disappear into a shorter quiz that presents itself as complete. A model's
  `null` is not evidence a slice is empty: it is asked again with a retry prompt
  that says why, then recorded as unfilled — never reported as "nothing to ask".
- **A question the database did not store is not delivered.** `saveQuestions`
  returns the slots actually persisted and only those count. Found by running
  the resume against the real schema in PGlite: a partial run is renumbered
  1..N, a resume then wrote its missing slot at `position = slot`, and
  `ON CONFLICT DO NOTHING` dropped it silently — the quiz stayed partial for
  ever and nothing said why. Questions are now written at
  `IN_FLIGHT_BASE + slot` (100,000) and renumbered by *slot* order at finish, in
  two phases applied one update at a time, because the unique position is checked
  per row. `UNIQUE (run_id, slot)` is the conflict target.
- **Up front, before any model call:** `capacity` (chunks in scope, free),
  `exceeds_capacity` (422, with the number the text supports — "this document is
  shorter than that" is a fact, not a failure, and finding it after the credit is
  spent is the worst place), `would_replace` (409 until `replace: true`),
  `already_running` (409). **The order is the behaviour**, so it is a pure,
  tested module (`quiz-request.ts`): running beats everything, then 400s, then
  422, then would_replace. A quiz being written must never be answered "would you
  like to replace it". `too_little_text` is still recorded if the shortfall
  somehow surfaces mid-run.
- **Swap on success, per the earlier ruling.** A new run is written beside the
  live one; on success `live_run_id` moves and the rest are pruned in one delete;
  on failure the new run deletes itself and the old quiz was never touched.
  `activities.status` describes the newest attempt, not what is readable — the UI
  must treat "failed, but an older quiz is live" as a state. A worker killed
  mid-run leaves an orphan run that the next successful finish prunes.
- **Batching starts at 15 chunks per call and is NOT a tuned number.** Output
  scales with the question count, not the text, so more than the summary's 8 is
  plausible, but halving on truncation hides a too-large batch as "working, just
  slower and twice the cost". `generation_runs.input_tokens` / `output_tokens`
  are summed per run, truncated retries included. **Raise it from a figure on one
  real document, not from reasoning.**
- **First real run (4 Oct 2026): measurements, not findings.** Source of 6
  chunks, 5 questions, mixed type and level, `generate-quiz` live. Finished
  `ready`, 5/5 slots, about 29 s end to end. Main call: 5 slots, 6 chunks, 24.1 s,
  2838 in / 3139 out tokens. One slot failed `evidence_not_found` and the retry —
  a single-slot call, 3.1 s, 1014 in / 280 out — wrote it, so a failed evidence
  check cost one small call and not a short quiz. Evidence matches: exact ×3,
  whitespace ×2, typography ×0. Sam checked rows 1 and 3 against the document:
  both sentences on the pages claimed, both answered their questions, both
  correct answers right.
  **No per-question token rate is derived from those two calls and none should
  be.** The batch call and the retry call do not use the same prompt (the retry
  adds a paragraph and asks about one slot), so dividing their output by their
  slot counts compares two different questions. An apparent gap between them was
  noted and then withdrawn as a confound; it is an open question, and the reply
  shape logged on every call plus a run that exercises batching are what will
  answer it.
- **Slots per call is capped at 4, and that is untuned.** Chunks bound what goes
  in; slots bound what comes out, and a reply that outgrows the 4000-token
  ceiling is truncated and redone, paid for twice. The first run used 3139 of
  4000 for five slots, so four leaves headroom — on one run, on one small
  document. It applies to the main pass and to the retry sweep. Raise or lower it
  from `generation_runs.output_tokens` and the logged reply shape after a run
  that actually batches.
- **What the quiz logs, and what it never does.** Every call logs which prompt it
  used (`first` or `retry`), the prompt's size in characters, and the reply's
  *shape*: total characters, the JSON's length, and how many characters sit before
  and after it. Counts only — a reply can hold the reader's document, so no reply
  text and no document text is ever logged (a test plants a marker in the reply
  and fails if it reaches a log line). Prose around the JSON is paid for and
  discarded by `parseJsonObject`, which is otherwise invisible; the shape is how
  it will show. The closing line says what happened: `finished` (info) for a
  ready quiz, naming how many slots a retry recovered, and `incomplete` (warning)
  only for one that is not ready. It used to say "incomplete" for any run that had
  rejected a slot, including a finished one — a log saying something the database
  does not.
- **Second real run (4 Oct 2026): 10 questions on a 14-chunk document.** Finished
  `partial`, 9/10, `questions_not_written`, in 36 s. Four calls (3 first-prompt of
  4, 4 and 2 slots, then 1 retry): 5713 in / 3707 out tokens, matching
  `generation_runs` exactly (6→11 returned, 2 rejected, 1 batch empty). No
  truncation (the largest call used 1886 of 4000), no handover. Pages ascend with
  position, positions 1–9, evidence matches exact ×6 / whitespace ×3 / typography
  ×0. **Slot 10 owned exactly one chunk — the document's last page, 98
  characters — and the model returned an explicit `null` for it twice.** That was
  the system working: the loss was counted and nothing was called empty on the
  model's word. The defect was that capacity said 14.
  **UNRELIABLE (6 Oct 2026, pending the flashcard investigation): "an explicit `null`"
  was an inference. `resolveQuestions` records anything in `question` that is not an
  object — null, but also a missing key, a string or a number — as `declined`, so this
  slot-10 "decline" (and the two recorded under it) may have been a reply the parser
  could not read, not a refusal. The 98-character stub is still excluded by the
  summary's floor, which stands on its own; it is the attribution to the model that is
  not trusted.**
- **Capacity means questions the document can actually support.** Capacity and
  slicing run over *askable* chunks only: those with more than
  `EMPTY_PAGE_MAX_CHARS` (200) of text, the floor the summary already uses for
  "this page can credibly have nothing on it". It is **one definition**, in
  `_shared/citations.ts`, imported by the summary and the quiz; a test fails if
  either grows its own. The filter lives inside `allocateSlots`, so no caller can
  forget it and capacity can never promise a slot that will not be cut. A stub is
  a fact known without a model call, so it belongs in what the reader is told
  before they spend, not in a `partial` afterwards.
  **A model declining a slot on a legitimate chunk is still a real shortfall and
  still reports `partial`**: a test runs the stub fix and a declined legitimate
  slot together and asserts the quiz is partial with `questions_not_written`. The
  fix removes the case where the shortfall was knowable; it does not hide the
  case where it was not. The floor is one real data point (98 chars declined
  twice — **that data point is UNRELIABLE, see the second-run note above**) and a rule
  borrowed from the summary; it is not tuned.
- **The answer must be findable in the cited chunk — a rule, not a note.** The
  first 10-question run produced a "hard" question: "if the light theme instead
  had 120 screens, how many in total?", answer 240, under a page chip reading
  "page 11". 240 is on no page. **That is the product's central promise breaking**:
  every line shows the page it came from so it can be checked, and a citation that
  vouches for a number the page does not contain is worse than none, because it is
  confidently wrong and looks right. The cause was the level wording — "hard asks
  the reader to apply or tell apart ideas in a new case" — which the model read as
  an invitation to invent one.
  - **Difficulty now means harder to FIND or to ASSEMBLE, never whether the answer
    is there.** easy: stated plainly in one sentence. medium: stated, but inside a
    longer passage or to be told apart from similar things the text also says.
    hard: spread across two or more things the chunk says, every part of the result
    still written in the chunk. The prompt says outright that the answer, and every
    number or name in it, is written in the cited chunk, and forbids hypotheticals,
    "suppose / imagine / what if", changed premises and arithmetic on numbers the
    text does not give. (`PROMPT_VERSION` is now `quiz-slotted-2026-10-04`.)
  - **A prompt is a request, and this project does not trust requests where it can
    check.** So two mechanical checks stand behind it, both rejecting the slot
    (reasons `hypothetical`, `numbers_not_in_text`): a stem with an unmistakable
    hypothetical phrasing (suppose, imagine, hypothetically, what if, "if … instead";
    high precision on purpose); and every number in the stem and the correct answer
    of a multiple choice question, and in the stem of a *true* statement, must be
    given by the cited chunk (digits, thousands separators, decimals, and small
    numbers written as words all compare). A *false* statement may alter a number:
    that is what makes it false. Wrong options may carry any number.
  - **What this does and does not catch.** It catches the failure that was seen. It
    does *not* prove a question is supported by its chunk: a derived answer with no
    number in it, or a wrong name, passes both checks. That remains the model's
    claim, and the prompt and the reader's own look at the cited page are what stand
    behind it. A rejection costs a slot like any other, so a false rejection makes a
    quiz partial; on the nine real questions the new rules touch only the bad one.
  - **Applied questions are a separate feature, not a difficulty level.** If we ever
    want "what would happen if…", they need a presentation that does not claim a
    page vouches for the answer.
- **A failed check retries once, told why, and then rejects.** Any rejected slot
  — the model's `null`, or one of our checks (`evidence_*`, `hypothetical`,
  `numbers_not_in_text`, malformed structure) — is left unfilled and asked again
  once in the retry sweep; only a second failure loses it. Rejecting on the first
  attempt would burn a slot for what may be a slip the model would fix if told.
  What changed is that **the retry is now told the reason, per slot**: the retry
  prompt carries a line for each slot being retried ("Slot 7: the number 240 is
  not written in the chunk you cited…"), built from the last rejection of *that*
  slot, so a grouped retry gives each slot its own. The first attempt is never told
  about a failure that has not happened.
- **Every rejection logs its reason, who rejected it, which prompt, and the
  offending value** — `slot 7 produced no question — numbers_not_in_text [check,
  first prompt]: numbers [240] not in the chunk; it gives 3 number(s)`. `[model]`
  is the model giving up (`declined` — **UNRELIABLE as a statement about intent, 6 Oct 2026: it means only that `question` was not an object; see "Never infer intent from the absence of structure"**); `[check]` is one of *our* checks refusing a
  question the model wrote. **That distinction is the diagnosis**: a quiz that
  comes out partial because a legitimate chunk was declined is a real shortfall,
  and one that comes out partial because our numbers check ate legitimate
  questions is a false rejection, and the status alone cannot say which. The
  closing `incomplete` line lists every lost slot with its last reason and
  attribution and totals "N to our checks, M model declines". A slot the model
  never mentioned says so too, instead of vanishing from the log.
  *What a "value" is:* a count, a length, a type, an opaque id, a numeric token, or
  the label of the phrasing that matched. **Never the question's words, the
  evidence or any document text** (tests plant words and fail if they reach a
  log); the one thing that is the document's own is the numeric tokens, which are
  logged because diagnosing a false rejection on a document full of dates,
  percentages and currency needs to see which number was refused.
- **OPEN, and not to be skipped: watch the rejection rate across the next few
  runs before trusting the answer-in-text check.** One document and nine questions
  showed it touching only the bad one, which cannot tell a check that catches real
  problems from one that catches anything with a digit in it. Read, per run: the
  `lost:` line, `generation_runs.items_rejected / items_returned` (retries count
  again), and the `rejections {…}` totals by reason — and look specifically for
  `numbers_not_in_text` on a question that was legitimate (a date, a percentage, a
  price written differently in the question than in the text). The prompt version
  is `quiz-slotted-2026-10-04` on every run, so rates compare.
- **Third real run (5 Oct 2026): the 10-question run after the capacity and
  answer-in-text changes, raw figures.** Same 14-chunk document, `replace: true`.
  Capacity read 13. Finished `ready`, 10/10, 66.4 s, `error_code` null. Four
  calls — first prompt, slots 1–4: 7 chunks, 22.0 s, 2497 in / 2371 out; first
  prompt, slots 5–8: 4 chunks, 10.3 s, 1668 in / 1087 out; first prompt, slots
  9–10: 2 chunks, 6.3 s, 1486 in / 565 out; **retry prompt, slots 1 and 8**:
  3 chunks, 26.8 s, 1891 in / 2783 out. Totals 7542 in / 6806 out, equal to
  `generation_runs`. 12 answers returned, 2 rejected, 4 batches, 0 empty.
  Evidence matches exact ×10. **Every call returned `thinking×1 (0 chars)` plus
  `text×1`**: a reasoning block is present in every response and its contents are
  omitted, so its size cannot be read. **The two rejections, both `[check]`, both
  first prompt, both recovered by the one grouped retry:** slot 1
  `numbers_not_in_text` `[2026]` (the chunk gives 5 numbers; 2026 is not one of
  them); slot 8 `evidence_length` 20 chars (needs 25–300). Sam checked rows 2, 5
  and 9 against the document: all three answers written on the cited pages. Whether
  the slot-1 catch was a true or false rejection could not be told, because the
  rejected question was not kept — which is why rejections are now stored (below).
  No rates are derived from one run.
- **Rejected questions are stored (5 Oct 2026, Sam's ruling).** "Watch the rejection
  rate" is a number with no way to audit it unless the rejected question survives:
  the first time a check eats a legitimate question there would be a count and
  nothing to look at. `quiz_rejections` keeps, per rejection, the stem, the answer
  the model called correct, the sentences it quoted, the chunk it cited **with its
  text and page**, the reason, `rejected_by` (`model` | `check`), `attempt`
  (`first` | `retry`), the detail and the offending values, against the generation
  run. A model's `declined` has no question, so those columns are null. A citation
  to a chunk outside the slot is not stored as a chunk to show. **It is the
  reader's text, so it follows the locked cascade**: it is deleted with the source
  (`source_id … on delete cascade`) and with its run row; `generation_runs` itself
  survives a source delete, so the counts outlive the text — the intended split.
  **There is no age-based pruning**: "for the life of the run row" means exactly
  that, and a time bound would need a job nobody has asked for. Owner may read; the
  Edge Function writes with the service role; no insert/update/delete policy exists.
  Failing to record it is logged and never fails the run. **Logs still carry no
  question text** — the database may hold what a log may not.
  **Rejections do not outlive the run they belong to (Sam's ruling, 5 Oct 2026).**
  `quiz_rejections.quiz_run_id` references `quizzes(run_id) on delete cascade`, so
  replacing a quiz (which prunes the old `quizzes` row) takes its rejections with
  it — proved in PGlite: the old run's rejections go, the new run's stay, the
  `generation_runs` row is untouched. **Consequence, stated plainly: a run that
  FAILS deletes its own `quizzes` row (unless it is the live quiz), so a failed
  run's rejections are deleted with it** — the failure case, where an audit would
  matter most, keeps only the counts and the logs. A first attempt's rejections
  are therefore only readable while that quiz exists. If that proves too
  costly, the fix is a ruling to keep a failed run's rejections, not a quiet
  change. (`quiz_run_id`, not `run_id`, because a resume shares the quiz across
  attempts: `run_id` is the attempt, `quiz_run_id` is the quiz.)
- **Evidence is a list of one to three sentences (5 Oct 2026, Sam's ruling).** A
  `hard` answer is assembled from several statements. Backed by ONE quoted sentence
  it shows the reader part of the support and implies it is all of it — a smaller
  version of the lie this whole scheme exists to prevent. Each sentence is copied
  verbatim from the cited chunk and checked the way one used to be (25–300 chars,
  matched exact → whitespace → typography; **any** sentence failing rejects the
  question and the detail says which, `evidence[2] …`); more than three or none is
  `evidence_count`; exact duplicates collapse; a bare string is accepted as a list
  of one. Forcing hard answers to one sentence would just collapse hard back into
  easy. `quiz_questions.evidence` is `jsonb` `[{text, match}]` and `evidence_match`
  is gone (the step is per sentence); existing rows were converted, byte for byte,
  with their match step — proved in PGlite against rows that already existed. The
  UI shows **all** of them.
- **Evidence is stored exactly as matched; whitespace is collapsed at display
  time.** The stored string is what proves the match (a PDF's line breaks and all),
  so it is never normalised on the way in — only the outer whitespace is trimmed.
  `lib/evidence.ts#displayEvidence` collapses runs of whitespace for display and
  nothing else; a test fails if the generator ever does.
- **Thinking — investigated, nothing changed (5 Oct 2026).** From the API docs for
  the model the code uses (`claude-sonnet-5`; `GENERATION_MODEL` can override it and
  the response's `model` is not logged yet): (1) thinking is **on by default** —
  omitting the `thinking` parameter runs adaptive, which is what the quiz and the
  summary do; (2) it can be turned off with `thinking: {type: "disabled"}` (accepted
  on Sonnet 5; on Sonnet 5.5 that is a 400 and `{type: "between_tools"}` is the
  off-switch), and its depth is limited with `output_config: {effort: "low" |
  "medium" | "high" | "xhigh" | "max"}` (default `high`; inside `output_config`,
  not top level); `budget_tokens` and sampling parameters are removed and return a
  400; (3) thinking is billed as output tokens under every display setting; (4) the
  0-char block is the default `display: "omitted"` — thinking happens and is billed,
  the text is simply withheld; `thinking: {type: "adaptive", display: "summarized"}`
  returns a readable summary, and the raw chain of thought is never exposed. **The
  default was NOT changed**, in either direction: a cheaper quiz that rejects more
  is not cheaper. See the approved experiment below.
- **Rows 1 and 7 of the third run are verified by a human (5 Oct 2026).** Both were
  composite answers: a TRUE answer assembled from more than one clause, with one
  quoted sentence beside it that carried only part of the support. Sam re-checked
  the document: **every clause of both answers is written on its cited page.
  Nothing was fabricated.** Both were a presentation problem — the stored evidence
  showed part of the support — and the evidence list (1–3 sentences) is the fix.
  **No word-level or content-word check is built, by ruling**: a mechanical check
  that second-guessed a supported answer would be the false-rejection failure the
  rejection rate is being watched for. Rows 2, 5 and 9 were checked earlier and
  were also supported; so every answer a person has opened so far was written in
  the document.
- **The thinking experiment was approved and then stopped, see below (5 Oct 2026).** Arm A is
  the default (no `thinking` field sent); **arm B is `thinking: {type: "disabled"}`**
  (Sam: a null result there ends the question, and `effort: "low"` only means
  something if disabled means something first). One document, one count, one
  prompt version (`quiz-slotted-2026-10-05`), one run per arm, `replace: true`.
  Compare: rejections by reason from `quiz_rejections`, slots lost after the retry,
  evidence match steps and sentence counts per question, input and output tokens,
  duration. **A cheaper quiz that rejects more is not cheaper.** **The default is
  unchanged.** Plumbing, all experiment-only: the request field `thinking:
  "disabled"` is honoured only while the function secret
  `QUIZ_THINKING_EXPERIMENT` is `1` and is refused (400 `experiment_disabled`),
  never silently ignored; the product never sends it; it rides on the job so a
  handover stays on one arm. **`generation_runs.thinking_mode` (`default` |
  `disabled`) is written on every run**, summaries included by default, so any run
  is comparable without guessing. Not proven: that Sonnet 5 accepts `disabled` on
  this account's API version — the first arm-B call will say.
- **First confirmed false rejection of a quiz question (fourth real run, 5 Oct
  2026, slot 8): the evidence length floor ate real support.** Quiz 5c3a594c…,
  `partial` 9/10, 12 returned / 3 rejected / 4 batches, 7536 in / 6802 out,
  64960 ms, `thinking_mode` `default`. The slot's first attempt quoted four
  sentences (`evidence_count`, 4 against a limit of 3) and was told why. The retry
  quoted these three, **each a whole, verbatim line of the cited chunk (page 11)**:
  `113 screens, each theme` (23 characters), `2 themes, one token set` (23) and
  `226 screens in total` (20). It was rejected `evidence_length`
  (`evidence[1] 23 chars, needs 25-300`) and the slot was lost. The stem asked how
  many screens exist across both themes and the answer was 226: the three lines are
  exactly that support. Slot 10's first attempt was rejected the same way for
  `Build the core` (14 characters, a heading line of its chunk); the retry saved
  it. **Cause:** the 25-character floor was written for ONE quoted sentence, to
  stop a short quote like "the" matching anywhere and proving nothing. With a list
  the model quotes one line per fact, and a slide-style document has short lines.
  This entry is why the floor has an exception for a quote that is a whole line of
  the chunk (**Sam's ruling, 5 Oct 2026; built the same day**). The total-length
  alternative was refused: it lets a fragment ride along beside a long sentence,
  which is the vacuous match the floor exists to stop. The mid-line floor stays 25
  and the 4-sentence limit stays.
- **The whole-line exception (`isWholeLine`, `EVIDENCE_MIN_WHOLE_LINE = 8`).** A
  quote under 25 characters is accepted only if it equals ONE line of the cited
  chunk exactly (after the same typography folding; no case folding, no fuzzy
  match) and is at least 8 characters. A substring of a line, or two lines, is
  not a whole line and the 25 floor still applies; the 300 ceiling is unchanged.
  **Its safety rests on a line being a unit of meaning, which is true of a slide
  deck and not of a prose PDF, where a line is where the text layer happened to
  wrap.** Measured before building (counts and lengths only, no text; 11 sources,
  the three real slot lines and the known wrap example excepted): a line is
  admitted newly only at 8–24 characters, and a wrap that continues in lower case
  on the next line was rare in every source — `wrap_8_24_next_lower` was 0–5 per
  source across 46–933 lines (e.g. 3 of 536, 5 of 394, 2 of 155), and the median
  length of an unpunctuated mid-paragraph line was 24–101, so true wraps are mostly
  long and already pass the existing floor. **What the measurement could not do:**
  `wrap_8_24` (28 of 155 on the quiz probe source, 389 of 933 on the first) counts
  every unpunctuated short line followed by text, which is mostly headings,
  labels, list items and slide lines — it overstates wraps, so only the
  lower-case-continuation column is evidence about them; and the six-chunk prose
  source was not identified in the result. **Residual risk, accepted:** a short
  wrapped fragment that starts and ends on a line edge can be accepted as support.
  It is still verbatim in the chunk; what is not proved is that it supports the
  question, which no evidence check proves. **The tightening was built, not
  banked (Sam's ruling, 5 Oct 2026):** a whole-line quote is refused when the NEXT
  line in the chunk starts in lower case (`/^\s*\p{Ll}/u`). It is a known hole with
  a free fix and the evidence already in hand, and it touches only the risky
  lines; a blank, capital or digit next line, or no next line, is not a
  continuation. **Evidence breadth, stated so no later session reads it as
  narrower or wider than it is:** the conclusion rests on all eleven sources in
  Sam's database taken together; the one prose source it was meant to rest on (the
  six-chunk document) was not identified in the result. The lower-case-continuation
  counts are low everywhere, so it does not change the answer. The retry is told
  about the exception (`reasonSentence`). Tests are built from the real slot-8 and
  slot-10 lines (all four asserted still accepted by the tightened rule) and each
  rule was proved red by mutation (no exception, substring matching, floor
  removed, check removed, minimum of 1, and the lower-case-continuation guard).
- **Fifth real run (5 Oct 2026): the first with the whole-line rule and its
  guard live, raw figures.** Quiz 67a8974d…, same 14-chunk document, `replace:
  true`, `thinking_mode` `default`. Finished `ready`, 10/10, 53820 ms, `error_code`
  null. 11 returned / 1 rejected / 4 batches, 7362 in / 5479 out. **The whole-line
  rule fired live:** slot 8 was accepted with `2 themes, one token set` and `226
  screens in total` (both `exact`) — the slot that was lost in the previous run.
  **The one rejection:** slot 4, first attempt, `[check]` `evidence_length`
  (`evidence[1] 10 chars`), quoting `Flashcards` and a long sentence; recovered by
  the retry. No rates are derived from one run.
- **The whole-line test cannot see a line that follows a sentence end, because the
  chunker welds it away (found 5 Oct 2026, from slot 4 above).** The quote
  `Flashcards` is a heading line of the page, but in the stored chunk it reads
  `…instead of assuring you it\ndid. Flashcards\nKeeps returning…`: `chunkPages`
  splits on `SENTENCE_BREAK` (`/(?<=[.!?])\s+/`) and rejoins sentences with a single
  space, so **a newline after `.`, `!` or `?` is lost inside a chunk**, and the line
  that follows a finished sentence starts mid-line. `isWholeLine` works on chunk
  text, so a short heading or label directly after a sentence end is not
  recognisable as a line and keeps the 25 floor. Here the extra quote was a label
  beside the real support, and the retry fixed it for one small call, so **nothing
  was changed (one data point; recovered; the rule's safe direction is to
  refuse)**. Options if it repeats, each a ruling: treat a position after
  sentence-ending punctuation as a line start for the tail of a line (a broadening
  of the exception beyond what was measured); or keep newlines when the chunker
  rejoins (changes every chunk, so the summary's prompts and citations too — not a
  small change). Watch for short `evidence_length` rejections of headings.
- **The chunker decision and its watch signal (Sam's ruling, 5 Oct 2026): leave
  it, watch it.** Verified behaviour — the summary's prompts and citations on real
  documents — is not touched for one case that cost a small retry and no slot.
  Option 1 (a sentence end counts as a line start) widens the exception past what
  was measured, which is how the first floor got it wrong. **The signal, so a
  future session can act on it:** an `evidence_length` rejection whose quote is
  under 25 characters AND looks like a heading or label (a short line that follows
  a line ending in `.`, `!` or `?` on the page, so the chunk has welded it to the
  sentence before it). **Two or three of those across DIFFERENT documents** make the
  chunker fix (keep newlines when sentences are rejoined) worth its blast radius;
  one is not. **The signal is wider than headings:** a short COMPLETE SENTENCE
  (`No code yet.`, 12 characters) is refused for the same reason, because the chunk
  has welded it into a longer line. So far, all on ONE document (the 14-chunk
  deck): `Flashcards` (run 5, slot 4), and `No code yet.` (runs 6 and 7, slot 1,
  page 1). Different documents are still zero. **A narrower option than either
  earlier one, unbuilt and unruled:** accept a short quote that is a whole SENTENCE
  of the chunk (bounded by a sentence end or the chunk edge at both sides, ending
  in terminal punctuation) — a sentence is a unit of meaning in a way a wrapped
  line is not, so the wrap hazard does not apply; it would not admit a bare heading
  like `Flashcards`.
- **The rejection ledger lives HERE, because the rows do not (Sam's ruling, 5 Oct
  2026).** A replace deletes the previous run's `quiz_rejections` (correct for the
  reader), so the history the rejection watch needs disappears every time a quiz is
  rerun. **After every run, append its rejection summary below — run, document,
  reason, count, who rejected, which attempt.** Counts only, no question text. Never
  derive a rate from fewer than several runs on more than one document.

  | quiz run | document | outcome | rejections (reason × count, by, attempt) |
  |---|---|---|---|
  | first (5 slots) | 6-chunk | ready 5/5 | evidence_not_found ×1, check, first |
  | second (10) | 14-chunk | partial 9/10 | declined ×2, model, first + retry (slot 10, a 98-char stub chunk) — **UNRELIABLE: "declined" here means "`question` was not an object", not a refusal** |
  | third `ae63c134` (10) | 14-chunk | ready 10/10 | numbers_not_in_text ×1, check, first; evidence_length ×1, check, first |
  | fourth `5c3a594c` (10) | 14-chunk | partial 9/10 | evidence_count ×1, check, first; evidence_length ×2, check, first + retry (slot 8 lost) |
  | fifth `67a8974d` (10) | 14-chunk | ready 10/10 | evidence_length ×1, check, first (slot 4, a heading label) |
  | sixth `e9e49ff9` (10), thinking arm A | 14-chunk | ready 10/10 | evidence_length ×1, check, first (slot 1, `evidence[3]` 12 chars) |
  | seventh `fea01a92` (10), thinking arm B (`disabled`) | 14-chunk | partial 9/10 | evidence_length ×2, check, first + retry (slot 1, 12 chars each time; slot lost) |
  | eighth `8fa447a3` (10), first with both short-quote ways live | 14-chunk | ready 10/10 | evidence_not_found ×1, check, first (slot 1, a 63-char quote not in the cited chunk) |

  Runs one and two predate stored rejections, so those rows are from the logs and
  the run counts. **Every stored rejection so far is a `check`, and all but one of
  the check rejections is an `evidence_*` rule rather than the answer-in-text
  check; the only model declines were the stub chunk that capacity no longer
  offers** (**UNRELIABLE, as marked in the table: those "declines" may be shape
  problems; the statement that every `check` row is a real check stands**). That is a description of five runs on two documents, not a rate.
- **Thinking experiment, arm A recorded (5 Oct 2026), raw figures.** Quiz run
  `e9e49ff9…`, 14-chunk document, 10 mixed/mixed, `thinking_mode` `default`, prompt
  `quiz-slotted-2026-10-05`, deployed code identical to run five. `ready` 10/10,
  63292 ms, 11 returned / 1 rejected / 4 batches, **7676 in / 6571 out**. One
  rejection (slot 1, first attempt, `check`, `evidence_length`, `evidence[3]` 12
  chars), recovered by the retry. Evidence per question: sentence counts 2, 1, 1, 2,
  2, 1, 1, 1, 3, 1 in slot order (q1 2, q2 1, q3 2, q4 2, q5 1, q6 1, q7 1, q8 3,
  q9 1, q10 1); match steps exact ×15, whitespace ×2, typography ×0; pages 1, 3, 6,
  7, 8, 9, 10, 11, 12, 13. Arm B is `thinking: "disabled"`, same call, run after
  this capture because a replace deletes these rows.
- **Thinking experiment, arm B recorded (5 Oct 2026), raw figures — NOT a
  conclusion.** Quiz run `fea01a92…`, same document, same call, same prompt version
  and deployed code, `thinking: "disabled"`, `thinking_mode` `disabled`. `partial`
  9/10 (`questions_not_written`), 24972 ms, 11 returned / 2 rejected / 4 batches,
  **7676 in / 2317 out**. Rejections: slot 1, `check`, `evidence_length`, first
  attempt (`evidence[3]` 12 chars) and retry (`evidence[2]` 12 chars), both on page
  1; slot 1 was lost. Evidence per question: 1 sentence ×6, 2 ×2, 3 ×1 across nine
  questions; match steps exact ×11, whitespace ×2.

  Side by side, raw: **input tokens identical (7676), output 6571 (A) against 2317
  (B), duration 63292 ms against 24972 ms, ready 10/10 against partial 9/10,
  rejections 1 against 2.** Arm A also lost slot 1's first attempt to a 12-character
  quote on page 1 and recovered it on the retry; arm B met the same page-1 rule
  twice. **That is one pair of runs and it does not decide anything**, and three
  things confound it: (1) **kind and level are seeded from the quiz run's id, so
  the two quizzes have different slot assignments and the questions are not the
  same questions** (q2 is multiple choice/medium in A and true/false/hard in B);
  (2) both arms' rejections are the same page-1 short-quote rule, which looks like
  the document and not like thinking; (3) n = 1 per arm, and the earlier runs on
  the default setting already varied from 1 to 3 rejections. The three hard
  questions in A all carried two evidence sentences; B's carried 1, 2 and 1 — an
  observation about nine questions, not a finding. **The default is unchanged.**

  **The experiment is STOPPED (Sam's ruling, 5 Oct 2026).** What it delivered, and
  all it could: **4254 more output tokens were billed on an identical prompt (same
  7676 input) with thinking on than off — reasoning that is paid for and never
  seen**, and `callClaude` is shared, so the summary carries the same invisible
  share. That is a recorded fact. Nothing else is concluded.
  - **B's partial is recorded as it was:** 9 of 10, slot 1 lost to the same
    `evidence_length` rule (12-character quote, page 1) that arm A recovered from on
    its retry. **It is attributed to the document's page 1, not to thinking, and
    that attribution is now VERIFIED (5 Oct 2026, from `quiz_rejections`):** the 12
    characters are `No code yet.`, a complete sentence of the cited chunk (page 1),
    which both arms' slot 1 tried to quote. In the stored chunk the three one-line
    statements of that page read `Design finished: 226 screens across light and
    dark. Two people have tested the prototype. No code yet.` on ONE line — the
    chunker's newline loss again — so it is neither a whole line nor 25 characters.
    Arm A's retry dropped it and recovered; arm B's retry kept it and lost the slot
    (first attempt 3 sentences, retry 2, both with `No code yet.`). It was never
    thinking.
  - **More runs would not settle it, because the design cannot.** Kind and level are
    seeded from the run id, so A and B generated different question sets that also
    differ in one setting; with rejections already varying 1 to 3 run to run on the
    default alone, the quality signal is buried under the confound. More runs of
    this design is more noise.
  - **PRECONDITION, not a to-do: if cost ever makes thinking worth deciding, hold
    the seed constant FIRST** — the same seed for both arms (so the same kind and
    level assignment and the same slots), then two or three runs per arm means
    something. Without that, do not rerun it.
  - **State left behind:** the request field and `generation_runs.thinking_mode`
    stay in the code and schema. The field is refused (400 `experiment_disabled`)
    unless the function secret `QUIZ_THINKING_EXPERIMENT` is `1`, and Sam is
    removing that secret in the dashboard, so the default path is the only live one.
- **The sentence-bounded exception (Sam's ruling, 5 Oct 2026; built the same
  day). One exception to the evidence floor, two ways to qualify, one predicate
  (`isStandalone`, one 8-character minimum).** Measured as a cost in arm B: `No
  code yet.` (12 characters, verbatim, the exact support) cost slot 1 outright.
  **Neither way contains the other, which is why there are two and why one did not
  replace the other:**

  | way | what it admits | what only it catches | the example |
  |---|---|---|---|
  | whole line (`isWholeLine`) | a quote equal to ONE line of the chunk, 8–24 chars, unless the next line begins in lower case | a line with no terminal punctuation: headings, labels, slide facts | `226 screens in total` — a line, not a sentence |
  | whole sentence (`isWholeSentence`) | a quote equal to ONE sentence, 8–24 chars, starting at the chunk start or after a sentence end, ending in terminal punctuation, followed by whitespace or the chunk end | a short sentence the chunker has welded into a longer line | `No code yet.` — a sentence, not a line |

  A line is typographic and a sentence is semantic, so the line way needs the
  lower-case-continuation guard and the sentence way does not. **Do not merge them
  into one looser rule**: a rule loose enough to take both cases takes the wrapped
  fragments the guard exists to refuse, which is how the first floor got it wrong.
  **The sentence way refuses** (each tested and proved red): a quote that is only
  part of a sentence; one the text carries on from at the end (including a full stop
  inside a number, `Costs 3.` out of `Costs 3.5 dollars.`); one with no terminal
  punctuation (so a bare `Flashcards` is still not admitted); one not starting with
  a capital or digit; **one with a line break inside it** (a heading welded to a
  sentence); **one that begins right after an abbreviation or an initial** (`Dr.`,
  `J.`, `Fig.`, `No.`… a list, not "any short word", because `He did it.` really
  ends a sentence); and one the following text continues in lower case. Case is
  never folded; typography is.

  **Measured before building** (counts only, 11 sources, 105 short sentences it
  would admit): after an abbreviation-like token 7 of them (2 or fewer in any
  source), which is why the guard is a list and not a rule; and with a line break
  inside the piece 37, **15 of 16 in a single document** (a heading welded to a
  short sentence), which is why that case is refused outright. Both conditions are
  pure tightenings and cost none of the real cases (`No code yet.`, the slot-8
  lines, `Build the core`). The query's abbreviation test was broader than the
  list that shipped, so 7 is an upper bound on what the list touches. **Not
  measured:** how often a real sentence is refused by the abbreviation list, or
  that a sentence boundary found by punctuation is always a real one. **The chunker
  fix is still gated on a second DOCUMENT** (see the watch signal above); this does
  not need it, because it changes no chunk. Tests are built from the real page-1
  chunk and each rule, including the end-boundary one, was proved red by mutation
  (eleven mutations).
- **Eighth real run (5 Oct 2026): the first with the whole-sentence rule deployed,
  raw figures.** Quiz `8fa447a3…`, same 14-chunk document, `replace: true`,
  `thinking_mode` `default`. `ready` 10/10, 66205 ms, 11 returned / 1 rejected / 4
  batches, 7666 in / 6707 out. **Short quotes accepted (under 25 characters), all
  `exact`:** q8 `113 screens, each theme` (23), `2 themes, one token set` (23) and
  `226 screens in total` (20) — the slot-8 lines that were lost to the floor in
  the fourth run — and q10 `Learn what I can’t see` (22, a heading line). **All
  four are the whole-LINE way. The whole-SENTENCE way was NOT exercised live this
  run**: slot 1 quoted `Design finished… No code yet.` as ONE 111-character
  contiguous quote, so `No code yet.` was never offered on its own; it is proved by
  its tests only until a run offers a short sentence by itself. **The one
  rejection** was slot 1, first attempt, `check`, `evidence_not_found`:
  `evidence[2]` (63 characters) was not in the cited chunk after exact, whitespace
  and typography matching (it quotes a sentence about "page counts" — which is
  either from another page or not from the document; not established which), and
  the retry recovered the slot. That is the check doing the job it exists for: a
  quote the cited page does not contain. No rates are derived from one run.
- **The model sometimes quotes a sentence the cited chunk does not contain, and
  the evidence check is what stands between that and the reader (observed once, 5
  Oct 2026, Sam's note).** Slot 1's first attempt in the eighth run quoted 63
  characters that were not in the cited chunk. Without the check that question
  would have shipped with a supporting quote the page does not contain and a page
  chip vouching for it — the failure the whole citation scheme exists to prevent,
  and the one rows 1 and 7 of the third run were wrongly suspected of (they were
  verified, and were fine). Here it actually happened: caught, retried, recovered,
  no slot lost, nothing wrong reaching the screen. **Whether the quote was invented
  or taken from another page is unknown and changes nothing** — both are caught the
  same way, by the same check. Do not weaken or tune `evidence_not_found` without
  reading this entry.
- **The whole-sentence rule is tests-only until a document offers one (Sam, 5 Oct
  2026): reported as such, and no run is to be engineered to make it fire.** It
  will be exercised when a real document gives the model a short sentence to quote
  by itself.
- **Block-type logging, because output tokens may not be what is read.** Every call
  logs the kinds and sizes of the content blocks the API returned (`text×1 (2432
  chars), thinking×1 (…)`) — counts and types only, never content.
  `callClaude` joins only the text blocks, so anything else the model wrote is
  billed as output and counted against the 4000 ceiling without ever being seen.
  **Why it was added:** in all four calls of the second run the reply text is far
  shorter than its own output-token count would allow — 1.29, 1.55, 1.52 and 0.70
  characters per output token, against roughly 3–4 for ordinary JSON. That is each
  call compared with *itself*, so it is not the cross-prompt confound that was
  withdrawn earlier. **It is a suspicion, not a finding:** hidden reasoning tokens
  would explain it, and so might something else. The block log decides. If it is
  true, the real ceiling and the real cost of every run are higher than the visible
  reply suggests, and the 4-slot cap is more justified, not less. Decide nothing
  about tuning until it has been read.
- **The phase value `writing` is a database value, not UI text.** The words a
  reader sees are chosen in `lib/phase-copy.ts` only, which returns null for a
  quiz until the frame is transcribed. `phase_pages` holds question numbers for a
  quiz, never pages, and must not reach `coveringLabel`. A test fails if the code
  list and the latest check constraint in the migrations disagree.
- **Shared with the summary, and tested as unchanged:** `askWithHalving`,
  `selfInvoke` and `claimActivity` now live in `_shared`. The summary adopted them
  as a pure refactor, proved differentially (the pre-lift code runs beside the new
  code on the same inputs: 7×8×3×3 halving cases, ten claim scenarios comparing
  every statement sent) with six mutations red and no existing test edited.
  **Sam regenerating one summary is still the confirmation**; do not deploy the
  quiz before it.
- **Orchestration is injected and tested** (`quiz-run.ts`, 26 tests, each rule
  broken once): truncation halving and the sticky size, the grouped retry sweep,
  silence asked again alone, an API stop keeping what is written, a refusal
  stopping later groups, handover and its batch size, resume filling only missing
  slots, tokens counted for wasted calls. The edge function is glue around it.
- **Proved against the real schema in PGlite:** the migrations (14 apply), the
  cascade proof, and the finish sequence — compaction without a unique violation,
  a failed replacement leaving the old quiz live, a successful one pruning the old
  quiz with its questions and attempts, and a resume completing a partial run.
- **Not proven:** the grouped quiz prompt against the real model (does it write
  valid evidence? what is the rejection rate?), the PostgREST `.upsert(...).select()`
  return shape, the glue as a whole (no edge runtime here), and real token counts.
  The first real run should be read from `generation_runs` and the function logs
  before anything is built on it.
- **The lock runs both ways** (Sam's ruling, 3 Oct 2026). An attempt is refused
  while a run is going (`quiz_locked`), and a run is refused while an attempt is
  in progress (`quiz_attempt_in_progress`). In progress means `finished_at is
  null`. Both are database triggers, SQLSTATE `55000`, because a page opened
  before the other thing began would otherwise step around a UI lock.
  - *Why attempts are refused during a run:* a resume writes its missing
    questions at in-flight positions and renumbers only at finish, so until then
    they sit last, out of the document's order. Prevented, not coped with.
  - *Why a run is refused during an attempt:* a replacement deletes the attempt
    with its run, so someone three questions in would lose it mid-answer with no
    warning; a resume would renumber the quiz under them. The function answers
    409 `attempt_in_progress` with the attempt's id **before any model call**
    (`decideStart`, after `already_running` and before validation), and the
    database refusal that can still arrive between the check and the claim is
    turned back into the same 409 (`classifyClaimError`), not a 500.
  - *Nothing expires.* An abandoned attempt blocks a new run until it is
    finished or discarded. **The screen that says why must offer both** — the
    owner may delete their own attempts, so discarding is a delete, not a new
    feature. A timeout here would be a fourth copy of the stall window, and
    quietly deleting a half-finished attempt is exactly what this prevents. The
    attempt lock likewise has no window: a run that died stays locked until Try
    again finishes it.
  - *Race, reasoned and not tested:* two checks that each read the other table
    are a write-skew. The attempt trigger takes `FOR SHARE` on the activity row;
    a run start updates that row, which needs it exclusively, so they serialise
    and the second sees the first's committed result (READ COMMITTED). That is
    Postgres's documented behaviour. **PGlite has one connection and cannot prove
    it**; it is asserted by a source test that the lock is taken, not by a
    concurrent run.
  - *Covers a replacement being written too*, and `lib/quiz-lock.ts` carries both
    rules for the UI (`isQuizLocked`, `hasAttemptInProgress`) with tests that fail
    if its status list and the migrations' disagree.
  - Proved in PGlite as migration 16: every status, a finished attempt not
    blocking, discarding unblocking, an attempt abandoned for a year still
    blocking, the heartbeat not re-checked, `pending → processing` not treated as
    a start, the summary unaffected, and the pair end to end. The conditions were
    each broken once (one mutation crashes the proof rather than failing a line,
    which is a catch too — check the exit code, not only the `FAIL` count).

### Quiz UI, piece 1: the setup form (5 Oct 2026)

From "Document - Quiz form - empty" (`380:13884`), as corrected in Figma the same
day. **Built as a component, a server action pair and a style guide block; the
panel does not open it yet.** The entry point (History's "New quiz") stays disabled
until the generating state exists, because a live Generate with no screen to show
the run would be a button that spends credit and leaves the reader looking at
nothing. That is the next piece, not an omission.

- **Copy, final (Sam):** labels `Topics`, `Title`, `How Many Questions?`, `Question
  type`, `Question level`; placeholder "Name this quiz"; subtitle "Questions
  written from this document, each one showing the page it came from."; the title
  stays "Generate Quiz AI" as drawn. **The reasons and notices are Sam's strings**
  (`QUIZ_SETUP_COPY`): "This document supports N questions" (N from the capacity
  call), "This document is too short for a quiz", "Couldn't check how many
  questions this document supports." with a Try again, and "Generating a new quiz
  replaces the one you have, even if the new one comes out shorter. The old one can't be
  brought back." (Changed 5 Oct 2026, below.) **Two strings are
  mine, flagged:** the type options "Multiple choice" and "True/false" (the frame
  draws only "Mixed"). **The error shown under the button if a start fails is the
  caller's**, and the form invents none.
- **The capacity call comes first and Generate waits for it.** Asked on arrival
  and again on every Topics change (a section holds fewer questions than the
  document). It is free: the function answers it without a model call. 5, 10, 15
  and 20 are always offered and the ones above capacity are **disabled** — the
  reason sits once under the field, not on every option — so the 422 is never sent
  from this form. Below 5 every count is disabled and the line is "too short". A
  count that stops being allowed after a topic change falls to the largest that is.
  `no_text` from the function is capacity 0 (too short), not a failure to check.
- **The answer is stored with the question it answered**, so "loading" is derived
  and cannot stick, and a stale effect marks itself dead on cleanup so a slow
  answer for the old topic cannot decide the count for the new one. (The first
  version set state inside the effect; the project's lint rule refused it, and the
  derived shape is better anyway.)
- **Topics defaults to this document** (Sam's ruling, over the frame's "All
  documents"; there are no cross-source quizzes). Other topics are the document's
  own sections from the same index the reader shows (`buildIndex`: the PDF's
  bookmarks, else headings found in the text). A section runs from its page to the
  page before the next top-level entry; nested entries fold into their chapter; an
  entry that shares its start page with the next has no range and is dropped; one
  past the last page is dropped. With no index the only topic is the whole
  document, never a list built from page numbers.
- **The title is empty and never prefilled** (Sam), and Generate is disabled until
  it is typed, not just whitespace. **Medium is preselected**, Mixed is the default
  type, 5 the default count.
- **Divergence from the frame, on purpose:** the frame draws the fields on a white
  ground with a hairline border, which is about 1.2:1 against white — not a visible
  edge. They are on `bg/weak-50` like `Input`, the ratified text field, so the
  title field and the selects match. The new `Select` is a real `<select>` for the
  reasons the page select is (type-ahead, keyboard paging, the native phone wheel,
  and a native option can be `disabled`), with our own chevron. The level radios
  are real radio inputs in the frame's pills (measured 86/108/86/94 x 46 against
  the drawn 87/109/86/95 x 46).
- **The subtitle is `text/sub-600`**, not the frame's soft grey, for contrast
  (the same call as everywhere else in this file). **Generate is the `primary`
  button** (it was the frame's dark `surface` button until 5 Oct 2026; see "The primary
  action is orange" below).
- **The server side:** `getQuizCapacity` and `startQuiz` in `app/(app)/actions.ts`
  call `generate-quiz`; `interpretCapacity` and `interpretStart` (`lib/quiz-setup.ts`,
  tested) turn its answers into codes, so a run already going (409
  `already_running`) is something to attach to and not an error, `would_replace`,
  `attempt_in_progress` and `exceeds_capacity` each have their own code. The
  server-action file cannot export non-functions, hence the logic lives in `lib`.
- **Not built yet, each its own piece or ruling:** the entry point, the generating
  state with its Cancel, **the real abort** (Sam's ruling: mark the run failed,
  delete its `quizzes` row so the old quiz survives, the worker stops at its next
  call — built with the Cancel and not before), and the copy for
  `attempt_in_progress` (the screen must offer continue AND discard).
- **Proved:** `lib/quiz-setup.test.mjs`, 15 tests, thirteen mutations all red; the
  form driven in the browser in both themes (disabled counts, the reason line, the
  replace notice, too-short, the failed state with Try again, typing a title
  enabling Generate, topic switching); `check:overflow` clean at 360 and 390 on
  `/styleguide`. **Not proved:** the form against the real `generate-quiz` (the
  capacity call from a real session), and the frame's panel chrome (header, pills)
  which is the panel's, not this form's.

### Quiz UI, piece 2: generating, Cancel, failed, and the entry points (5 Oct 2026)

From `380:14164` (with the progress count `5898:7756` and Cancel `5898:7757`) and
`5624:7642`. **The entry is live** (Sam's ruling: Cancel is the first control that
stops something costing real money, and a style-guide check of it is worth almost
nothing — the latch passed twelve tests and failed in a browser). History's "New
quiz" and the Quiz pill open the quiz view; the pill opens the setup form when no
quiz exists. **The function must be redeployed before any of this is used**: the
cancel action, `isLive`, and the guarded `finish` are all in it.

- **The real abort** (Sam's ruling; `supabase/functions/_shared/quiz-cancel.ts`,
  `generate-quiz` `action: "cancel"`). Cancel is a server change, not a
  stop-watching button: a Cancel that leaves the run spending is a button that lies
  about what it did. `planCancel` (pure, tested, seven mutations red) decides the
  rows: the activity is flipped FIRST (conditional on the run still going, which is
  also how a cancel that loses a race to a finishing run is told 409), then only
  the run's own `quizzes` row is deleted — the cascade takes its questions and
  rejections. **The reader's older quiz survives, and the activity's status is
  RESTORED from it** (complete → `ready`, fewer → `partial`, with progress), never
  left `failed` over a quiz they can still read. A cancelled resume leaves the live
  quiz alone (it shares the run); a cancelled first quiz is `failed` with
  `error_code` `cancelled` and nothing live. The generation run records
  `cancelled`.
- **How the worker stops.** `QuizStore.isLive()` (this run is still the activity's
  `run_id` and the status is `processing`/`pending`) is asked before every model
  call and again after, and before a handover. A reply that arrives for a
  cancelled run is thrown away unread — **a cancel costs at most the one call
  already in flight**, and that call's tokens are not recorded. `RunCancelled` is
  deliberately not a `GenerationError` (those become a partial quiz).
- **`finish` is a compare-and-set.** A worker that was mid-call when the cancel
  landed would fail on its save (the quiz row is gone) and its failure path would
  overwrite the restored status; worse, a finishing run's prune ("every run that
  is not this one") would delete the old quiz the cancel just restored. So `finish`
  returns at once when the run is no longer live, and its status flip is
  conditional (`status in ('processing','pending')`) with the prune only if the
  flip applied. **Proved in PGlite against the real schema**, including the race
  (the check passes, THEN the cancel lands, THEN the swap tries: it applies to zero
  rows and the old quiz is intact). **Not proved: the edge glue as a whole** — no
  runtime here; `deno check` passes. Press Cancel once with real credit.
- **Screens** (`lib/quiz-view.ts`, `quizScreen`): setup; generating; stalled;
  failed; finished. **A cancelled run is the setup form, never "Quiz didn't
  generate"** — they pressed the button. A finished quiz opens the setup form from
  the entry (to make a replacement, with the warning) and is shown by History.
- **Generating:** the bar is questions written out of questions asked for
  (`progress_done / progress_total`), the line under it is the drawn "N of M
  questions written", the subtitle is the drawn one ("This keeps going if you
  leave the page" is true: the worker continues). Cancel is a quiet text button, 44
  tall. **Stalled** (silent past the server's window, `RUNNING_WINDOW_MS`, the same
  constant) adds Sam's sentence: "This is taking longer than it should. You can
  wait, or cancel and start again." The blob is exported from the frame, light and
  dark (the tile it sits on is part of the drawing, so a white square on a dark
  panel needed the dark frame's own export), static on purpose.
- **Failed:** the frame's title, first sentence and "Try again", verbatim.
  **Its third line — "If it keeps failing, the file may be scanned pages rather
  than text." — is NOT used**: it was written for the summary, and for a quiz it
  cannot be true (a document with no readable text never reaches generation; the
  capacity call says "too short" first), and it would send the reader to fix the
  wrong thing. Try again re-sends the last settings if the panel remembers them,
  and shows the setup form if it does not (after a reload).
- **History lists the quiz.** A finished one is an information row — "Made 4 hours
  ago · 10 questions", "9 of 10 questions" when partial — **flat, with no card**,
  because there is nothing to open until a quiz can be taken. (It was first the
  summary's bordered white card minus the chevron, and Sam tried to click it in the
  first real run: it had no pointer cursor, no hover and no tab stop, and still read
  as a button, because the only difference was a chevron. A grey band was tried and
  rejected: the secondary buttons are weak-50 too. Flat reads as a label.) **No
  "coming soon"**: it
  states what exists and nothing about what does not. A quiz that is being written
  or that failed opens the quiz view, which is where Cancel and Try again live.
  "New quiz" is disabled while a run is going and live again once it stalls, as the
  summary's button is.
- **The mobile sheet holds either activity:** pressing the other pill swaps what it
  holds, its header and aria-labels follow, and the pill is marked while open.
  **No quiz frame exists for mobile**; this reuses the summary sheet's shape and is
  unverified on a handset like all mobile work.
- **Known gaps, none with copy drawn:** a Cancel that fails (network) leaves the
  screen as it was with the button live again and says nothing; `attempt_in_progress`
  from a start (an open attempt) goes to the failure screen, which is untrue for
  that case — unreachable until a quiz can be taken, and the screen that handles it
  ("continue or discard") belongs to that piece.
- **Proved:** `lib/quiz-view.test.mjs` (9), `quiz-cancel.test.mjs` (7, seven
  mutations), the cancellation tests in `quiz-run.test.mjs` (six, five mutations),
  PGlite for the cancel sequence and the race, the three screens and the History
  row on the style guide in both themes, `check:overflow` clean, `deno check`.
  **The abort is now VERIFIED BY A HUMAN AGAINST A REAL SESSION, with real credit on
  the line (Sam, 5 Oct 2026)** — the one thing this section could not prove. The
  replace warning showed with its exact wording; a first attempt ran to completion
  because Cancel was not pressed (not a defect); on the second he pressed Cancel,
  the run stopped, and the panel returned to History with the previous quiz row
  intact — not the failure screen, not the empty form. **The database agrees with the
  screen** (Sam's query, 5 Oct 2026): the activity is `ready` 10/10 with `live_run_id`
  on the surviving quiz; exactly one `quizzes` row exists, `LIVE`, 10 slots with 10
  questions; the cancelled run is recorded `cancelled` (4 returned, 1 batch, 2572 in /
  2076 out, 18228 ms — the batch that finished before the cancel landed, and nothing
  after it); and it left behind 0 questions, 0 quiz rows and 0 rejections. **Still not
  proved against a real session:** the stalled screen, Try again after a failed run,
  and the mobile sheet; none has been seen.

### Quiz UI, piece 3: taking a quiz, and its results (5 Oct 2026)

From `422:3461` (question), `422:4411` (correct), `422:4097` (wrong) and `380:15464`
(results), re-pulled and read against `QUIZ-UI.md`. The History row for a quiz now
**opens it** (it was a flat information row while nothing could be taken); the Quiz pill
takes the quiz that exists and opens the setup form when there is none.

- **The flow.** Choosing an option reveals the answer at once — no Submit, no waiting on
  the network — and **the answer is final**. Next is shut until the question on screen has
  one, and on the last question it finishes the attempt. `lib/quiz-take-state.ts` holds
  these rules as pure functions (14 tests, ten mutations red — the first pass left one
  alive, "choose while saving", which a fixture with every answer already in could never
  catch). The state lives in `QuizPanel`, not the screen, because **an attempt in
  progress has to survive a trip to History and back**: it blocks a replacement at the
  database until it is finished or discarded.
- **The rail** (`QuizRail`): one circle per question, ✓ orange, ✕ orange for a miss, the
  current one outlined, the rest numbered; it scrolls sideways (twenty circles do not fit
  416px) and keeps the current one in view. **The streak badge is the current run, hidden
  below two** (see the ruling above), `bg/fill-primary` rather than the frame's orange,
  for contrast. Each circle carries its state in words for a screen reader.
- **Options carry every state on a border and a mark, never on colour alone and never on
  the frame's tinted fills** (`state/*/lighter` inverts to a saturated block in dark —
  the trap this file has hit twice): chosen-correct solid green + ✓, chosen-wrong solid
  red + ✕, **the right answer after a miss DASHED green + ✓** ("this was the answer", not
  "you picked this"). Ground stays `bg/weak-50`. Radio semantics; once answered the
  options stop reacting.
- **The result card shows the evidence AS QUOTED.** One anatomy for both states: title
  ("Correct Answer" / "Wrong Answer"), the page chip (the same control as the summary's
  citation: it takes the reader to the page), **every evidence sentence as its own
  blockquote — a 3px left rule, curly quotation marks, strong ink, whitespace collapsed at
  display time and the stored text untouched** — and the explanation under it as plain
  body copy with no rule. The reader can tell at a glance which words are the document's
  and which are Grasp's; that distinction is the product. `role="status"` so the result is
  announced.
- **`--state-success-text` is PENDING** (Sam: derive it like the red and mark it). The
  base darkened 40% with `color-mix`, 5.35:1 on `bg/weak-50`; dark uses the base (6.21:1).
  Borders and icons stay on `state/success/base` (2.36:1 on white — fine for a border that
  is not the only carrier, since the title, the icon and the words say the same thing).
  The check glyph is exported from the frame (`public/icons/check.svg`, stroke →
  `currentColor`, nothing else touched).
- **Answers are written in the background, one at a time in order** (the first creates
  the attempt), and **a failed mid-quiz write is silent on purpose** (Sam's ruling):
  finishing re-sends every answer, so the record heals itself and a warning would be
  noise. `recordAnswer` computes correctness from the stored right answer, never from the
  client, and the first answer wins.
- **The finish write is never silent** (Sam's ruling). `finishAttempt` re-sends every
  answer, checks every question has one, reads the stored answers BACK, scores from them,
  and only then marks the attempt finished. If it fails the panel shows "Couldn't save
  your results." with a Try again and **no score** — a score that has not been saved is not
  shown, and the attempt stays open (so it is still blocking the next quiz, which is the
  reason this must not fail quietly).
- **The open-attempt screen** (Sam's words): "You have a quiz in progress" / "You're N
  questions into this quiz. Starting a new one discards it." / "Continue quiz" / "Discard
  and start new". **This screen is the warning**: no second confirm, and Discard deletes
  the reader's own attempt and nothing else. Shown before the setup form when this panel
  knows an attempt is open, and after a 409 `attempt_in_progress` when it did not (another
  tab), with the real number from the server.
- **Proved in PGlite against the real schema** (the statements the actions issue): the
  first answer wins and a second call is ignored; an open attempt blocks a new run
  (`55000`); re-sending every answer fills gaps without changing a stored one; the score is
  read back; a finished attempt stops blocking; an attempt is refused while a run is being
  written; discarding deletes its answers and nothing else.

**The results frame was corrected to match (Sam, 5 Oct 2026; `380:15464`, re-pulled).** It now
draws the screen that was built: the Accuracy tile gone, the legend in counts ("3 correct" /
"2 wrong"), the headline "3 of 5 correct", no durations and no per-question times, Skipped
badges replaced with Wrong, Fill-the-blank replaced with True/false, "Back to main feature"
hidden. **What still differs, on purpose:** the two tiles' labels ("correct", "score") are
`text/sub-600`, where the frame draws them in small orange (orange text on `bg/weak-50` is
about 3:1); the bar
and legend use `state/error` red and `state/success` green, where the frame uses brand orange
and a pale mint for wrong and correct (orange already means "selected" and "current" here);
the date is relative ("2 minutes ago"), as History's is, where the frame draws "Aug 03,
2025"; the "?" disc beside "5 Questions" is not built (the icon set has no such glyph and
icons are never hand-drawn); the frame's Question 3 "Wrong" badge keeps a grey dot left over
from Skipped, where the build shows the ✕ every Wrong badge has; and **"Take it again" and
"New quiz" are in the build and not in the frame** (Sam's rulings). The list below is what
the frame USED to draw and why it was not built:

**(History) The results frame was a draft, and the build deliberately showed less than it drew.**
Where the frame asks for something the product cannot truthfully say, it was not built:

- **"Skipped"** (a bar segment, a legend entry, a status badge): there is no Skip. Next is
  shut until an answer is chosen, so a finished quiz has every question answered.
- **Time** (a total, "30 min 25 s", and "Time 32s" on every question): not recorded. The
  gap between `started_at` and `finished_at` includes every minute a quiz was left open, and
  a time that is wrong is worse than none.
- **"Fill the blanc"**: no such question type. The two kinds are multiple choice and
  true/false.
- **"Accuracy" and the percentage — RULED, then REVERSED BY SAM the same day (5 Oct 2026).**
  First ruling: drop "Accuracy" (test-prep vocabulary that implies a measurement of
  precision, which is not what happened) and drop the percentages too, leaving one headline,
  "6 of 10 correct" (built, `ee7cec8`). **Then Sam took the percentage back — his call,
  overriding that ruling, recorded here so it reads as a reversal and not as drift:** the
  headline is two tiles again, **"3 of 5" over "correct" and "60%" over "score"**, divider
  between, in the orange-bordered box. **"Accuracy" stays gone; the word is "score".** The
  bar's legend stays in counts ("3 correct", "2 wrong"). `correctPercent` is shown in the
  score tile and still sets the bar's width. History's row still says "6 of 10 correct".
  A test fails if any results copy says "accuracy" or if the legend carries a `%`. (This also
  settles the frame's old "19/20 Answered" beside "5 Questions".)
- **"Back to main feature"**: the panel header already has the History button, the locked
  "always a way back"; a second one in words nobody chose is not drawn.
- **"Question N °1"** is a typo that survived into three frames; the build says "Question 1
  of 7". **"Quiz Title"** is the placeholder; the build shows the quiz's own title.
- The headline box is on `bg/weak-50` with an orange border, not the frame's orange tint
  (`orange/50` does not invert). The bar's two widths add to 100 when every question was
  answered, however they round (7 of 8 is 88% and 12%, not 88% and 13%); an empty quiz is
  0 and 0 (a test caught it reading 0 and 100).

**Verified by a human against a real session (Sam, 5 Oct 2026):** he opened the quiz row
and answered all ten; the results screen showed 6 of 10 at 60%, matching what he actually
answered; reveal was instant with no lag; Next was disabled until he chose; and he could
tell the quoted document text from Grasp's explanation at a glance — the left rule and
the quotation marks are doing their job. **The stalled screen is VERIFIED against a real session (Sam, 5 Oct 2026):** with a real run
going and the browser clock shifted six minutes (`Date.now`), the sentence "This is taking
longer than it should. You can wait, or cancel and start again." appeared under a
still-moving count, and Cancel from the stalled state returned his previous quiz. **That
proves the screen and Cancel from it, NOT that a killed worker leaves a stalled row** —
that has never been observed. **Review, retake and the History result line are VERIFIED against a real session (Sam,
5 Oct 2026):** the row's score matched; reopening a taken quiz opened its results instead of
a fresh attempt; a question opened as answered with the evidence and the page chip; Next
returned to the results; "Take it again" started a clean attempt. **Also verified by Sam
(5 Oct 2026):** the page chip
takes the document to the cited page; a mid-quiz reload resumes at the next unanswered
question; and the open-attempt screen shows the right count, with Continue and Discard
both working. The three run-state frames now read "Question 1 of 7".

**Not built, none with a frame:** the congratulation popup `380:15841` (Sam: decoration
on top of a working result), the failure path for a quiz whose questions cannot be read
(a malformed question is dropped and the rail shows the quiz one short), and a handset
check — none of the mobile sheet's quiz states has been seen. **Not proved against a real
session:** nothing in piece 3 is outstanding. (The mobile sheet's quiz states, the stalled screen and the failure screen are separate and still unseen.)

### Quiz UI, piece 4: review, retake, and a failure that does not strand the reader (5 Oct 2026)

**A failed run restores the older quiz** (Sam's ruling). If a replacement fails while the
reader has a readable quiz, the activity used to read `failed` and the UI — which needs
`ready` or `partial` to open a quiz — hid a quiz that was still in the database: the
product punishing the reader for its own error. Now `finish` (failed branch) plans with
`planFailure` (`_shared/quiz-cancel.ts`): the activity is RESTORED from the live quiz
(`restoreFromLive`, the same function Cancel uses: complete is `ready`, fewer is
`partial`, with its counts), carries `error_code` `run_failed` and the reason in
`error_message`, and only the failed run's own `quizzes` row is deleted (a failed resume
shares the live quiz and deletes nothing). The real reason stays on
`generation_runs.error_code`. The flip is conditional on the run still going, as Cancel's
is. With nothing readable behind `live_run_id` it is a plain failure, as before.

- **The screen says so once**, in Sam's words: "That didn't work. Your previous quiz is
  still here." with Try again, as a Notice over the quiz — **never a failure screen over a
  quiz the reader can still use** (`quizScreen` reads `ready` with `run_failed` as
  finished). It is shown when the failure is WITNESSED live and is cleared when the reader
  next opens the panel or acts, so a reader who was elsewhere does not see it; the marker
  on the row is harmless and the next success overwrites it. Try again re-sends the last
  settings if the panel has them, else opens the form.
- **Proved:** `planFailure` / `restoreFromLive` (7 tests, five mutations red) and the whole
  sequence in PGlite against the real schema (restore to `ready` 10/10, live pointer intact,
  marker and reason stored, failed quiz row gone, old quiz whole, a second finish cannot
  overwrite it, a failed resume restores `partial` and deletes nothing). **VERIFIED BY A
  HUMAN against a real session (Sam, 5 Oct 2026), by forcing a real failure:** with the
  secret `GENERATION_MODEL` set to a model that does not exist, a replacement failed
  immediately and cost nothing, and the reader was returned to the previous quiz with "That
  didn't work. Your previous quiz is still here." and Try again — no failure screen. Try
  again then succeeded with real credit, which proves the recovery path and that the bad
  secret was removed. **The dedicated failure screen ("Quiz didn't generate") is STILL
  UNSEEN, and by design a replacement failure never reaches it: it is reachable only on a
  FIRST quiz, with nothing to fall back on.** Seeing it for real needs a first-quiz failure
  (a source with no quiz), not another replacement.
- **A partial replacement SWAPS IN, and the warning now says so (Sam's ruling, 5 Oct
  2026).** A replacement that stops part-way with some questions written finishes `partial`
  and replaces a complete older quiz with a smaller one: 3 of 10 for a 10. Discarding the
  3-question quiz to protect the 10-question one would throw away work the reader paid for,
  and break the pattern the summary set — a partial is a legitimate result, reported honestly
  ("3 of 10 questions" on the History row), not deleted. What was wrong was the warning, which
  promised a replacement without saying it might be smaller. It now reads "Generating a new
  quiz replaces the one you have, even if the new one comes out shorter. The old one can't be
  brought back." — the trade stated at the moment the reader decides. Nothing else changed.

**Reopening a taken quiz shows its results; a question opens as answered** (Sam's
rulings). Opening the quiz resolves, in this order: an attempt still open (the reader's
place; it blocks a replacement, so it wins), else the LATEST FINISHED attempt's results,
else a fresh start (`initialTake`). A question of the results is a button with a chevron
(it opens, and says so) that opens it as answered — the same screen as taking, read-only:
every option in its final state, the result card with the evidence quoted and the page
chip, the rail's circles as buttons to move between questions, no streak badge (that is
about the attempt as it happened). **Next moves on and the last one returns to the
results list.** The results screen has **"Take it again"** (a fresh attempt; nothing of the
finished one is deleted) and **"New quiz"** (the setup form, with the replacement warning;
the frame's "Create Another Quiz" was the one real thing in the congratulation popup, in
the product's own words).

- **The History row shows the result**: "Made 4 hours ago · 10 questions · 6 of 10
  correct", dropped when the quiz has not been taken. It follows an attempt finished in
  this session and is keyed to the quiz it is for, so a replacement does not inherit the
  old one's result.
- **Finished attempts are kept, never pruned** (Sam's ruling). They cost almost nothing,
  they cannot be recovered once deleted, and "you got 6, then 8" is a real feature we may
  want. **Only the latest is shown. Showing attempt history is a deliberate LATER choice,
  not an oversight.**
- **No congratulation popup, at all** (Sam's ruling; `380:15841`). The frame congratulates
  a daily streak across days (the cross-session gamification declined on 3 Oct, needing
  login-day tracking that does not exist), over a results screen, unconditionally, in
  generic cheer ("You are on the right track") that would fire at 3 of 10 and tell someone
  they are ready when they are not. Not even gated on a perfect score: a modal that
  interrupts to announce what the screen behind it already says is noise — "10 of 10
  correct" is the congratulation.
- **Not built, by ruling:** `5644:7297` ("No quizzes yet"): it contradicts itself ("every
  quiz you make is kept here" / "only your most recent one stays") and the ruling that the
  Quiz pill opens the setup form when nothing exists, and an extra screen between the reader
  and the form earns nothing. `5631:8102` is stale in three ways (a streak badge over a rail
  ending in a ✕, "Question N °1", no quoted evidence); review is built on the screens we have.
- **No way back to the list from the middle of a review** except Next to the end and the
  panel's History button: a "back to results" control would need words nobody has chosen.

### Flashcards: rulings, and the schema (5 Oct 2026)

From `PHASE-3.md`, frames `380:17388`–`380:20263` and `5644:7583`, and Sam's rulings.
**Piece 5 is the generator; nothing is deployed and the migration is not applied.**

**Rulings (Sam):**

- **Front is the question, back is the answer.** The frames had it backwards. The
  bar reads "Show answer", then "Show question" (what tapping does, not the
  state). The explanation toggle is "Show explanation" / "Hide explanation".
- **Rating is built and does something today, and there is no scheduler.** Again
  returns the card before the set ends, soonest; Hard returns later in the pass;
  Good does not return this session; Easy does not return and is the strongest
  signal once scheduling exists. The set ends when nothing is left to return, so
  the result counts describe something that happened. **The rating is stored per
  card on purpose: cross-session scheduling is a deliberate later feature, not an
  oversight, and the data is being collected for it.**
- **Dropped:** "Key concept" (no source; it read like an index entry we would have
  to invent) and "Generate a card about.." (the Topics select scopes the set).
  **Added:** a Title field, as the quiz has, because a set with no name is
  unfindable in History.
- **Counts are 5/10/15/20, the same capacity rule and the same askable-chunk
  filter as the quiz.** The frame's "4 Cards" predates the capacity work.
- **The pill opens the form when no set exists.** The "Get Started" empty step and
  `5644:7583` are not built, exactly as with the quiz.
- **Mobile reuses the quiz sheet pattern, unverified like the rest of mobile.**
  No mobile flashcard layout was invented.
- **"New Flashcard" on the result screen is "New set"**: it makes a set, not a
  card. The repeated "Administrator Dashboard" question down the result rows is
  frame debris from another document, not copy.
- **Piece 7 build rules the frame cannot carry** (the run frame `380:18144` is
  corrected: heading "Card 1 of 7", the face shows the question, four rating
  buttons in the strong secondary, not primary): the rating buttons appear only
  once the answer has been shown (rating a card whose answer you have not seen is
  meaningless), and "Show explanation" belongs with the ANSWER, not the question.
  Re-pull `380:18144` when building it. **Held until Sam has drawn the buttons.**
- Already decided: Source is read-only in Manage; question, answer and explanation
  are editable; edits are lost on regenerate and the replace warning must say so.

**The schema (`20261006100000_flashcard_generation.sql`), and why:**

- **Each kind has its own live pointer.** `activities.live_run_id` is a foreign key
  to `quizzes`, so flashcards use `activities.live_set_run_id` →
  `flashcard_sets(run_id)`. Weakening the quiz's key to save a column was refused
  on a path a person has verified; the column is not renamed. **Both columns carry a
  `comment on column`** saying which kind they serve, because `live_run_id` sitting
  beside `live_set_run_id` reads as generic and is not.
- **The first flashcard tables (22 Sep) were rebuilt, not migrated.** `front`,
  `back`, `cite` become `question`, `answer`, `explanation`, `page` and a 1–3
  sentence `evidence` list (the quiz's shape and check), with `run_id` and `slot`.
  The migration raises if `flashcards` or `flashcard_reviews` has rows, so a wrong
  "nothing has ever written here" fails loudly instead of destroying data.
- **`flashcard_reviews` is dropped on purpose and is not a mistake.** It held SM-2
  state (ease, interval, due date), one row per card, designed deliberately on 22
  Sep. With no scheduler it was a table nobody writes, and one row per card cannot
  say how a card was answered over time. **`flashcard_ratings` is an event log and a
  superset: SM-2 state can be derived from it, and the reverse is not true.** One
  row per rating event, no uniqueness on (session, card) because a card marked Again
  is rated again and the sequence is the data; `rated_at` defaults to
  `clock_timestamp()` so ratings inside one transaction still order. The insert
  policy joins the session to the card's set, so a card from another set cannot be
  rated into a session. No update policy: a rating is a record.
- **`flashcard_sessions` mirrors `quiz_attempts`** (one pass through a set; cascades
  from the set, so pruning a set takes its sessions and ratings). Sessions exist now
  because ratings that cannot be told apart across passes cannot be read later, and
  the whole point of storing them is that something reads them later. **The lock is
  ruled at piece 7**; the database half is in this migration.
- **The explanation is unchecked, and more exposed here than in the quiz.** In the
  quiz it sits under a cited answer; on a flashcard it gets its own view. It is
  stored apart from `evidence` so nothing can render it as a quotation. **The
  prompt must say the explanation may only restate what the cited chunk supports,
  and the UI must keep it visually distinct from the quoted evidence**, as the
  quiz's is. It cannot be checked mechanically, which is exactly why it must not
  look like a quotation.
- **The lock runs both ways, for flashcards too.** `flashcards_locked` (a session
  refused while a run is going) and `flashcards_session_in_progress` (a run refused
  while a session is unfinished), SQLSTATE `55000`, nothing expires. The two shared
  functions were extended rather than copied. **`refuse_attempt_while_generating()`
  used to say "a quiz" whatever it refused**; it now names what it refused and the
  code differs per kind (`quiz_locked` text and code are unchanged).
- **`flashcard_rejections` mirrors `quiz_rejections`** and has the same lifetime: a
  failed run deletes its own set, so a failed run's rejections go with it.

**How the shared-function rewrite was proved, and what that found.** The run-side
trigger function now carries both kinds, so a break in the quiz branch would be
silent. The quiz lock scenarios (every locked status, a finished or discarded
attempt not blocking, a year-old attempt still blocking, the heartbeat and
pending/processing not treated as a start, the summary unaffected) were run against
the schema before the migration and after, with identical results, in PGlite. Then
the quiz branch was mutated four ways (never fires, wrong kind, finished_at
ignored, start-edge removed) and the scenarios were required to go red.
**One mutation stayed green on the first pass: removing `old.status not in
('processing','pending')`.** The scenarios never moved a row from processing to
pending, so that clause was unproved; the scenario was added and the mutation went
red. The flashcards branch was mutated once and caught. That is the difference
between "the proofs pass" and "the proofs would have noticed".

- **The quiz lock proofs the repo was thought to hold are not in the repo.**
  CLAUDE.md has said "proved in PGlite" since 3 Oct, but PGlite is not a dependency
  and no script was committed; the only committed lock tests
  (`lib/quiz-lock.test.mjs`) read `20261003200000` as text, and the function in
  force now lives in the newer migration, so they cannot see a change to it at
  all. The scenarios were therefore rewritten for this check, not rerun, and the
  claim "the existing proofs pass unedited" was not literally possible.
  `lib/flashcard-lock.test.mjs` now reads the function in force (statuses, no
  expiry, the share lock, the three messages) and is a source test only.
  **PGlite is still not a dependency** and the proof script lives in the session's
  scratchpad: whether to add it as a devDependency and commit the proof is Sam's
  call.
- **Proved in PGlite against the real schema (105 checks):** every migration
  applies; swap on success, prune, a failed run leaving the live set, the pointer
  setting null; duplicate position and bad evidence refused; one card rated twice in
  order; both locks and their messages; the rating policy's join, another user
  reading nothing; a source delete cascading to all five tables; both guards.
  **Not proved:** concurrency (PGlite has one connection) and the Edge Function.

**The evidence lift (`fd29b7d`) and its two rules.**

- **A verbatim move is verified by identity, not by mutation.** The checks moved from
  `quiz.ts` to `_shared/evidence.ts` byte for byte (asserted by comparing the
  original lines), with 377 tests passing unedited. Mutating code that did not
  change would prove nothing a byte comparison does not.
- **The re-exports from `quiz.ts` are a migration aid, not an API.** A module with
  two front doors gets imported by whichever works. **New code imports from
  `evidence.ts`.** The re-exports come out in the piece that proves the boundary,
  once the flashcard generator imports the checks from `evidence.ts` and nothing
  needs them.

### The flashcard generator (6 Oct 2026)

`generate-flashcards`, piece 5, **no UI, not deployed, migration not applied.** A sibling
of the quiz generator: `_shared/flashcards.ts` (slots, prompt, reply checks, finish
state), `flashcard-run.ts` (the loop), `flashcard-cancel.ts`, `flashcard-request.ts`,
and the Edge Function around them. The prompt version is `flashcards-slotted-2026-10-06`.

- **One card per equal slice, no kind, no level.** The slot is a slice; capacity is the
  quiz's askable-chunk count; counts are 5/10/15/20.
- **A card is a question, an answer, an explanation and one to three verbatim evidence
  sentences, checked by the shared checks in `evidence.ts`.** The page comes from the
  cited chunk, never from the model. Rejections: `declined` (**SUSPECT, see the second run: it currently means any non-object `card`, not only an explicit null; being replaced by `bad_shape` + a true `declined`**), and our
  checks `bad_question`, `bad_answer`, `bad_explanation`, `too_long`, `hypothetical`,
  `unknown_chunk`, `evidence_count`, `evidence_length`, `evidence_not_found`,
  `numbers_not_in_text`. **The answer-in-text check runs on the question AND the
  answer**: a card has no "false statement" whose numbers may differ.
- **The prompt says: the question stands on its own ("it makes sense with the document
  closed", never "according to the text"); no two cards in a call may ask the same
  thing; the answer must be in the text; and the explanation may only restate or connect
  what the cited chunk says.** The stand-alone rule is a request, not a check: nothing
  verifies it mechanically. Sam's note: the quiz might borrow that wording later; the
  quiz has NOT been changed.
- **The explanation is unchecked**, and the UI must keep it visibly distinct from the
  quoted evidence (see the schema section).
- **KNOWN UNCHECKED RISK, recorded on purpose: duplicate cards across calls.** "No two
  cards may ask the same thing" only works within one call. At 4 slots per call a
  20-card set is five calls that cannot see each other, and nothing catches a repeat
  between them. **No dedupe was built, on no evidence. In the first real run, look for
  two cards asking the same thing and tell Sam** — a quiz with a repeat is untidy; a
  twenty-card set with three repeats is obviously broken, and the first thing he will
  notice.
- **Per-call sizes are UNTUNED: 4 slots and 15 chunks, the quiz's, started there on
  purpose** (a card is shorter than a question, so this is conservative and costs more
  calls). Raise only from a real run's `generation_runs.output_tokens` and the logged
  reply shape. The length caps (`QUESTION_MAX` 300, `ANSWER_MAX` 500, `EXPLANATION_MAX`
  600) are untuned guards against a runaway reply, not a shaping rule.
- **No thinking experiment arm**: the request field and its secret are not carried over;
  flashcards run on the default. `generation_runs.thinking_mode` stays `default`.
- **Found while writing the second caller: the schema omitted `flashcard_sets.slot_count`.**
  The quiz added it in a later migration (`20261003160000`) and the flashcard migration
  was written from the first one. The restore of an older set and the finish both read
  it. Fixed in the flashcard migration before it was applied.

**THE RUN MERGE LANDED (10 Oct 2026).** The run loop and the cancel/failure planner are ONE thing now:
`_shared/run-core.ts` and `_shared/cancel-core.ts`. `quiz-run.ts`, `flashcard-run.ts`, `quiz-cancel.ts` and
`flashcard-cancel.ts` are THIN SHIMS over them. **The mirroring rule NO LONGER APPLIES to the run loop or to
cancel: a fix there is one fix, made once, in the core. Do not hand-copy fixes into the shims.**
(See "The run merge" below for the full account.)

**WHERE THE MIRRORING RULE STILL APPLIES, and only here:** `quiz-request.ts` / `flashcard-request.ts` and the
two Edge Function entry points, `generate-quiz/index.ts` / `generate-flashcards/index.ts`. A fix to the shared
parts of those MUST be made in both files in the same commit, unless it concerns what only one tool does.
Each file's header says so and names its sibling.

**The two lifts, and what finished them.** `evidence.ts` (`fd29b7d`) and `slots.ts`
(`5fb0bf4`) are shared. **The `quiz.ts` re-exports were a migration aid and are removed**:
new code imports from `evidence.ts` and `slots.ts`, and `flashcards.ts` imports the checks
from there. Removing them meant editing import lines in `quiz.test.mjs` and `quiz-run.ts`;
**the diff on `quiz.test.mjs` is import lines only** (no assertion changed). The slicing
lift was verified by a differential against the pre-lift file (14,400 allocations) and
two mutations of `cutSlices`, because `cutSlices` is extracted and not a verbatim move.

**Proof.** 28 mutations of the pure rules in `flashcards.ts` and 14 of the loop in
`flashcard-run.ts`, each required to turn a test red (none stayed green). 24 pure tests,
68 loop tests (the quiz's, adapted: truncation halving and the sticky size, the grouped
sweep, an API stop keeping what is written, handover, a card the database did not store
not counted, cancel before, during and between calls, the logs never carrying the reply
or the document), 14 cancel/failure tests and 27 request-order tests. 18 checks of the
finish sequence against the real schema in PGlite (compaction without a unique
violation, a resume filling a gap, swap and prune, a failed run restoring the older set
and deleting only its own, a late swap applying to zero rows after a cancel). **Not
proved:** the Edge Function glue (`deno check` only; no runtime here), the prompt
against the real model, and the real token counts. **The first real run, read from
`generation_runs` and the logs, comes before anything is built on it.**

**Deploy order, for Sam:** apply `20261006100000_flashcard_generation.sql`, then deploy
`generate-flashcards`. Nothing calls it yet.

**First real run (6 Oct 2026), raw figures, no rates derived.** Set `86c12207…`, the
14-chunk deck (capacity 13), 10 cards, `generate-flashcards` deployed, prompt
`flashcards-slotted-2026-10-06`. **Finished `partial`, 8/10, `cards_not_written`**, about
34 s from the start line to the closing line. Four calls: first prompt slots 1–4 (7
chunks) 10557 ms, 2327 in / 955 out; first prompt slots 5–8 (4 chunks) 9357 ms, 1494 in /
975 out; first prompt slots 9–10 (2 chunks) 4467 ms, 1330 in / 392 out; retry prompt slots
9–10 6442 ms, 1512 in / 583 out. Totals 6663 in / 2905 out; the largest call used 975 of
4000. No truncation, no handover. Every call returned `thinking×1 (0 chars)` plus `text×1`.
Evidence matches exact ×13 across the 8 cards. **Rejections: four, all `declined`
[model]: slots 9 and 10, in the first pass and again in the retry. Zero rejections by our
checks.** **Verified by a human (Sam, 6 Oct 2026): rows 2 and 5 were checked against the
document and both answers were on the pages they named; no two questions repeat.** (His
message said he read ten questions; the run delivered eight, so what he read, and how
many, is unconfirmed.)

- **Slots 9 and 10 each own one chunk** (13 askable chunks over 10 slots: slots 1–3 take
  two, slots 4–10 take one), the last two askable chunks. **The quiz generated 10/10 on
  this same document (third quiz run) with the same slicing, so the same chunks produced
  questions there.** The two prompts differ, so this is a comparison and not a
  controlled one. The chunks are ordinary in size: the call for slots 9–10 carried 1074
  characters of chunk text, about the same per chunk as slots 5–8.
- **Open, not diagnosed: why the model declined both, twice.** The reply for the two
  declined slots was 1019 chars (first) and 1010 chars (retry) of JSON, where two
  `"card": null` entries are well under a hundred. That is a suspicion that the model
  writes something beside the null (a reason, say) which `resolveCards` discards, and it
  is NOT established: no reply text is ever logged, by rule. Candidates, none tested: the
  chunks genuinely hold nothing card-worthy; the "no two cards may ask the same thing…
  or return null" instruction pushing a model to decline both of two near-repeating
  slots; the stand-alone-question rule. **Nothing was changed on one run.**
- **Duplicate cards across calls: not shown by this run, and not settled by it.** Eight
  cards from two calls with cards in them is too few to close a risk that grows with the
  number of calls. Keep looking on a larger set.
  **Evidence, not settled (6 Oct 2026): Sam read all ten cards of the third run and no two
  ask the same thing.** Three separate first-pass calls wrote cards without seeing each
  other's output, so this is the best test so far, and the risk looks smaller than it did.
  It is one set on one document, so it stays on the watch list for larger sets.

**Prompt `flashcards-slotted-2026-10-06b` and the model's stated reason (6 Oct 2026).**
Sam checked the pages: page 14 (closing and contacts) is the stub, excluded by the
capacity filter, which is why capacity was 13 and not 14; **the two declined slots are
real content pages**, and the quiz wrote a question from page 13 of this same document
("Who does the document say will make up the 'first group'…", exact evidence). **The
candidate "the chunks hold nothing card-worthy" is dead.** The cause is in the
flashcard prompt, and one line of it is the leading suspect, and it was written by Sam's
own gap: "no two cards in a call may ask the same thing", in a schema where null is a
legal answer. **A model told not to duplicate and handed a null will null the
duplicate**, and two slots declining together in both passes fits that.

- **Changed, and nothing else (Sam's ruling):** that line now reads "If two slots would
  produce the same question, write a different question for one of them from other
  material in its slot. Do not return null to avoid a repeat. Return null only when a
  slot's text holds nothing worth a card at all." — forbidding the duplicate without
  licensing the null, so null means one thing. The old line is asserted absent. The old
  last bullet ("If a slot's text holds nothing worth a card, return null for it. Do not
  invent one.") is REMOVED (Sam: "don't touch anything else" meant other behaviour, not
  the sentence being replaced): two statements of when null is allowed is the ambiguity
  being removed, so there is one, the new line's. "Do not invent one" went with it; it
  is covered by "THE ANSWER MUST BE IN THE TEXT". The prompt version stays `…06b`
  because nothing was ever run under the intermediate text.
- **The reply schema gained `"reason": string`, asked for when `card` is null.** It is
  stored as `flashcard_rejections.model_reason` (migration
  `20261006120000_flashcard_rejection_reason.sql`, additive; the applied migration is not
  edited), clipped to 500 characters, null when the model gave none or gave something
  that is not a string.
- **It is a separate column and not `detail`, on purpose: `detail` is logged on every
  rejection line.** The model's words may quote the document, so they live in the
  database and never reach a log. **The reasoning, not only the decision (Sam): a log that can carry the document's words is a
  log we would have to audit forever; keeping the model's words to the database is the
  cheaper rule to hold.** Tests plant a marker in the reason and require it in
  the stored row and absent from every log line; a mutation that routed it through
  `detail` turned them red (the first attempt at that mutation did not touch the logged
  path and stayed green, so the test for `detail` staying null was added).
- **Deploy order: apply the migration, then deploy the function.** Reversed, the audit
  insert fails (non-fatal, logged) and those rejections are lost.
- **How to read the next run (Sam):** if the reasons say "nothing to ask", that is the
  chunks; if they say anything about repetition, it was the old line. Prompt rates
  compare only within a version.
- **STANDING RULE (Sam): a decline is only acceptable after a real attempt.** A generator
  that gives up easily and reports `partial` is honest and useless at the same time. If
  the reasons show the model declining readily, **tighten the prompt until it has to try.**

**Second real run (6 Oct 2026), prompt `…06b`, raw figures. It did NOT confirm the
repetition hypothesis, and may contradict it.** Set `ec4092f9…`, same document, 10 cards,
`replace: true`. **Finished `partial`, 8/10, `cards_not_written`**, 40 s. Five calls:
first prompt slots 1–4 (7 chunks) 10030 ms, 2369 in / 1017 out; first prompt slots 5–8
(4 chunks) 9913 ms, 1536 in / 1082 out; first prompt slots 9–10 (2 chunks) 5001 ms, 1372
in / 413 out; retry slots 1–4 7683 ms, 2635 in / 848 out; retry slots 5 and 10 5138 ms,
1536 in / 465 out. Totals 9448 in / 3825 out. Evidence matches exact ×10, typography ×1,
whitespace ×1. **Rejections (stored): slots 1, 2, 3, 4 `declined` [model] in the first
pass, all four recovered by the retry; slot 5 `evidence_length` (`evidence[2]` 23 chars)
then `declined` on the retry; slot 10 `evidence_count` (five sentences) then `declined` on
the retry; and slot 9, declined in run 1, was accepted. `model_reason` is NULL on every
decline.**

- **Evidence that the "declines" are not declines.** (1) **No decline carried a reason**,
  though the prompt now asks for one beside every null. (2) **The output sizes are
  card-sized, not null-sized**: the first call, whose four slots were ALL "declined", wrote
  1676 chars / 1017 output tokens, about the same as the call that produced three accepted
  cards and one evidence rejection (1828 chars / 1082 tokens); four `"card": null` entries
  are well under a hundred characters. The retry that "declined" slots 5 and 10 wrote 647
  chars / 465 tokens. (3) **The same slots flipped between runs**: slots 1–4 were accepted
  on the first pass in run 1 and "declined" in run 2; slot 9 the reverse. A document
  cannot make the same chunk card-worthy one run and not the next; a reply SHAPE can be
  unstable. (4) In run 1 the "declined" slots 9 and 10 call wrote 1019 chars / 392 tokens
  for two entries, where this run's same call wrote 1033 chars / 413 tokens and one of
  them was accepted.
- **The code path:** `resolveCards` calls anything that is not an object in `card` a
  `declined` — null, but also a missing key, a string or a number. So a model that writes
  a card FLAT (question and answer beside `slot`, no `card` wrapper) or as a JSON string
  is recorded as having declined, attributed to the MODEL, with no reason. **That is a
  suspicion consistent with every number above; it is not established, because no reply
  text is logged and nothing structural was kept.** The quiz's `resolveQuestions` has the
  same classification.
- **Consequence for the earlier diagnosis.** The first run's "the model declined both"
  and the hypothesis that the no-duplicates line licensed a null are now doubtful: the
  reasons are empty and the replies are card-sized. The prompt change is harmless and
  stays (it did remove a real ambiguity), but it was not shown to be the cause.
- **Do not read `declined` counts on flashcards as model refusals until this is settled.**
  `rejectedBy("declined")` attributes them to the model.

**`bad_shape`: only an explicit null is a decline (6 Oct 2026, built; Sam's ruling, Option A).**
`resolveCards` now treats `"card": null`, literally present, as `declined`, and reads
`reason` only there. A missing key, a string, a number, a boolean, an array, or fields
sitting flat beside `slot` is `bad_shape`, a check rejection attributed to OUR side, retried
once with the exact shape stated, and lost as `partial` if it persists. **A flat entry is
NOT read as a card: no leniency until the evidence says what the shape is (Sam).**

- **What is stored vs what is logged.** The database keeps what the model actually wrote
  (read out of a stringified card, or off the flat entry; an unparseable string is kept
  clipped in `question`), in the existing `question`, `answer`, `evidence` and `chunk_id`
  columns. The log carries structure only: `card is string (412 chars); keys [slot, card]`.
- **The key-name allowlist, and why (Sam).** Only keys in OUR vocabulary (`slot`, `card`,
  `reason`, `question`, `answer`, `explanation`, `evidence`, `chunk_id`, `cards`) are ever
  written to a log; any other key is counted as "+N other". **A model-invented key is model
  output, and model output can quote the document.** Counting keeps the log structural
  without losing the signal that something unexpected arrived. It looks like over-caution
  until the one time it is not.
- **Proved:** 14 mutations of the classification and the detail, each required to turn a
  test red. Two stayed green on the first pass and both were the proof's fault, not the
  code's: the "accept flat entries" mutation replaced the first `const c = entry.card;`,
  which is in a different function (a mutation can hit the wrong line and "stay green" for
  that reason), and no test put a `reason` beside a malformed entry, so one was added.
- **WHEN THE NEXT RUN REPORTS, SAY PLAINLY WHICH IT WAS:** the model writing flat cards,
  stringified cards, or something none of us guessed. **If it is the third, say so first:
  it means the shape problem was never in anyone's candidate list, which says how much of
  this was inferred and not observed.** The `bad_shape` rows hold the evidence.
- The quiz still has the old classification and its ledger stays marked unreliable.

**Third real run (6 Oct 2026), with `bad_shape` deployed, raw figures. It finished READY,
10/10, and produced NO shape problem and NO decline.** Set `fb56a1cb…`, same document,
10 cards, `replace: true`, prompt `…06b`, 54 s. Four calls: first prompt slots 1–4 (7
chunks) 11147 ms, 2369 in / 1120 out; first prompt slots 5–8 (4 chunks) 6373 ms, 1536 in
/ 637 out; first prompt slots 9–10 (2 chunks) 5172 ms, 1372 in / 456 out; **retry slots 3,
4, 10 (4 chunks) 29351 ms, 1863 in / 3197 out**. Totals 7140 in / 5410 out. Evidence
matches exact ×18, whitespace ×2. **Rejections (stored): three, all our checks, all on the
first attempt, all recovered by the retry** — slot 3 `evidence_length` (`evidence[3]` 20
chars), slot 4 `evidence_length` (`evidence[2]` 22 chars), slot 10 `evidence_count` (five
sentences).

- **WHICH OF THE THREE WAS IT? NONE OBSERVED. The failure did not reproduce.** There is
  not one `bad_shape` row and not one `declined` row, so we saw neither flat cards, nor
  stringified cards, nor anything else. **This is not evidence that the change fixed it:**
  the classification change cannot make the model write differently, and the prompt is
  the same `…06b` as the second run. The same prompt on the same chunks produced six
  "declines" in run 2, four in run 1 and none in run 3, so whatever it was is
  INTERMITTENT, or on the model's side, and it will recur. The instrumentation is now
  armed to name it; the diagnosis is still open. **The shape suspicion is still a
  suspicion.**
- **The three first-attempt rejections are one pattern: the model quoted wrapped lines as
  separate "sentences".** Slot 3's evidence was three fragments ending "…instead of" /
  "after a long upload."; slot 4's was two ending "what you already know."; slot 10's was
  five fragments of one passage ("Build the core", "Upload, transcribe, generate, and
  the", "library that holds it all together. The design", …). The PDF's line breaks fell
  mid-sentence and each line was given as its own evidence item, so a tail under 25
  characters failed the length rule and five fragments failed the count. The retry joined
  them (`whitespace` matches ×2) and recovered all three. **These are legitimate
  rejections (a fragment is not a sentence), not false ones.** No change on one run.
- **The cost of those three recoveries is the thing to watch**: one retry call for three
  slots wrote **3197 output tokens against a 4000 ceiling, in 29 s**, for 2189 characters
  of reply (about 1.5 characters per output token, the invisible-reasoning signature the
  quiz showed; `thinking×1 (0 chars)` again). A grouped retry of four slots on a dense
  document could truncate. Raw figure, nothing tuned; halving is the backstop.

**The investigation rule (Sam, 6 Oct 2026), set before starting so it cannot drift.** The
failure appeared in 2 of 3 runs. **Two more runs, then stop regardless.** If it appears:
diagnose, report plainly which of the three shapes it was (flat, stringified, or
something none of us guessed), and fix it properly. **If it appears in neither: stop.
Record it as an intermittent fault the instrumentation is armed for, let it surface in
normal use, and do NOT run a third.** At roughly ten cents a run (an estimate, not
priced) that is a cheap answer to a question that makes every flashcard `partial`
ambiguous, and an ambiguous partial is the thing this project exists not to ship.

**Hidden reasoning, measured a second time (6 Oct 2026).** The third-run retry wrote
**3197 output tokens for 2189 characters of reply, 1.46 characters per token, 80% of the
4000 ceiling on a THREE-slot retry**, with `thinking×1 (0 chars)`. The quiz showed the
same ratio (1.3–1.5). Not actionable yet. It matters because **the slots-per-call cap was
set against VISIBLE reply size on both generators**, and the reasoning that is billed and
never seen is a large and variable share of the real output. If a call ever truncates at
a cap that visible size said was safe, this is why. Looked at again when a run truncates
or when per-call sizes are next tuned, not before.

**Fourth real run (6 Oct 2026), the first of the two bounded runs, raw figures. READY
10/10 with NO rejections of any kind** (the rejections query returned no rows): no
`declined`, no `bad_shape`, no check, no retry call. Set `350a9128…`, prompt `…06b`, 31 s,
three calls: first prompt slots 1–4 (7 chunks) 11866 ms, 2369 in / 1279 out; slots 5–8 (4
chunks) 12361 ms, 1536 in / 639 out; slots 9–10 (2 chunks) 4707 ms, 1372 in / 364 out.
Totals 5277 in / 2282 out. Evidence matches exact ×8, whitespace ×4. **The shape failure
did not appear. One bounded run remains (the rule above).**

**Fifth real run (6 Oct 2026), the second and last bounded run, raw figures. READY 10/10,
NO rejections of any kind** (the query returned no rows). Set `02959c9e…`, prompt `…06b`,
34 s, three calls: slots 1–4 (7 chunks) 17666 ms, 2369 in / **1925 out**, reply 1764 chars;
slots 5–8 (4 chunks) 6925 ms, 1536 in / 643 out, 1533 chars; slots 9–10 (2 chunks) 7886 ms,
1372 in / 721 out, 1019 chars. Totals 5277 in / 3289 out. Evidence exact ×9, whitespace ×5.

**THE INVESTIGATION IS CLOSED, BY THE RULE SET BEFORE IT STARTED (Sam).** The shape failure
did not appear in either bounded run. **Recorded as an INTERMITTENT FAULT, UNEXPLAINED,
that the instrumentation is armed for.** Runs 1 and 2 showed `declined` rows (four and six,
all with no `model_reason`, in card-sized replies); runs 3, 4 and 5 showed none, on the
same prompt, document and chunks. We never observed what the model wrote in runs 1 and 2,
so the flat-card and stringified-card suspicions stay suspicions, and "something none of us
guessed" is still open. **Nothing was fixed that is known to have fixed it, and no sixth
run is made.** It surfaces in normal use: **a flashcard `partial` that carries `bad_shape`
rows shows the shape; a `partial` that carries `declined` rows with a `model_reason` shows
the model's own reason; a `declined` row with no reason, in a reply that was the size of a
card, is the original fault again** and the cue to look at that row's `question`/`answer`.
**Do not read an old or new `declined` count as a model refusal without a reason beside
it.**

**Hidden reasoning, a third measurement.** Run 5's first call wrote **1925 output tokens
for 1764 characters (0.92 characters per token)** where the same four slots on the same
chunks wrote 955, 1017, 1120 and 1279 in runs 1–4, and the slots 9–10 call wrote 721
tokens for 1019 characters where run 4 wrote 364 for 918. **The reasoning that is billed
and never seen varies about twofold on identical input**, so per-call output cannot be
predicted from the visible reply, and the 4000 ceiling is closer than the visible sizes
suggest. Raw figures; nothing tuned (see the note above).

| flashcard run | document | outcome | rejections (reason × count, by, attempt) |
|---|---|---|---|
| first `86c12207` (10) | 14-chunk | partial 8/10 | declined ×4, model, first + retry (slots 9, 10) — SUSPECT, see the second run |
| fifth `02959c9e` (10), prompt …06b, `bad_shape` live | 14-chunk | ready 10/10 | none |
| fourth `350a9128` (10), prompt …06b, `bad_shape` live | 14-chunk | ready 10/10 | none |
| third `fb56a1cb` (10), prompt …06b, `bad_shape` live | 14-chunk | ready 10/10 | evidence_length ×2 (slots 3, 4), evidence_count ×1 (slot 10), check, first, all recovered; no declined, no bad_shape |
| second `ec4092f9` (10), prompt …06b | 14-chunk | partial 8/10 | declined ×6, model (slots 1–4 first, 5 and 10 retry; no model_reason on any) — SUSPECT; evidence_length ×1 (slot 5, first), evidence_count ×1 (slot 10, first), check |

### Flashcards UI, piece 6: Get Started, the setup form and the generating screen (6 Oct 2026)

**REVISED 7 Oct 2026: see "Piece 6 revision" and "The design decides" below. Where this section disagrees with them (the Title field, "Generate cards about", the orange primary button, the orange selected chip, the headline, the pinned Generate button), THE REVISION WINS and the lines here are history.**

From `380:17388`, `380:17895`, `380:17637`, `380:19701` and `380:17142`, **re-pulled after
Sam's corrections** (the frames are current; **the repo's `FLASHCARDS-UI.md` is STALE: it
still says the `>` chevron, a text input for "Generate cards about" and no Title, and
contradicts the frames and these rulings. Trust the frames and this section.**). Built;
**not yet seen in a real session** (this machine has no credentials): the screens render
on the style guide in both themes and were driven there, and Sam is to confirm them against
his session.

**Rulings (Sam), all built:**

- **The chip row is one row of three; the `>` chevron is gone.** One component
  (`ActivityPills`) in the mobile top bar AND, new, the desktop panel (under the header,
  `xl` and up only, so a phone does not get two).
- **A selected chip is `fill/primary` ground with `text/on-primary` ink, icon included.**
  NOT a grey fill (reads as disabled) and NOT an orange outline (too weak beside
  grey-outlined chips). The "already made" dot takes the ink colour on a selected chip.
  Because it is one component, the mobile pills changed with it.
- **Title is restored: required, first, "Name this deck", never prefilled, never derived.**
  Deriving gives every whole-document deck one name and makes History unreadable.
- **"Generate cards about" is a SELECT** (not text): "Whole document" first and selected,
  then the document's own headings (every level) resolving to the existing section scope.
  No generator change. **With no headings it holds only "Whole document" and is DISABLED,
  with the reason "No sections found in this document." (the index's own line); never live
  and ignored.** `startBody` sends a title, a count, a scope and `replace`, and NOTHING
  about a topic; a test fails if any key names one.
- **How Topics and "about" combine (mine, flagged): a chosen heading wins, and left on
  "Whole document" Topics decides** (`effectiveScope`). So "Whole document" while Topics is
  a chapter means that chapter, which the fixed label does not say. Sam to rule if it
  should read otherwise.
- **No dialog.** The replace warning is the inline notice above Generate, plus the 409
  `would_replace` backstop, exactly as the quiz does; the markdown's word "confirm" was
  wrong. Sentence (Sam): "Generating a new deck replaces the one you have, even if the new
  one comes out shorter. The old one can't be brought back." The page loads the flashcards
  row in the existing query round trip, the panel derives `hasDeck` from it (kept current by
  a watcher), and `replace: true` is sent only when the warning was shown.
- **Counts are 5/10/15/20 gated by capacity** (the frame's "4 Cards" is not built); **the
  count starts unchosen ("Select")**, as drawn, so Generate waits for a pick as well as for
  capacity; Generate stays visible and disabled when capacity is too low.
- **While the start request is in flight the button reads "Starting…"** (Sam: disabled with
  no word is how a second press happens). Driven and confirmed.
- **Failure screen: the quiz's, headed "Flashcards didn't generate"** (approved). The
  restored-after-failure note ("That didn't work. Your previous deck is still here.") and the
  capacity sentences ("This document supports N cards", "...too short for flashcards",
  "Couldn't check how many cards...") are the quiz's with the noun changed: **MINE, flagged.**
- **History subtitle is lowercase "flashcards"** (frame updated). The history card opens the
  panel's History view for now; the History back button stays.
- **Get Started opens the form and starts nothing**; it is the primary button (orange/500
  with dark ink), not the frame's dark fill.
- **The pill goes to Get Started for Flashcards** (the reversal recorded earlier). The Quiz
  chip still takes the quiz that exists or opens the form: **the quiz's own Get Started
  screen (`380:13604`) is not built**, though `GetStarted` is shared and ready for it.
- **KNOWN ROUGH EDGE, accepted not liked (Sam): the generating screen sits at "0 of N cards
  written" for 10-18 s** (the first batch, in the real runs). Cancel is live from the first
  frame and the count names the target. **A bar at zero is the shape that made people reload
  the summary; this is the FIRST THING TO REVISIT if Sam reports reloading.**
- **THE PANEL'S MINIMISE CONTROL IS PIECE 9**, its own piece, after the generalisation of the
  run/cancel/request siblings (which is the piece after 8). Not piece 6 and not floating.

**What the generating screen shows in the first second.** After Generate the form button
reads "Starting…" until the 202; the screen then switches at once (no waiting for a card):
the blob, "Generating Your Flashcards", the subtitle, the bar at 0%, "0 of N cards written",
Cancel enabled. Progress then moves in batches (0 to 4 to 8 to 10), not smoothly. After four
silent minutes the existing stalled note appears.

**Shared with the quiz, and the proof it did not unbind the quiz.** Two extractions, each
its own commit, each with the quiz suite required to go red when a moved rule is broken:

- `lib/generation-setup.ts` (counts, capacity copy and gating, topics, Generate's gate, the
  server-reply interpretation; `interpretStart` takes the feature's words for "open" and
  defaults to the quiz's). 18 of 21 mutations turned the QUIZ suite red; the three that did
  not were one real hole (capacity exactly at the smallest count, now asserted) and two
  equivalent mutants. `quiz-setup.test.mjs`: import lines plus that one assertion.
- `components/GeneratingPanel.tsx` and `components/FailedPanel.tsx` (were `QuizGenerating`
  and `QuizFailed`, now taking their words as `copy`) and `lib/generation-view.ts` (screen
  derivation, stall, the bar's width, the cancelled and run-failed codes). 8 of 10 mutations
  red; the two that did not were the two code VALUES drifting, which nothing compared with
  what the Edge Functions write, and are now covered by `generation-view.test.mjs` against
  both functions' constants. `quiz-view.test.mjs`: import lines only.
- **Screenshots, before and after (Playwright against the style guide, byte-compared; the
  capture was first shown stable by taking it twice):** the quiz setup form and the quiz
  generating/stalled/failed screens are BYTE-IDENTICAL in light and dark, and so is the mobile
  source chrome and summary sheet. What changed, on purpose: the activity chips (restyled), and
  the History panel (the flashcards row and an enabled "New flashcards"; its "Made N hours ago"
  text also moves with the clock, which is not a change).
- **One action copy each:** capacity and cancel are `capacityFor` / `cancelFor`, wrapped per
  feature; `cancelFlashcards` and `cancelQuiz` are one-line wrappers over one body.

**Placeholders, with obvious import points, until Sam sends the exports:**
`components/FeatureIcon.tsx` (one icon per feature; still the old glyphs, so nothing moves
until the three SVGs arrive and three strings change) and the Get Started blob in
`FlashcardPanel.tsx` (`START_ART`, currently the generating blob).

**A finished deck has no door yet beyond its History row (flat, no chevron, as the quiz's was
before it could be taken): studying one is piece 7.** A run that is going or failed opens the
flashcards view, where Cancel and Try again live.

### The design decides every colour and every style (STANDING RULE, Sam, 7 Oct 2026)

**The Figma design decides every colour and every style. The build matches it. Where build
and design disagree, ONE SIDE MOVES: sometimes the build, sometimes the design. What is
banned is the third option: differing on purpose and remembering why.** This outranks every
earlier ruling about colour. It replaces the pattern of "the design draws X but we build Y
because of a reason we agreed in chat". If something in the design looks wrong, say so and
the DESIGN changes; never diverge in code. Contrast is not reopened: white on `bg/strong-950`
passes AA comfortably, and the dark inversion below is drawn deliberately.

- **The action button is `bg/strong-950` ground with `text/white-0` ink**, both bound
  variables: `#242424` / `#ffffff` in light, `#f9f8f6` / `#0e121b` in dark. **Built as the
  tokens resolve; dark is not special-cased.** `Button`'s `primary` variant is this (so
  Generate Quiz, Generate Flashcards, Get Started, Try again, Take it again, Continue quiz,
  Next Question, and the later Show answer and four rating buttons), and so are the three
  raw-class buttons that used to be orange: the auth submit, the Library empty-state
  button and the landing CTA. Hover is `hover/strong`.
- **NEW SOURCE is the one orange button**: `fill/primary` ground with `text/on-primary` dark
  ink (`#fa5d19` light, `#ff8447` dark). Design and build already agreed. `Button` no longer
  reads `fill/primary`; what still does: New source (desktop and the mobile `+`), the
  selection menu's lead item, the quiz streak badge and answered circles, and the
  find-current highlight, with `text/on-primary` ink and `hover/primary`.
- **A selected chip is a grey ground plus the stroke; an unselected chip carries the stroke
  only** (it was orange, twice). The "already made" dot stays orange.
- **Where a frame draws WHITE ink on orange:** the auth panel's copy, in `380:10315` (Login)
  and `380:10529` (Register), where the bound variable is the raw `White/White` over
  `orange/500`. This is the ONE real instance; New source is not (the frame binds
  `text/on-primary`), and neither is the selection menu (`5636:7362` binds `text/on-primary`
  on its lead item). **Sam rules on the auth panel specifically; today the build's body copy
  there is dark ink (`text/on-primary`) and its 24px headline is white.**

**Piece 6 revision (7 Oct 2026), built:**

- **Headline "Generate Flashcards"** on the Get Started and setup screens; **"Generate Quiz"
  everywhere on the quiz (the "AI" is dropped).** **The flashcard GENERATING frame
  (`380:17142`) still reads "Generating Your Flashcards"**, while the brief said "Generate
  Flashcards" on the generating screen too: the build follows the frame, and Sam is to say
  which side moves.
- **No Title field and no "Generate cards about" on the flashcard form; Topics is the only
  scope picker**, the same list the quiz offers (`topicOptions`: "This document", then one
  option per top-level heading, one computation in `page.tsx` handed to both). The
  `headingOptions` select and its `aboutAvailable`, `effectiveScope` and `WHOLE_DOCUMENT`
  were deleted in the same commit, with their tests.
- **The deck is NAMED, never typed: "<scope> · <date>"** (`deckName`): scope is "Whole
  document" or the chosen heading verbatim, date is the short form ("6 Oct", the reader's
  calendar), and a same-day repeat within one source appends " (2)", " (3)". Only the latest
  deck is kept, so "within one source" means the name of the deck being replaced: the page
  loads the live deck's title in the existing round trip. **The name is computed in the
  client at submit** (the generator needs a title and takes whatever it is sent). Renaming
  lives in Manage, piece 8.
- **The quiz keeps its typed Title** (after Topics, "Name this quiz"); quizzes are not
  auto-named. The quiz's Topics reads "This document" with no all-documents option.
- **Generate sits under the last field, as drawn, not pinned to the foot**, on both forms; a
  tall form scrolls.
- **Chip row: three chips, no overflow chevron.** Frames changed since the first pull: all
  eleven flashcard frames, all four quiz setup frames, and the chevron is hidden on 75
  frames across both themes.

**THE DIVERGENCE TABLE (7 Oct 2026).** Every place the build's colour or style differs from
the frame it came from, found by sweeping what CLAUDE.md records and the code; **it is not a
pixel comparison of every frame, so an UNRECORDED drift is not in it** (the frame-by-frame
pass is still to do). "Moves" is the side that changes: **build**, **design**, or blank where
Sam has not ruled. Nothing is dropped and nothing blocks piece 7; each is settled, screen by
screen, as that screen is built or revised.

| # | Where | The design draws | The build does | Moves | Status |
|---|---|---|---|---|---|
| 1 | Action buttons | `bg/strong-950` ground | was orange `fill/primary` | **build** | **CLOSED 7 Oct** |
| 2 | Ink on orange | `text/on-primary` on New source; WHITE (`White/White`) on the auth panel | `on-primary` everywhere on orange | | **CLOSED 7 Oct** (design moved) |
| 3 | New source hover | (not drawn) | lightens to `orange/400`; dark derived `#ff9663` | | |
| 4 | Selected chip | grey ground + stroke | was orange fill | **build** | **CLOSED 7 Oct** |
| 5 | Auth panel body copy | white | `text/on-primary` dark | | **CLOSED 7 Oct** (design moved) |
| 6 | Field ground | now `bg/weak-50`, no border | `bg/weak-50` | **design** | **CLOSED 7 Oct** (design moved) |
| 7 | Subtitle and count ink | now `text/sub-600` | `text/sub-600` | **design** | **CLOSED 7 Oct** (design moved) |
| 8 | Segmented control | border, inactive ink `soft-400` | no border, inactive `sub-600` | | |
| 9 | Error / success copy | `state/*/base` | `state/error/text`; success text a derived `color-mix` | | |
| 10 | Quiz option states | tinted `state/*/lighter` fills | border + mark on `weak-50`; right answer dashed green | | |
| 11 | Result headline box | `orange/50` tint | `weak-50` + orange border | | |
| 12 | Result tile labels | small orange | `sub-600` | | |
| 13 | Result bar and legend | orange and mint | `state/error` red and `state/success` green | | |
| 14 | Alert badge disc | `state/error/lighter` | `bg/weak-50` | | |
| 15 | Notice | state tint | `weak-50` + 3px orange left border | | |
| 16 | Toast and selection-menu ground | `text/strong-950` (ink as a surface) | `bg/strong-950` | | |
| 17 | Selection menu lead item | `fill/primary` + `text/on-primary` (frame now binds it) | `fill/primary` + `on-primary` | **match** | **CLOSED 7 Oct** (found equal on re-pull) |
| 18 | Quiz streak badge and answered circles | orange | `fill/primary` + `on-primary` | | |
| 19 | Library row border | `stroke/soft-200` | not built (1.04:1) | | |
| 20 | PDF page in dark | (inverted) | white page dimmed to 85% | | |
| 21 | Read-aloud recede | unread dimmed to `soft-400` | not dimmed (block promoted to `strong-950`) | | Sam ruling the recede |
| 22 | Inactive speed labels | `soft-400` | `sub-600` | | |
| 23 | Search hit | orange | neutral tint; orange only on the current hit | | |
| 24 | Dark `bg/white-0` | was `#000` | `#18181b` | **design** | Figma variable now set to match |
| 25 | Dark hover | ratified `#e97135` | derived lighter `#ff9663` | | |
| 26 | Generate button position | under the last field | (was pinned to the foot) | **build** | **CLOSED 7 Oct** |
| 27 | Flashcard generating headline | "Generating Your Flashcards" | follows the frame | **frame** | **CLOSED 7 Oct** |

**The shape:** 27 rows. 6 are closed today (#1, #4, #6, #7, #17, #26) and #24 was already settled
by the design moving; the rest are open. Most of the open ones began as a contrast number or a
dark-mode inversion decided in chat. Several are places where the BUILD is right (the 1.2:1
hairline, the read-aloud recede, the dark background); Sam is ruling on those so the DESIGN moves.

### The panel has three levels (7 Oct 2026, Sam's rulings)

From `PANEL-UI.md` and the Flashcards / Summary sections of Figma. **Built (the panel piece):
routing and chrome only; no generation, scoring or schema changed.**

- **Level 1 welcome** ("Good to see you. What should we work on?", blob, three chips) is what a
  source opens on. **Level 2 tool home** (blob, headline, Get Started, the tool's history card)
  is what a chip opens, **always**, even when the tool has a finished result. **Level 3 file
  history** is reached only from a home's history card; **its chips switch which tool's history
  shows, in place** and nothing navigates away. One component each: the frames draw the history
  screen and the welcome once per flow, so six frames are one build.
- **Header** is `<tool> · <source type>`, or just the source type on welcome (`lib/panel-view.ts`,
  tested, mutation-proved). Source half: Document, **Audio/Video**, **Record** (a recording is
  "Record" whether or not its transcript is on screen), and **Link**. Those four are the whole
  set (a design canvas note, 7 Oct): the label follows what was picked on the new-source screen
  and never changes, so a pasted link reads "Link" even if it turns out to contain a video.
- **The `← History` button on tool screens is gone.** The chips are the navigation. The back
  control inside a viewed past activity (quiz review) stays; it is a different control.
- **Flashcards carry no history card** (a persistent deck makes a flashcard history a list of
  destroyed decks). Their history line omits "Making a new one replaces the last", which is
  untrue of them: **mine, flagged**. Summary has no setup form: Get Started generates at once.
  **A reader who presses Get Started on a summary that exists replaces it with no warning** (the
  ruling says generate immediately; the history line carries the only notice). Flagged for Sam.
- **The ask box is not built and NOT PLANNED (SUPERSEDED 19 Nov 2026: it used to be "its own piece after the flashcard
  work"; see "The ask box is removed").** The welcome line is "Pick a tool to generate from this source." on every source kind.
- **Chips are three, no overflow chevron; the minimise (–) is piece 9, still unbuilt.**
- **Design rows closed 7 Oct:** the auth panel's white ink (design moved: 104 nodes now bound to
  `text/on-primary`, headline stays white as large text at 3.16:1); the flashcard generating
  headline ("Generating Your Flashcards" is a status, "Generate Flashcards" an invitation,
  different screens).

**Icons come from their Figma node by id, never by name or by guessing which glyph fits (Sam,
7 Oct).** Quiz is `book-open-01` `5986:7468`, Flashcards `cards-02` `5986:7472`, Summary
`catalogue` `5986:7481`, exported by Sam as `quiz.svg` / `flashcards.svg` / `summary.svg` (now
in `public/icons`). **`copy-link` (`5986:8752`) is the page-citation chip's glyph** (verified in
Figma: it sits in a 72x31 chip beside "Page 1") and stays there; it had been the Flashcards
stand-in, which made two controls look alike. Still to export: `remove-01`, `arrow-right-02`,
`arrow-down-01`, `edit-03`, `copy-01`, `arrow-top`, `Compact Button` (their pieces).
The summary home frame now draws catalogue over its blob (7 Oct); build and frame agree.

**The blobs are exported from Figma by node id** (`quiz-start`, `summary-start`,
`welcome-start`, light and dark; flashcards is Sam's own export). The Figma exports are 149px
(169 for the welcome, which carries 10px of margin) and are drawn at that size, so they are soft
on a 2x screen. Quiz and summary blobs are plain gradients with the glyph drawn over them in
`--art-ink` (white, the Figma variable `art/ink`, ratified 7 Oct, not overridden in `.dark`,
because `text/white-0` inverts to dark ink in dark).

**`text-cal-*` steps did not set a font family, so they rendered in Onest (found 7 Oct).** Tailwind
steps carry size, leading and weight, not a family; fourteen call sites relied on a `font-display`
that most did not have. One base rule now gives every `[class*="text-cal-"]` Cal Sans. **This
changes how those headings look everywhere, toward the design.** The vendored lean cut renders
lighter than the heavier weight Figma shows; that is a font choice, not touched.

**What the style guide could NOT exercise, and so is unproved:** anything that needs a real
row, a real watcher, a real 202 or a real server error. Specifically for this piece: a chip
actually changing the view in a session; the quiz home's history card appearing from a real
`quizzes` row; Get Started on the summary starting a real run and the panel following it; the
history screen's chips switching tool against live rows; a finished run landing on the right
tool's history. The style guide shows each screen's markup only, against the Figma frames
(side by side, light and dark). Verification in Sam's session is owed.

**OPEN DESIGN ITEM: link failure states (Sam, 7 Oct 2026).** Nothing in the design says what
happens when a pasted link is a paywall, a login wall, a PDF that will not fetch, or a site
that blocks us. **Do NOT invent error copy for it.** If the build hits one of these cases before
the design exists, fail visibly and tell Sam rather than writing a message. (Links are Phase 7;
nothing fetches one yet.)

### Flashcards as spaced repetition: the schema (7 Oct 2026)

`20261008100000_flashcard_review_state.sql`, `FLASHCARDS-UI.md` (corrected 7 Oct) and Sam's
rulings. **Applied and deployed (Sam, 10 Oct 2026):** the migration was run through the Supabase SQL
Editor (port 5432 is blocked from his machine, so psql and `supabase db push` do not work; the
matching `schema_migrations` row was inserted by hand) and `generate-flashcards` is deployed with
`npx supabase functions deploy generate-flashcards --project-ref <ref>`. **`supabase link` fails
on this project ("has no branches"): do not retry it, deploy with `--project-ref`.**

- **Replace-only; what persists is each card's REVIEW STATE.** The spec's first draft said a deck
  "accumulates"; it does not, because no screen adds cards. The duplicate filter is shelved, not
  cancelled: it returns if an "add cards" entry is ever designed.
- **`flashcard_card_state`** (card_id, user_id, due_at, interval_minutes, reps, last_rated_at). A
  card with **no row is new and is due now**, so the generator and a resume needed no change. The
  owner may read it and nothing else; it goes with its card (replacing the deck replaces state).
- **The ladder, one SQL function (`flashcard_interval_minutes`)**, Sam approved: got it by
  consecutive got-its 1, 3, 7, 14, 30, 60, 120 days (stays at 120); bring it back **resets the
  count to 0** and sets due_at = now + the chosen delay (1 min, 10 min, 1 day, 2 days). **Known**
  is 4+ in a row; **learning** is rated and not known. Tunable in that one function.
- **`rate_flashcard(session, card, 'got_it'|'bring_back', delay)`** is the only way a rating is
  written (security definer, ownership checked against `auth.uid()`: session theirs and
  unfinished, card in the LIVE deck). Ratings have two verdicts now (`got_it`, `bring_back` with
  `delay_minutes`); the table was empty, and the migration raises if it is not. Direct inserts to
  ratings and state are denied.
- **Cards are read-only for their owner.** The original policy was FOR ALL, so an owner could
  rewrite a question and keep its page reference (the quiet break the design rules out). Found
  while planning. Generation writes with the service role, which bypasses RLS.
- **"Due" is on the reader's calendar**, so the two read functions take the reader's time zone
  (`flashcard_deck_summary`, `flashcard_review_queue`). A card is due when new or its local due
  date is today or earlier (nothing expires). **Review early pulls exactly the cards due on the
  next day the deck has anything due**, which is the number the deck home shows ("Your next 6
  cards are due tomorrow"): both come from ONE definition (`flashcard_deck_days`), and the proof
  asserts the counts equal the queue lengths in four time zones.
- **Counter and queue (client state, not built):** 1 min and 10 min re-enter the session queue and
  the counter HOLDS; 1 day and 2 days settle the card for today and the counter DROPS; it never
  goes up. **"Cleared"** means settled for this session (Got it, or brought back in minutes and
  then got it); cards brought back a day or two show their date.
- **Sessions belong to the deck (the activity), not to a run.** `flashcard_sessions.run_id` is
  dropped, so nothing cascades to a session from a set being pruned.
- **The "session in progress" run lock is DROPPED; `flashcards_locked` stays** (a session is still
  refused while a run is going). Daily review leaves abandoned sessions constantly, and nothing
  expires, so the lock would have meant a reader who closed a tab could not make new cards.
  **Sam's condition: a replacement must delete open sessions explicitly, with its own proof.**
  `planSwap` (in `flashcard-cancel.ts`) decides it and the function issues the delete after the
  swap and before the prune. **A RESUME keeps the same live set and must NOT delete sessions**
  (it would wipe review progress); a first set has none. We removed a latch once before and got
  seven duplicate runs, so this was proved rather than reasoned: in PGlite the delete is the only
  thing that removes the sessions (a mutant that omits it leaves them behind and is caught), and
  four source/unit mutations of `planSwap` and the function are caught.
- **PROOF, 16 mutants all caught** (`npm run prove:flashcards`, `supabase/diagnostics/prove-flashcard-review.mjs`;
  PGlite is now a devDependency, Sam's ruling 10 Oct): the ladder, the
  reset, the count, the time zone, early vs next-day, tomorrow, the known threshold, ownership,
  the live-deck check, a finished session, cards staying writable, the old run lock, and direct
  writes to ratings and state. Two survived at first and were the PROOF's fault (no card at
  exactly 3 reps; an unguarded statement that crashed instead of asserting): fixed and re-run.
- **KEY CONCEPT: nothing writes it.** There is no such field on a card, so it is deleted from the
  all-cards screen rather than invented (Sam: "if nothing writes that field, delete it and tell
  me"). The generator would have to produce it; that is a separate ruling, not made here.
- **Deploy order, for Sam:** apply the migration, THEN deploy `generate-flashcards` (the new
  function no longer reads or refuses on an open session; the old one would query a column the
  migration did not remove, so either order works, but the migration first keeps the lock gone
  before the function stops guarding it).
- **Not proved:** concurrency (PGlite has one connection; `rate_flashcard` takes a row lock on
  the state before rewriting it), and the Edge Function as a whole (`deno check` only).

### Flashcards: the session queue and the deck home (7 Oct 2026)

`lib/flashcard-session.ts` (pure queue), `lib/flashcard-deck.ts` (what the home says),
`FlashcardDeckHome`, `FlashcardWaiting`. **Built and proved; NOT wired into the panel**: it
needs the migration applied and the review screens (06-09), and a "Start review" that goes
nowhere is a button that lies. The panel's flashcards screen is unchanged apart from screen
02's copy ("Flashcards" / "Make my first cards") when no deck exists.

- **The four counter cases, each mutation-proved (19 mutants caught):** Got it drops; 1 and 10
  min re-enter the queue and the counter HOLDS; 1 and 2 days settle the card and the counter
  DROPS; it never goes up (300 random sequences). Whether a bring-back re-queues is a function
  of its delay alone (`reQueues`), so no caller can decide it differently.
- **The last card brought back for a minute (Sam asked; this is what was chosen).** The counter
  holds at 1 and the session cannot end, so there is a third phase, `waiting`, that is neither a
  card nor done. The screen says **"You're waiting on one card"** (or "N cards") over **"It
  comes back in 0:42."**, under the same "1 card left" header, and **brings the card back by
  itself** when its minute is up (the caller ticks the queue). One quiet button, **"Finish for
  now"**, leaves: nothing is lost, because the rating is already saved with its own due date, so
  the card is simply due again soon. The seconds round up (a part-second still has to be
  waited). **The words are mine, flagged: the design has no frame for this moment.** No spinner,
  no dead screen, no "show it now" (it would let the reader skip the interval they chose).
- **A card whose minute is up comes before the rest of the queue** (it has waited longest).
- **Cleared / date badges** (screen 09) come from the LAST rating of each card this session:
  Got it, or minutes then Got it, is Cleared; a day-scale bring-back shows Tomorrow / In 2 days;
  a card left waiting when the reader finished is `due_soon` (the frame has no badge for it).
- **One component for screens 05, 10 and 11** (`FlashcardDeckHome`): the words are a function of
  the deck summary. 05 shows while the deck has never been studied (derived from no session
  existing, so it needs no flag and cannot stick). The rows ("View all cards in full", "Make new
  cards") are 10 and 11 only. **The next-due wording, the age-based kind line and the waiting
  screen were ruled on 10 Oct: see "Flashcards: four rulings" below. (The 20-card threshold that
  stood here is deleted.)**
- **Icons:** `arrow-right-02` exported from `5995:11455`, replacing the rotated `arrow-left` on
  the History rows, the tool history card and the quiz results rows; the frames draw it in strong
  ink, not soft-400, and the build now matches. Side by side with 5986:9431 and 5986:9674 the deck
  home matches in layout, copy and glyphs. **Still different, known:** the frames' Start review
  button carries a white-to-transparent gradient that is not built (recorded earlier), and Cal
  Sans renders lighter than Figma's.
- **Not proved:** any of it against a real session; the queue has never been driven by a click.

### Flashcards: the review is wired (9-10 Oct 2026)

**The panel's flashcards screen is now one home in four states and the review behind it.**
Sam's real-session check found the returning path still showing the OLD screen
("Generate Flashcards / Get Started", no rows): the first-time copy had been updated in a
separate branch and the deck path fell through to the old component. **There is no longer a
second component to fall through to**: `FlashcardPanel` renders `FlashcardDeckHome` for every
home state (no deck / never studied / cards due / caught up) and imports no `GetStarted`;
`components/FlashcardDeckHome.test.mjs` renders all four and fails if the old words come back
or the panel grows a path of its own (mutation-proved). **No flashcard history card or row was
added back**, and none will be.

- **One home, four states (`deckScreen`):** 02 first (no deck, or an empty one), 05 ready (never
  studied), 10 due, 11 caught up. While a deck's counts load it shows the blob alone, never the
  first-time words (which would tell a reader with a deck that they have none).
- **The review screens 06 / 07 / 08** (`FlashcardReview`), **09 session done** (`FlashcardDone`)
  and **12 all cards** (`FlashcardAllCards`), plus the waiting moment, in `FlashcardPanel`'s
  stages `home | form | review | done | all`. A chip always returns to the home. Matched side by
  side with the frames, light.
- **Data, one round trip each (`app/(app)/actions.ts`):** `getFlashcardDeck` (the counts and
  whether it was ever studied), `startFlashcardReview` (closes any session left open, opens one,
  returns the queue), `rateFlashcard` (calls `rate_flashcard`), `finishFlashcardReview`,
  `listFlashcardDeck`. Nothing in the client decides a due date.
- **Ratings are saved one at a time, in order, in the background** (a rating builds on the one
  before it). **A failed save is never silent**: the review shows "Couldn't save your last
  answer." with Try again, and the session cannot end until the unsaved ratings are saved.
  Mine, flagged, with "Couldn't start your review." and "Couldn't load your cards."
- **The explanation is Grasp's, the evidence is the document's, and the toggle hides only the
  explanation.** The frame draws ONE card under the answer (page chip and a sentence) toggled by
  "Hide Explanation", and the all-cards frame shows that sentence under "Explanation". The data
  has two different things (a verbatim, checked quotation and an unchecked explanation), and
  the product's promise is that the page citation never hides, so the page chip and the quoted
  evidence are always shown and the explanation is plain text beside the toggle.
  **Flagged for Sam: this differs from the frame on purpose, which the standing rule bans
  unless one side moves; the frame should show two things, or say it is one.**
- **DIVERGENCE #28, for the design to move (not yet ruled):** the strip across the review card
  is white 14px text on `orange/500` in the frames (3.16:1, fails AA). Built on `text/on-primary`.
- **Smaller frame differences, noted:** "Done" and "Back" are drawn in soft-400 ink (the
  disabled look) but do something, so they are the ghost button; the all-cards "Source" is
  plain text in the frame and the page chip here (it takes the reader to the page); the
  answer is 14px as drawn.
- **Mine, flagged:** the singular and no-returns sentences of 09's paragraph; the three failure
  notices above. ("In N days" on the all-cards badge beyond 2 is still mine; the deck home's
  next-due sentence is now ruled, below.)
- **Deck data needs the migration.** The panel's returning path calls the RPCs from
  `20261008100000_flashcard_review_state.sql`. **Apply it before this ships**: until then a
  reader with a deck sees "Couldn't load your cards." with Try again (visible, not a silent
  fallback to the old screen).
- **Not proved:** the whole flow against a real session (no credentials here): the style guide
  shows each screen's markup against the frames, and the queue is proved as a pure module.
  Sam's session is the check: Start review, Got it, Bring it back for 1 min and for 1 day,
  the waiting screen, Finish for now, session done, All cards, Review early.

### Flashcards: four rulings, 10 Oct 2026

`20261010100000_flashcard_held_and_overdue.sql` (**written and proved, NOT applied**: Sam runs it in
the SQL Editor and inserts the `schema_migrations` row, as before). It drops and recreates the
three read functions, because two of the rulings change their return shape or their definition of
"due". `FlashcardPanel` parses `oldest_overdue_days` through `parseSummary`, so **apply the
migration before deploying this code** (until then the summary call returns no such column and the
kind line simply never shows; nothing breaks).

- **The next-due sentence (ruled).** Tomorrow -> "tomorrow"; two to six days -> the weekday,
  "on Friday"; seven or more -> "in 9 days"; nothing due at all -> the sentence is dropped, never
  "in 0 days", never "none are due". `whenText`, with the boundaries tested and mutation-proved.
- **The kind line is about AGE, not size (ruled; the 20-card threshold is deleted).** Shown when
  the oldest due card is **3 or more days past its due date**, with no count condition: forty cards
  all due today is someone exactly on schedule, and the line would call that a backlog.
  `flashcard_deck_summary` returns `oldest_overdue_days`; **new cards are not waiting and held
  cards are minutes old, so neither counts** (a new card has no due date, so excluding it is
  structural, and the mutant that "counts" it is equivalent, recorded in the proof).
- **The waiting screen (ruled as built).** No "show it now", header at "1 card left", countdown
  with no spinner, the card returns by itself. **(a)** "Finish for now" is the PRIMARY action, the
  black full-width button, and the countdown is a quiet line. **(b)** A card held on 1 or 10 min
  and left by Finish for now **keeps its minute-scale due time, and is due the moment the deck is
  reopened**: not pushed to tomorrow, not dropped. This needed a change in the database: a card's
  due DATE is on the reader's calendar, so one held at 23:55 has a due date of tomorrow and the date
  rule hid it. A card is now **held** when its stored interval is 10 minutes or less (the ladder's
  shortest rung is a day, so only a bring-back makes one) and a held card is always due, is never
  "tomorrow's" card, and is never the next day Review early pulls. **Proved in PGlite in four time
  zones, including across local midnight: hold a card on 10 min, end the session, reopen, the card
  is due, is in the queue, is not counted as tomorrow, and Review early never offers it.** **(c)**
  Session done counts a held card in "Came back" (it came back, into the queue) and in "Reviewed"
  once: `requeued` is tracked per card, not inferred from how many times it was shown.
  Frame **08b** is being drawn to match these strings; the strings are the source.
- **Proof: 24 mutants all caught** (`npm run prove:flashcards`), plus 9 on the session, deck and
  waiting rules. One mutant ("overdue counts new cards") is equivalent and was removed with a
  note; one survived at first because the midnight case had no Review-early check, now added.
- **WHAT THE PROOF COULD NOT EXERCISE (written down as UNPROVEN, not assumed):**
  00. **THE LARGEST UNTESTED SURFACE IN THE PROJECT: the two Edge Function entry points, `generate-quiz/index.ts`
     and `generate-flashcards/index.ts`. 344 lines differ between them out of about 750 each, and NOTHING
     tests them: no unit test, no runtime here (`deno check` only), no automated coverage of any kind.**
     **UPDATE 27 Oct 2026: covered for these two functions by the glue harness (`npm run test:glue`, mutation-proved 60 of 60;
     see "The Edge Function glue comes under test"), with the limits recorded there: it proves `index.ts` through supabase-js
     and an emulated PostgREST, not PostgREST, the model or the edge runtime.** What follows is the original text, kept so the
     gap stays on record. Every statement that touches Supabase from the glue (the claim, the store, the finish, the cancel, the
     swap, the session delete) was proved only by a person running it. It is larger than the concurrency gap,
     which is why it is first. It was left unmerged for exactly this reason: what cannot be proved is not
     merged.
  00b. **(COVERED 27 Oct 2026 by the same harness; ONE DEFECT FOUND, see "The summary glue".) `generate-summary/index.ts`: 984 lines, was untested, larger than either file above.** It carries the
     `covering` / `finishing` heartbeat (`activities.phase` writes that bump `updated_at`, the thing that stops a false
     stall) and the grouped coverage sweep's wiring, which exist nowhere else. `deno check` is all that touches it.
     Named here (27 Oct 2026) so it is not a surprise later; it is a follow-up to the quiz/flashcards glue harness,
     which it can reuse. `extract-document/index.ts` was in the same state and is covered too (below).
  0. **(COVERED 10 Oct 2026, see "The empty search_path" below; kept here so the gap stays on record.)
     The harness read the deck functions as the SUPERUSER it boots as, which bypasses row-level
     security, so a function that failed for every signed-in reader passed.**
  1. **Concurrency, first.** PGlite has one connection. **Two sessions grading the same card
     (two tabs, two devices) is unproven.** `rate_flashcard` takes `for update` on the card's state
     row before rewriting it, which should make the second rating build on the first's count;
     that is reasoning about Postgres's documented behaviour, not a test. The first rating of a
     card with no state row has no row to lock, so two simultaneous first ratings race on the
     insert (`on conflict do update` keeps it from erroring; which rating's count wins is
     unproven). **A real proof needs a real Postgres, two connections and a deterministic interleave.** It is a
     different surface from the Edge Function glue (the gaps live in `rate_flashcard`, called from the Next server
     actions), so the glue harness does not reach it, and Postgres is deliberately NOT being installed for it
     (Sam, 27 Oct 2026: a new dependency outside the repo that still could not run in `verify`, and there are no
     users, so the gap costs nothing today). A separate piece, for whoever picks it up.
  2. The Edge Function glue as a whole (`deno check` only; no edge runtime here).
  3. The panel against a real session: every screen is matched to its frame on the style guide
     and the queue is a pure module, but no click has driven Start review through to session done.
  4. RLS from a real JWT: the proof sets `request.jwt.claim.sub` and `set role authenticated`,
     which is what PostgREST does, but it is a simulation of it.
  6. **Reviewing early earns the full interval step** (an early success proves less than a due one; a
     daily early reviewer pushes the whole deck far out). Unpriced, not wrong; see "Screen 11b".
  5. The time zone database: PGlite carries one, and the proof uses four zones; a zone with a
     half-hour offset, or a DST change inside a session, is not exercised.
- **Mirroring (Sam's standing rule).** Nothing in this stretch changed `flashcard-run.ts`, so
  nothing needs mirroring into `quiz-run.ts`. Two flashcard-only changes were deliberately NOT
  mirrored: `flashcard-request.ts` dropped its "session in progress" refusal (the quiz keeps its
  attempt lock; Sam ruled it for flashcards only), and `planSwap` / `flashcard-cancel.ts` is
  flashcard-specific (a quiz attempt is deleted by its run's cascade). If `flashcard-run.ts` or
  `quiz-run.ts` changes, change its sibling in the same commit.

### Flashcards: the card turns, and the design sweep, 10 Oct 2026

Sam's rulings after `ef80c90`; built the same day. Frames re-pulled, light and dark:
05 `5992:7624`/`6006:10700`, 06 `5986:8212`/`6006:8679`, 07 `5986:8490`/`6006:8957`, 08
`5986:8786`/`6006:9254`, 08b `6033:3773`/`6042:3815`, 09 `5986:9064`/`6006:9532`, 09b
`6033:4051`/`6042:4093`, 10 `5986:9431`/`6006:9879`, 11 `5986:9674`/`6006:10132`, 12
`5986:9917`/`6006:10385`.

- **The card flips** (`lib/flashcard-flip.ts`, `FlashcardReview`). Show answer turns it over,
  "Show question" turns it back: one card, two faces in one grid cell, each carrying its own
  orange strip. A horizontal turn of 350ms (`FLIP_MS`); under `prefers-reduced-motion` the faces
  cross-fade in 150ms instead (CSS in `globals.css`, the same duration read by the timer through
  `--flip-ms`). **Grading is impossible mid-turn**: `canRate` is true only with the back facing
  and the turn landed, and `rate` refuses otherwise, in the controller and not only in a
  `disabled` attribute. A turn is presentation only: it tells the caller "the answer was shown"
  once, the first time, and nothing else, so five round trips change no state, re-fetch nothing,
  re-order nothing and count as no review. The hidden face is `inert` and `aria-hidden`.
  **"Show question" is mine, flagged** (the old 5 Oct wording; the frames draw no control to
  turn back).
- **Two cards on the back (ruled).** The page chip and the quotation are in the upper card and are
  never hidden; "Hide Explanation" sits directly above the lower card and hides that card alone.
  A checked quotation tied to a page and Grasp's unchecked prose share neither a container nor a
  toggle. The quotation lost its 3px left rule: the frame has none and the card, the quotation
  marks and the page chip carry the distinction.
- **Proof.** 9 mutants of the flip module and the component, all caught (two survived at first and
  were the proof's fault: a test that sliced by the text being mutated, and none that asserted every
  rating goes through the guard). Driven in a real browser: the buttons are disabled in the first
  frame after Show answer and enabled once it lands, the turn is a real `rotateY`, reduced motion is
  an opacity fade with no transform.
- **Frames 08b and 09b exist now and are built.** 08b: the card shell with the title in the strip,
  the front-face illustration and "It comes back in 0:42." as the body, Finish for now below.
  09b ("later than tomorrow"): when nothing is due tomorrow but cards come back later, the
  paragraph reads "Six come back on Friday — open the deck then and they will be waiting." and the
  tile reads "Due Friday" (`laterDue`, the next-due wording ruling applied; "Due in 9 days" from
  seven). **The 09b frame draws "Friday" on a card badge beside "In 2 days" on another, which one rule
  cannot produce; the badges are unchanged (Tomorrow / In 2 days).**
- **Screen 12 as ruled:** "Source" is plain text (still scrolls to the page), "Back" stays in
  `text/soft-400` (`Button` variant `ghostSoft`, deliberately unlike 09's Done, which is the enabled
  ghost). **Frame `5986:9917` currently draws something else**: every field in a white box with a red
  required asterisk, Source as a drop-down with a chevron, and "Key concept" again. That reads as an
  editable form, which contradicts read-only, and is not what an earlier pull of the same node drew
  or what Sam described, so it was NOT built. Sam to say which is the frame of record.
- **Surfaces now follow the frames.** The card body, the deck-home rows, 09's tile well and card
  rows, and 12's cards are `bg/soft-200` (`#f7f7f7` / `#202427`), as the frames bind them; they were
  `bg/weak-50`, which is `#101010` in dark and put every one of them darker than its page where the
  frame draws them lighter. Measured off the frames' pixels, not by eye.
- **Frame differences left, each with an owner (Sam):**
  1. **The strip's fill is a raw `#fa5d19` in both themes** in the frames, bound to no variable. The
     token (`fill/primary`) is `#ff8447` in dark, so the dark strip in the build is lighter than the
     dark frame. The build follows the token; the design should bind the strip.
  2. **07's lower (explanation) card in dark is `#202427`, the body's own colour (no fill), where
     light draws it white.** One token cannot do both; the build uses `bg/white-0` (`#18181b` in dark).
  3. "Hide Explanation" is drawn 12/16 medium at 37px; the build matches it, but `Compact Button`
     (`5986:9362`) is still not exported, so it is a local class set.
  4. The Start review button's gradient overlay and Cal Sans's weight in headlines are the known
     font and overlay differences, unchanged.

### The empty search_path: a green suite and a dead screen (10 Oct 2026)

A real session found what 527 tests, 24 SQL mutants and a full dark pass did not: opening a deck
returned "Couldn't load your cards." (HTTP 200, body `{"ok":false,"error":"relation \"activities\"
does not exist"}`). Not a missing table or migration: all 21 applied, the five functions present.

- **Cause, corrected.** The five flashcard functions were NOT the unqualified ones: every table
  reference in them is already `public.`-qualified (re-read, line by line, in both migrations).
  The unqualified name was one call away, in `owns_activity()` (20260922090100), the helper the
  RLS policies call. The read functions carry `set search_path = ''`, select from
  `public.flashcards`, which fires that table's policy, which calls `owns_activity()` INSIDE the
  empty path; a SQL function body is re-resolved at call time, so `from activities` found nothing.
- **Fix: `20261011100000_qualify_owns_activity.sql`**, `public.activities` and nothing else; same
  signature, no data touched, `search_path` loosened nowhere. Apply it in the SQL Editor and insert
  the `schema_migrations` row (`version '20261011100000'`, `name 'qualify_owns_activity'`). It is
  shared, so it also repairs the policies on summaries, quizzes and quiz tables, which would fail
  the same way if ever read from a function with an empty path.
- **Why the proof was green: the gap was the harness, not the code.** The harness created the
  functions exactly as production does (the migrations, verbatim), but its date and queue scenarios
  called them after `reset role`, as the superuser. A superuser bypasses RLS, so the policy, the
  helper and the bug were never reached. A clean repro with the same setup as `authenticated`
  fails with the production error.
- **Now:** a `reader()` helper runs every call of the read functions as the signed-in reader (role
  `authenticated`, JWT claim set, as PostgREST does), role switched back for setup writes only; two
  explicit checks (`owns_activity` resolves under `set search_path = ''`; the reader loads the
  summary through RLS). **The proof was proved:** "the fix migration absent" (production as it was)
  and "owns_activity unqualified again" both go RED (they crash with the production error, which is a
  catch). 26 mutants caught, none surviving.
- **Audit of the other migrations (reported, NOT fixed beyond `owns_activity`).** Functions that name
  tables unqualified: `refuse_attempt_while_generating()` and `refuse_run_while_attempt_in_progress()`
  (plpgsql triggers, several revisions, `activities`, `quiz_attempts`, `flashcard_sessions`). They run
  under the CALLER's path, so they work today (the Edge Function and PostgREST use the normal path) and
  would fail only if fired from inside a function with an empty path; `rate_flashcard` is such a
  function but writes tables that carry no such trigger. LATENT, unhit. `set_updated_at` has no table
  reference; `handle_new_user` is qualified; every policy that calls a function calls `owns_activity`.
  No other function sets `search_path`. Qualifying the triggers is Sam's call.
- **Rule:** reads that production makes as a reader are proved as a reader. Anything that sets
  `search_path = ''` is a promise that everything it can reach is qualified, including policy helpers
  and triggers, and only a call through RLS tests it.

### First time seen working, and the standing rule it bought (10 Oct 2026)

**The flashcard review was run in a real session by a person and it works** (Sam, verified at
`b0a2a24`, after applying `20261011100000`): deck home, Start review, the flip, grading, a 1 min
bring-back, the waiting screen, Finish for now, session done, and the deck reopened after a reload.
It is the first time any part of this product has been seen working by a human; every earlier report
of the flashcards said "nothing run in a real session". Still unseen: All cards, Review early, and
the dark theme in a session.

- **STANDING RULE (Sam): every database proof runs as the signed-in reader.** `reader()` in
  `supabase/diagnostics/prove-flashcard-review.mjs` is the default path (role `authenticated`, the
  JWT claim set, as PostgREST does). `reset role` is banned unless the test's whole purpose is
  superuser behaviour, and each use carries a comment saying why. A proof that runs as superuser
  proves nothing about what a reader sees: superuser bypasses RLS, which is exactly where the
  `owns_activity` defect lived. In the harness `root()` is setup only (seeding, moving a due date,
  closing a session as the service role would) and the replace path is the Edge Function by design;
  the assertions that read `flashcard_card_state` and `flashcard_ratings` now go through the reader.
- **General shape, it will recur: RLS helpers are re-resolved on every call, so an empty
  `search_path` anywhere in a chain makes every unqualified name in that chain a runtime error.**
- **The two lock triggers are qualified (Sam's ruling),** `20261011110000_qualify_trigger_functions.sql`,
  its own migration so it reverts alone: `refuse_attempt_while_generating()` and
  `refuse_run_while_attempt_in_progress()`, `public.` on every table reference, bodies otherwise
  identical (diffed against the versions in force), no data touched. Apply in the SQL Editor and insert
  the `schema_migrations` row (`version '20261011110000'`, `name 'qualify_trigger_functions'`). Proved
  through `reader()`: fixture functions with an empty `search_path` fire each trigger (session insert,
  quiz-attempt insert, run start with an open attempt, a session refused while a run is going); the
  trigger migration absent and three single-name un-qualifications each turn the harness red. 30
  mutants caught, none surviving. (The "run lock for sessions kept" mutant needed re-pointing at both
  redefinitions of the run-lock function, or it survived: the proof's fault, fixed.)
- **Not built, logged for later (Sam): capture the section heading at generation time so a citation can
  read "Outputs, outcomes and impact · p 1".** "Key concept" on frame 12 stays unbuilt (nothing writes
  it and it duplicates Source); Sam has not yet ruled on removing it from the frame.

### Screen 12 as ruled, and one badge ladder (10 Oct 2026)

- **12 is read-only.** Frame `5986:9917` / `6006:10385` (re-pulled after Sam stripped the edit signals):
  every value sits in a white block (`bg/white-0`, no stroke) on the `bg/soft-200` card, no asterisks, no
  drop-down chevron. **Source is plain text in its block and still scrolls the document to the page.**
  **Back is `ghostSoft`, grey, 196px wide as drawn**, unlike 09's Done, on a ground that runs under the
  row to the panel's bottom edge (the panel pads 16px, 24px from `xl`, so the footer takes the same
  negative margins and padding; a background on the row alone would leave the gap showing).
- **Reveal on tap.** A row shows its question, its page and its state; the response and the explanation
  sit behind the card's own "Show answer" (the same verb as the review card), per card, nothing remembered
  between visits. Rejected, for the record: hiding answers only for cards that are due, which makes the
  screen change with the date and breaks "every card in this deck, in full". **"Hide answer" is mine,
  flagged** (the frames draw only "Show answer"), and the button is the ghost, not the black primary, so
  a deck of twenty is not a wall of black buttons: Sam to say if it should be the primary.
- **"Key concept" is REMOVED from the frame in both themes (Sam, 10 Oct 2026). Screen 12 has four
  fields: Question, Response, Explanation, Source.** The build has exactly those four (a test fails if a
  fifth appears). The section-heading idea is a future piece and will change what Source SAYS, not bring
  a fifth row back.
- **One wording ladder, tomorrow / on Friday (2 to 6 days) / in 9 days (7+), everywhere:** the deck home's
  sentence, session done's sentence (`laterDue`), 09's card badges (`outcomeBadge(o, today)`: Tomorrow,
  then the weekday) and 12's badge (`cardStateLabel`: "Due tomorrow", "Due Friday", "Due in 9 days").
  12's badge is the card's REAL next due date, recalculated from `dueAt` each time it is drawn, never a
  stored label: a card reviewed this morning is due tomorrow, "Due today" only ever appears on a card
  genuinely waiting, and the one badge that stays a word is "Not seen yet". The same card can no longer
  say "Friday" in one place and "In 2 days" in another (a test pins it across the four surfaces).
  `today` is the reader's date at the time the panel mounted: a deck left open across midnight keeps
  yesterday's badges until it is reopened.
- **Proved:** 8 mutants of the reveal gate, Back's grey, the footer ground, Source's jump and the ladder's
  edges, all caught; driven in a real browser (closed: no answer text on the page; one tap opens that card
  only; the second tap hides it). Dark side by side with `6006:10385`: surfaces measure the same.

### The badge speaks only when it has something to say, the ladder's bottom, the clock (10 Oct 2026)

From Sam's real session of All cards. Built the same day.

- **12's badge: four cases and no others** (`cardStateLabel(c, now, tz)`): never reviewed "Not seen yet"; due right now "Due today"; brought back and not yet returned the
  real wait on the ladder ("Due in 10 minutes", "Due later today", "Due tomorrow", "Due Friday", "Due in
  9 days"); **cleared with nothing waiting: NO BADGE.** It reports what the READER ASKED FOR, not what the
  scheduler decided: a cleared card due Tuesday shows nothing, a card the reader sent to "2 days" shows
  Tuesday. **That asymmetry is intended; do not "fix" it into consistency.** "Brought back" is the last
  rating (next bullet); "due" is the reader's calendar, as the deck home counts it.
- **The ladder has a bottom** (`whenFrom`, `lib/flashcard-deck.ts`): under an hour "in 10 minutes" (real
  minutes, rounded, never "in 0 minutes"), later today "later today", then `whenText` (tomorrow / on Friday
  / in 9 days). Minutes win over the calendar (23:50 to 00:20 is "in 30 minutes"); from an hour up the
  reader's calendar decides, so an hour and a half across midnight is "tomorrow". Tested at 1, 59, 60 and
  61 minutes and across local midnight in UTC, Lagos and Los Angeles. It is the one wording on all four
  surfaces: the deck home and session-done sentences (date rungs, held cards excluded), 09's badges
  (`outcomeBadge(o, now, tz)`: a card left waiting shows its real wait, because a session now records WHEN
  each card was rated and `due_soon` carries `readyAt`) and 12's badges.
- **The reader's clock, no timer** (`lib/reader-clock.ts`, `useReaderClock`): the instant and calendar
  date are recomputed on `visibilitychange` (only when the page is visible) and window `focus`. Proved
  twice: the controller (mount, pass midnight, nothing moves on its own, return to the tab, the badges
  move by one day) and in a real browser against the style guide's live block with Playwright's clock:
  `["Due Monday","Due in 8 days","Due in 10 minutes"]` stays put after +24h until the event, then
  `["Due tomorrow","Due in 7 days","Due today"]`. The deck-home data is keyed by the date too, so a new
  day refetches the counts. 13 mutants of the clock, the ladder and the badge rules, all caught (one
  survived at first: nothing tested "in 0 minutes", now a test).
- **"Show answer" is an outlined button** (`Button` variant `outline`): no fill, a 1px stroke bound to
  `fill/primary` (ORANGE, Sam's ruling, 10 Oct 2026), radius 12, label `text/strong-950`. **This is the one
  place orange appears as an outline, and why:** on 12 the read-only blocks carry no stroke, so a stroke
  means "pressable", and to do that job it has to clear 3:1. The label stays dark; making it orange too
  would make twenty rows shout, so the outline alone carries it. Ghost, not the black primary: a primary
  says "do this next" and a read-only list has no next thing. **Measured:** the greys failed
  (`stroke/soft-200` on the `bg/soft-200` card 1.04:1 light and 1.18:1 dark, `stroke/sub-300` 1.46:1 and
  2.19:1); `fill/primary` on the card is **2.95:1 in light** (3.16:1 on the page) and 6.44:1 in dark. So
  in light, on the grey card, it sits a hair under the 3:1 line the ruling quoted ("about 3.1:1"): the
  figure holds on the white page and not on the card the button sits on. Recorded, not hidden.
  **RULED (Sam, 10 Oct 2026): keep it at 2.95:1, do not chase the last 0.05.** The boundary is not the only
  thing identifying the control (it has a label, a pill shape and a position), and 3:1 is strictest when the
  boundary alone carries the job. Closing the gap would mean a hand-tuned colour outside the token or moving
  the button onto the white block, neither worth a rounding error. **If a proper interactive-stroke token is
  ever added, this is the first place it goes.**
- **"Brought back" is read from the card's LAST RATING, never from `reps === 0` (Sam's ruling).** `reps`
  drives the intervals and the badge reports intent; they agree today only by the coincidence of the reset
  rule, and a scheduling change would silently rewrite what the screen says with no test watching the
  link. `cardStateLabel` takes `lastRating` (`"got_it" | "bring_back" | null`, from the event log
  `flashcard_ratings` through `listFlashcardDeck`, newest by `rated_at` via `lastRatings`) and does not
  read `reps` at all; a test pins them apart (reps 0 with a Got it shows no badge; a bring-back shows its
  wait whatever reps holds) and a mutant that reads `reps === 0` turns it red. A card with a due date and
  no rating on record claims no bring-back. The rating log is read in a second server-side query (the log
  grows with every review; a view or a column on the state row is the move if that shows as slow). **Not
  proved against PostgREST** (the `.in("card_id", ids)` read of `flashcard_ratings`): it needs a session.
  **Left alone for now (Sam): no users and no volume, so optimising would be guessing. The fix, written down
  so it is a short job later:** a `last_rating` column on `flashcard_card_state` (`'got_it' | 'bring_back'`),
  written by `rate_flashcard` in the same statement that writes the rest of the state, read with the state
  in the one query `listFlashcardDeck` already makes, which removes the second query and `lastRatings`
  entirely (a backfill from the newest `flashcard_ratings` row per card for any existing state). **A second
  reason it is the better shape: two separate reads can disagree.** If a rating lands between the card read
  and the log read, one badge shows stale for a render; it self-corrects on reload and nobody will see it at
  this scale, but one row cannot disagree with itself.
- **What a person has verified:** Review early is VERIFIED (Sam ran it in a real session: it starts a
  review from the caught-up state, as intended). Dark was seen once and is provisionally fine, **not yet
  properly reviewed**; Sam has a closer pass to come.

### Screen 11b: "All caught up" has two faces (10 Oct 2026)

Frame `11b` (dark `6071:4062`; the light frame was not found by id from here, so light is checked by
tokens and the dark comparison only), drawn at the slot after 11.

- **There is no state where a deck has cards and nothing scheduled:** Got it does not finish a card, it
  pushes it further out, so "I have cleared everything" is a deck whose next card is a long way off, and
  a screen built for "cleared, nothing scheduled" would never appear. **The real variable is how far away
  the next card is.** One component, two shapes, driven by the real next-due date (`deckFar`), threshold
  **seven days** (`FAR_AFTER_DAYS`): within the week is screen 11, unchanged, with Review early as the
  PRIMARY action; a week or more away is 11b, "Nothing comes back for three weeks \u2014 you\u2019ve worked
  through everything this document gave you." (`farLine`), with **NO PRIMARY ACTION AT ALL**: Review early
  drops to the outlined treatment the rating chips use (the grey stroke, `ghost`; not the orange outline,
  which is 12's "Show answer" only) and the two rows carry the rest.
- **Why no primary:** the only other action the screen could promote is Make new cards, which REPLACES the
  deck. Promoting a destructive action to hero status on a screen whose whole message is "there is nothing
  to do" is backwards. When nothing needs doing the screen says so and offers nothing; it does not
  manufacture a reason to press something. A test fails if anything on 11b is the black primary.
- **How long, in words (`farSpan`), RULED (Sam, 10 Oct 2026): one rounding rule, no bands, so there are no
  gaps to test.** 7 to 24 days round to the nearest week ("a week", "two weeks", "three weeks"); 25 days
  onward round to the nearest month ("a month", "two months", ...; a month is 30 days); 11 months on is "a
  year". Nobody counts past about three weeks before switching to months: a deck back in eight weeks reads
  as "two months" to every reader. So 9 days is "a week", 20 is "three weeks", 26 is "a month", 50 is "two
  months". Tested at 24 and 25 and at 10 and 11 months; the mutants of both boundaries, the two roundings
  and the plural are all caught.
- **WHY THE BADGE AND THE SCREEN DISAGREE, WRITTEN DOWN BECAUSE IT LOOKS LIKE AN INCONSISTENCY AND SOMEONE
  WILL TRY TO FIX IT.** A card's badge says "Due in 9 days"; the caught-up screen says "Nothing comes back
  for a week". Same card, two phrasings, both right. The badge answers a question about ONE card and is
  exact. The screen summarises a WHOLE DECK and is approximate, because nobody planning their week needs
  the ninth day. The deck home's old "in 9 days" sentence is gone because seven days or more is 11b; that
  exact wording lives on session done's sentence and the badges. **Do not flatten them into one wording.**
- **Proved:** boundaries at 6 and 7 days, only the caught-up screen has a far shape, the scale, and the two
  buttons; 6 mutants (threshold, strictness, any-screen, always/never primary, wording) all caught.

**LOGGED, NOT TO BE BUILT (Sam, 10 Oct 2026):**
- **Adding to a deck.** Generating stays replace-only. "More cards about this document" needs a duplicate
  filter and a way to know which parts of the source are already covered. Its own piece, properly specced.
- **Reviewing early has an unpriced scheduling cost** (UNPROVED, added to the unproved list): remembering a
  card you saw yesterday proves less than remembering one you last saw a week ago, so an early success
  should earn a smaller step than a due one. Today it earns the FULL step, so someone who reviews early
  daily pushes their whole deck into the far future and stops seeing cards they do not know. Not broken,
  not urgent; written here so it is not rediscovered as a bug in three months.

**Figma housekeeping (Sam):** the dark Flashcards section lost eleven canvas notes and they were rewritten
from the spec. The note above 12 says the frame still draws every card open while the build keeps answers
behind "Show answer"; the redraw is parked deliberately. Keep building the closed state.

### The run merge (10 Oct 2026)

One run pipeline, because a generation run is the same job whatever it produces: ask the model slice by
slice, halve a batch that truncates, sweep slots that came back empty, hand the rest to a fresh worker when
time is up, stop at once on a cancel, write what validated as it validates, decide the final state from
counts. Two commits (`5b3a20e` extracts, `b7a194e` deletes the duplicates), each reverts alone.

- **The shape: composition, not a kind switch.** `run-core.ts` takes an ADAPTER (`RunVocab`) with ten
  inputs: the function name and the nouns for a log line (`fn`, `item`, `Items`), `prompt`, `retryNote`,
  `renderSlots`, `resolve` (so the quiz's seed stays inside the quiz's own `resolve`), `itemOf`, `auditRow`
  (the tool's own columns on a rejection row) and `finishState`. Nothing in the core asks which tool it is
  serving. **A kind flag asks WHAT IT IS and branches on the answer; a list of inputs the caller supplies is
  composition. Hold both ideas apart: composition is fine, branching on identity is not.** If the core ever
  needs `if (kind === ...)`, STOP and report it: that is two different things wearing one coat, and two
  honest files beat one dishonest abstraction. The same goes for `cancel-core.ts`, which uses neutral field
  names (`runIds`, `liveItemCount`, `deleteRunIds`) that each shim renames.
- **THE SHIMS STAY THIN: vocabulary adaptation and nothing else.** If a shim ever grows a decision, that
  decision belongs in the core (every tool needs it) or in the tool (only this one does), never in the
  adapter. The shims exist so the ~1,900 lines of existing tests run UNCHANGED, which is the proof: a test
  edited to make a refactor pass has stopped being a test.
- **Not merged, on purpose, with the reasons.** `quiz-request.ts` / `flashcard-request.ts`: the
  duplication is small and stable, and these files are where the tools diverge on POLICY (the quiz refuses
  while an attempt is open; flashcards deliberately do not, ruled 8 Oct), so two files keep that divergence
  visible. A guard pipeline the caller supplies would have been legitimate composition, but it is more
  machinery than the duplication it removes. `index.ts` glue: 344 differing lines of about 750, and it
  cannot be proved here (see the unproved list), so it is not merged.
- **Preserved deliberately:** flashcards store `model_reason` and NEVER log it (the model's words may quote
  the reader's document); the comment sits in `flashcard-run.ts` where `auditRow` supplies it, so nobody
  removes it as dead weight. `planSwap` and the session delete are flashcard-only and stay in
  `flashcard-cancel.ts`. The quiz keeps its attempt lock, in `quiz-request.ts`.
- **The proof, and what it found.** (1) Every existing test passes UNCHANGED (553). (2) A DIFFERENTIAL TEST
  (`run-core.diff.test.mjs`, `cancel-core.diff.test.mjs`) runs the merged loop and planner, through each
  shim, against FROZEN byte-for-byte snapshots of the old files (`_shared/pre-merge/`, never imported by the
  product, never edited) on the same inputs and demands identical traces: every call's prompt, the phases,
  progress, saves, batch records, rejection rows, final state, handovers, cancel checks and every log line:
  164 loop scenarios (21 hand-made and 60 random per tool, reaching every ending) and 6,917 cancel/failure
  plans. **It STAYS after the merge, not just during it.** It CAUGHT A WRONG CLAIM OF MINE before anything
  shipped: I had classed `finishState` as byte-identical in the two tools, from a diff whose range ended at
  the signature's own `}`; its stored error codes differ (`questions_not_written` / `no_valid_questions` vs
  `cards_not_written` / `no_valid_cards`), so `finishState` is now an adapter input, not shared. (3) **Gap
  report: 26 mutants of the shared loop and 8 of the planner, each required to turn red for BOTH tools
  independently; a mutant caught by one tool's suite only is a reported gap, not a pass.** Result: none
  caught by one tool alone, but THREE survived both tools' suites before the merge ("a refused sweep call
  keeps asking", "the sweep ignores the budget", "an item the database ignored is not counted as rejected in
  the batch record"). They are gaps in the proof the merge exposed, not caused; `run-core.test.mjs` now pins
  each for both tools, and all 26 are red for both.
- **Moved out of `quiz.ts`:** `IN_FLIGHT_BASE`, `inFlightPosition`, `planPositions`, `replyShape`,
  `rejectedBy` now live in `run-support.ts` and are re-exported from `quiz.ts` and `flashcards.ts` under their
  old names so nothing that imported them changed. `RunCancelled` has one definition. The stale comment
  naming `_shared/set.ts` is fixed.

### Finishing a generation lands on the result; the quiz Title is gone (10 Oct 2026)

From Sam's live run of both functions after the merge (flashcards clean, the quiz generated).

- **Two rules, side by side, and each stays as written. Do not "fix" one into the other** (also in
  `PANEL-UI.md`): **a chip tapped is NAVIGATION and opens that tool's level 2, always, even when a finished
  result exists; a generation that completes is not navigation, it is the end of an action the reader started
  and sat through, and it lands on the RESULT.** The quiz had run them together and landed on History with the
  new quiz in a list. `QuizPanel` now sets its mode to `take` when a watched run completes (the flashcards
  already landed on the deck, and the summary lands on its result because Get Started opens it as it writes).
  A short `opening` screen (nothing, no new copy) covers the moment before the new quiz's questions arrive so
  the setup form never flashes; it gives up after 8 seconds and the form is the fallback. **A cancel is not a
  completion and still returns to History with the older result intact** (verified in a real session).
  `components/QuizPanel.landing.test.mjs` pins all four (completion, no flash, chips untouched, cancel
  unchanged) and two mutants of it are caught; the click-through is a person's.
- **The quiz setup form has no Title field** (all four frames, both themes): Topics, How Many Questions?,
  Question type, Question level, Generate Quiz. A quiz is named like a deck, `deckName(scope label, today)`:
  "This document \u00b7 12 Oct". **Not "no migration, column nullable" as briefed: `quizzes.title` is
  `NOT NULL` and `generate-quiz` refuses a request without one (400 "Missing title", pinned by
  `quiz-request.test.mjs`), so the panel DERIVES the name and still sends it.** The column stays populated, no
  migration, no server change, nothing redeployed; the form just stops asking. Same-day quizzes of one scope
  share a name (a deck adds " (2)"; the quiz panel does not know the live quiz's title); if Sam wants the
  suffix or the source's own title instead of the scope, it is a one-line change. Three tests that asserted
  the typed title were changed on purpose (the gate is now count and capacity only).

### The old result flashed after a generation: identity, not presence (10 Oct 2026)

Sam saw about two seconds of the PREVIOUS quiz's result (old questions, old score) before the new quiz
appeared. Confirmed, not assumed: the screen picker asked `mode === "take" && canTake` FIRST, and `canTake`
was "there are questions and the row is ready". After a generation the old quiz's questions are still in
`take` until the server's refresh delivers the new ones, so presence was already true and the result view
rendered whatever was loaded. The `opening` gate I added never got its turn. Nothing was wrong in the
database; it was a render of stale state.

- **The fix is where the question is asked, once:** `canTake` now requires `takeIsCurrent(take,
  row.liveRunId)` (`lib/quiz-take.ts`): the loaded quiz's run id must be the one the activity points at. It
  gates the taking screen, the results view and the start screen's continue. A null pointer means unknown,
  not a mismatch. Pinned by `QuizPanel.landing.test.mjs` (the pure function, and that `canTake` is never a
  bare presence check); four mutants (presence only, wrong argument, no identity in the function, null treated
  as a mismatch) all red. The click-through is a person's.
- **THE GENERAL SHAPE, because it will come back (the summary panel and anywhere a result screen is reused
  across generations): "is there something?" is the wrong question when the real one is "is it the RIGHT
  something?".** Something is always present. This is the same class of bug as the gate that let the setup
  form flash: both asked about presence. A result screen reused across generations has to be keyed to the
  identity of what it shows. (The summary today blanks its state when a new run starts, and the flashcards
  deck is keyed by the live run id, so neither shows this; a new reuse must not assume that.)

### The quiz opening state, the quiz's name, and two rules made sharp (10 Oct 2026)

- **The opening state NEVER falls through to the setup form** (Sam). If the new quiz's questions have not
  arrived, the quiz still EXISTS, and a Generate Quiz button under the reader's thumb would replace what they
  just made: a slow load must not end with the reader destroying their own work. `isOpening` (`lib/quiz-take.ts`)
  is derived from what is true (a quiz is being opened, a readable quiz exists, its questions are not loaded),
  not from a timer; the 8-second wait only changes what the screen SAYS: "Still loading" with Try again
  (`QUIZ_OPENING_COPY`), which re-asks the server and never routes to the form. Pinned: the state is
  tested ahead of the open-attempt and setup branches of the screen chain, and no route from the opening
  screen to Generate exists. (A reader who deliberately chooses to replace a quiz is `mode: "new"`, which is
  theirs and unaffected.)
- **A quiz is named after the SOURCE'S own title and the date, with no suffix** (`quizName`): "Measuring
  Social Impact: A Practical Guide \u00b7 12 Oct"; only a quiz scoped to something narrower than the whole source
  takes the scope's label. Same-day collisions cannot happen: only the latest quiz per source is kept, so the
  second replaces the first and there is never a pair to tell apart; a "(2)" would be a number shown to solve a
  problem the reader does not have. (The flashcard deck still uses `deckName`'s suffix; the same reasoning
  applies to it and the suffix there is Sam's to retire.) `shortDate` moved to `generation-setup.ts`.
- **`items_rejected` is two measures under one name** (accepted, with the caveat made visible where the figure
  is read, not only in a test): items our own validation checks rejected PLUS validated items the database did
  not store. A rise can mean the model is writing worse items or the database is losing writes. Said in
  `run-core.ts` where it is computed, in `supabase/diagnostics/last-summary.sql`, and on the column itself
  (`20261012100000_items_rejected_comment.sql`, comment only: apply it in the SQL Editor and insert the
  `schema_migrations` row, version `20261012100000`, name `items_rejected_comment`; nothing else changes). **Four applied migrations
  carry a version that runs ahead of the day it was written: `20261008100000` (written 7 Oct), `20261011100000` and
  `20261011110000` (written 10 Oct) and `20261012100000` (written 10 Oct). Each is applied and recorded in
  `schema_migrations` under that number, so all four keep their numbers on purpose; renaming a file would desync it
  from the database record. The comments inside the files are left alone.**
- **The test rule, stated precisely so it stays sharp: never edit a test to make a REFACTOR pass.** A refactor
  whose tests need editing has changed behaviour and is hiding it. Editing a test because the behaviour was
  CHANGED ON PURPOSE is a different thing: the Title field was removed deliberately, so the tests that asserted
  the old behaviour changed with it. **A behaviour change carrying its tests is fine; a refactor carrying its
  tests is not.**
- `PANEL-UI.md`, `FLASHCARDS-UI.md` and `SUMMARY-UI.md` are committed (`ac44df4`). **`QUIZ-UI.md` is the quiz
  spec**: every built quiz screen, its frames (light and dark), the copy gaps and the open questions. The rulings
  that decide differences still live in this file and are cited from it.

### Why the deck's "(2)" suffix exists, and the answer (10 Oct 2026)

Sam's question, asked before removing it: **during a replace, does the new deck row exist at the same time as
the old one?** **YES.** `generate-flashcards` inserts the new `flashcard_sets` row at the START of the run
(the claim), beside the live one, and prunes the old only when the new one finishes (swap on success), so two
decks of one source coexist for the whole generation (tens of seconds, or a retry). The "only the latest is
kept" argument holds once the swap lands, not during the run.

**But the suffix is not load-bearing, and it is NOT protecting anything functional.** A set is found by its
`run_id` or the activity's live pointer, never by title; `flashcard_sets.title` has no unique constraint or
index; nothing queries by it; and the deck's title is never displayed (it is only carried, as `liveTitle`, so
the NEXT deck's name can differ from it). What the suffix does is keep the two coexisting rows' names apart,
which no code or reader needs. Pinned by `lib/flashcard-title.test.mjs` (the coexistence, no key on the title, no
lookup by title, never shown): a unique constraint on the title, a lookup by it, or a screen that shows it
turns a test red, and THEN the suffix becomes load-bearing and must stay.

- **RULED (Sam, 10 Oct 2026): THE SUFFIX STAYS.** The quiz's Title was a field a person had to fill in before
  they could get anything at all, so removing it bought something. The deck suffix costs two characters in a
  string nobody sees, so removing it buys nothing, and it guards a state that is real today: two deck rows with
  the same source and date exist together for the ENTIRE length of every generation. The only reason that is
  harmless is that no screen shows a deck title, which is a fact about today's UI and not about the data, and UIs
  grow screens. **The rule: remove a guard when removing it buys something. This one is free to keep and the
  condition it guards is live.**
- **THE REAL POINT: the suffix is a symptom, not the thing.** It exists because a replace creates the new deck
  BESIDE the old one and prunes at the end. That overlap window is the actual design decision. **The suffix can go
  when the replace stops creating both rows at once, and not before.** If anyone wants it gone, the fix is to close
  the overlap, not to delete the guard and hope no screen ever lists decks.
- **What the test cannot catch:** a new screen that displays deck titles. No test fails that day; the suffix is
  what keeps it from mattering. (`lib/flashcard-title.test.mjs` says so in its header.)

### The Edge Function glue comes under test: the plan (27 Oct 2026)

`generate-quiz/index.ts` (788 lines) and `generate-flashcards/index.ts` (748) are the largest untested surface in
the project: 344 lines differ, `deno check` is all that touches them, and a failure in them is found by a reader.
Sam's rulings on the plan:

- **Approach: fake at the HTTP boundary, the REAL `index.ts` unmodified, PGlite behind it.** The outside world
  of the glue is only HTTP (Anthropic, PostgREST through supabase-js, the self-invoke handover), so
  `globalThis.fetch` is replaced: Anthropic goes to a scripted fake, Supabase to a small in-process PostgREST
  SUBSET over PGlite loaded with the real migrations (real triggers, unique indexes, RLS and swap SQL), and the
  handover loops back into the captured `Deno.serve` handler. The emulator authenticates as PostgREST does (user
  JWT becomes role `authenticated` plus the `sub` claim), so ownership is checked AS THE READER, per the standing
  rule. **Rejected:** injecting fake clients (restructures two 750-line files, needs a differential proof, and
  tests a hand-written fake builder), and a real local Postgres/Supabase (not installed, cannot run in `verify`).
  Because `index.ts` is not restructured there is no restructuring commit and no differential test.
- **THE LIMIT, stated as accepted:** this proves `index.ts` through supabase-js, through the emulator's reading
  of the request, into real SQL. **It does not prove PostgREST.** The `or=(status.not.in…)` claim filter stays on
  the unproved list. Unsupported syntax FAILS LOUDLY; it is never guessed.
- **The emulator has its own proof (Sam's addition).** A PostgREST subset is load-bearing the moment it exists: a bug
  in it is a false green or a false red in every test that runs through it. So each filter shape the glue uses
  (`eq`, `in`, `is`, `neq`, `or`, and the ordering, limit, count and upsert shapes) has a small test of the
  TRANSLATOR: given this request, the SQL it means. Not a test of the glue.
- **Runner: `deno test`, spike first.** Deno, PGlite and supabase-js must round-trip before anything is built on
  them. **If the spike fails it is reported, and the Node-loader fallback is NOT taken by default** (further from
  production; a trade to make deliberately).
- **Scope: quiz and flashcards only.** `generate-summary` (984 lines) and `extract-document` are on the unproved
  list as a follow-up. **Categories covered:** a request that starts a run (auth, ownership through RLS, source not
  ready, capacity with zero model calls, `would_replace`, `already_running` writing no run row and making no model
  call, `attempt_in_progress`, the happy path to `ready`); the claim and the swap (first claim, stalled versus fresh,
  the lost-insert `23505`, the trigger refusal `55000` as 409, prune on success, restore on a failed replacement,
  flashcards: a replacement deletes open sessions and a resume must not); cancel (not running, mid-run, the late
  reply discarded, losing to a finish); failure (no API key, Claude 401/429/overloaded/5xx, an unparseable reply,
  `release()` after a forced insert failure); the heartbeat and the handover. Every scenario's detail lives in the
  test file and its names, where it stays true by construction. **Every test is proved red by mutating the real
  `index.ts` (copy aside, mutate, run, restore) for BOTH functions independently; a mutant caught by one only is a
  reported gap.**
- **Not covered, and why:** the real model's output; real PostgREST semantics (above); the edge runtime itself
  (wall-clock and CPU limits, `waitUntil` lifetime, cold boot, gateway JWT verification, the real CORS preflight).
- **The two concurrency gaps are NOT reachable by this harness**, and are kept on the unproved list (see "WHAT THE
  PROOF COULD NOT EXERCISE") with what a real proof needs. Of the glue's own races it can test the HANDLING of a lost
  claim insert (by inserting the loser's row between the check and the claim), not the race.

**BUILT (27 Oct 2026).** `npm run test:glue` (`deno test`, in `verify`), files in `supabase/functions/_testing/`:
`postgrest.ts` (the translator), `postgrest.test.ts` (20 tests of the translator alone), `harness.ts` (PGlite with the real
migrations, the fetch router, the fake Claude, `Deno.serve` capture) and `glue.test.ts` (86 scenarios, one table run for both
functions, plus quiz-only and flashcards-only blocks). **The spike passed** (Deno 2.9.7, `npm:@electric-sql/pglite@0.5.8` and
`jsr:@supabase/supabase-js@2` round-trip), so no fallback was needed and `index.ts` was NOT touched.
- **WHY THE TRANSLATOR KEEPS ITS OWN TESTS, so nobody folds them into the scenario suite as duplication (Sam, 27 Oct 2026):**
  without them a bug in the emulator would surface as a bug in the glue, and nothing would distinguish the two. They are not
  a smaller copy of the glue tests; they are the thing that makes a red or green glue test mean something.
- **The translator's own tests found a real bug in it on their first run** (an `update … returning "id"` ambiguous against the
  source row), and the first glue run found that supabase-js sends a bulk insert's `columns` quoted. Unsupported syntax is
  recorded as a harness violation that every scenario asserts empty, because supabase-js swallows a failed fetch into an
  error object and the glue would otherwise read a refusal as "nothing found".
- **A SKIP in `npm run mutate:glue` is a result to INVESTIGATE, never a pass.** A mutant whose target text a later fix removed reports
  SKIP (found 0 times) rather than failing, so it can rot silently and a guard goes unproved with nothing red. It happened once: the
  run-row fix removed the line a summary mutant targeted, and only the full pass showed it. The runner exits 1 on a SKIP for this
  reason; re-point the mutant at the new line.
- **Proof: `npm run mutate:glue`** copies the functions aside, breaks ONE thing in ONE function's real `index.ts`, and requires
  a red glue run: **60 of 60 mutants caught, each by at least one failing test (a crash is not a catch and is reported
  as one), for each function separately.** The first pass left SEVEN alive, and each was the tests' fault, not the code's: a
  mutant I had written wrongly (operator precedence), a test that asserted only a status that two different branches share, and
  three guards that a second guard (the foreign key behind a deleted row) was hiding. They gained: a test that a junk
  `thinking` value is refused as invalid, a cancelled RESUME (which deletes nothing, so only the liveness check stops it), and
  injected races for each conditional flip (a cancel landing between the liveness check and the swap, before a failed
  run's restore, before a first run's plain failure, and a cancel that loses to the finish).
- **What the harness cannot know is the same as before and is not hidden:** the emulator's reading of `or=(…)` is not
  PostgREST's; the edge runtime's limits are not simulated. **KNOWN LOOSENESS, left as a choice (Sam, 27 Oct 2026):** the test
  run uses `--allow-all`; it is test-only and tightening it buys nothing today. A few waits are 100 ms real time (a worker that must NOT act has no event to
  wait for); if one proves flaky on a slow machine, widen it rather than remove it.
- **Still untested:** `extract-document/index.ts` and anything that needs two connections.

**THE SUMMARY GLUE (27 Oct 2026), on the same harness.** `summary.test.ts`: 41 scenarios (34 first, then the defect's test un-ignored and one test per liveness guard). The
harness gained a scripted fake for the summary's four prompts (batch, one-page sweep, grouped sweep, overview: told apart by their
opening words, pages read from the fixture text), an `onHandover` hook, and `support.ts` (the scenario scaffolding moved out of
`glue.test.ts`, helpers unchanged). **The harness expressed everything the summary needed; nothing had to be worked around.**
Pinned: the claim and its window, one generation at a time, a regenerate that starts empty, truncation halving with the smaller
size sticking, a model failure that keeps what was written and records the resume point, a resume that prunes what it will write
again, the coverage sweep (one page, grouped, a page missing from a group reply asked again alone, an unreadable group falling
back page by page, a refused group stopping the sweep), the three ways a gap is described (`pages_without_content`,
`pages_not_summarised`, `incomplete_coverage`) and why the model's word is never the evidence, the overview (a failing one does
not fail the summary; a truncated one is dropped AND recorded), the `covering` and `finishing` heartbeat writes landing BEFORE
the call they cover, and the handover. **Mutation: 96 mutants across the three functions (`npm run mutate:glue`), 103 with the seven liveness mutants the fix added. The full pass
caught 94; the two it did not were fixed and rerun caught** (a summary test that asserted nothing distinguishing a user token
from a continuation, and the summary's own ids check, whose text differs from the pair's). The first summary-only pass left FOUR
alive, each the tests' fault: a resume that wiped the first batch was repaired by the coverage sweep and passed (**a later stage
repairing the damage hides it: assert the repair did not run**); a prune with no section beyond the cursor to prune; a refused group
with no second group to stop; and a handover cursor write the batch bookkeeping had already made, observable only at the moment of
handover.
- **DEFECT FOUND BY THE HARNESS, FIXED (Sam's ruling, 27 Oct 2026), DEPLOYED AND VERIFIED BY A PERSON AT SCALE (Sam, 27 Oct 2026):
  he ran a 152-PAGE PDF through `generate-summary`. It completed, reported its coverage including the pages with nothing to
  summarise, and showed NO duplicated sections.** A document that size runs past the worker's time budget, so this almost certainly
  exercised a HANDOVER (a fresh worker picking up a run in flight), which is the condition the defect needed. "Almost certainly" is
  inference: no log was read to confirm a handover happened. **The condition only appears at scale, which is why the page count is
  recorded: a small document cannot show this.** **Resolved (Sam, 27 Oct 2026): that deployed build DID carry the run-row fix below
  (`3a86330`):** he deployed with the command from the report that announced both commits, run from the repo with both committed. The summary worker had NO liveness check. The quiz and flashcards workers ask `isLive` before and after every model call; the summary asks nothing.
  When a stalled run (silent four minutes, which one long model call can be) is claimed over, the OLD worker wakes when its call
  returns and keeps writing into the same `summaries` row. **Measured: the summary doubled from 12 sections to 24, and the old worker
  made its own further model calls.** Same family as the seven-runs incident (two workers on one source, both paid for). **The fix is the SAME SHAPE as the other two
  workers, not a summary variant:** `isLive` (the activity's `run_id` is this run and it is still processing) asked BEFORE and AFTER
  every model call (`ask()` wraps all four: batch, one-page sweep, grouped sweep, overview), before a handover, with the finishing
  write and the failure write conditional on `run_id` (compare-and-set). It reuses `RunCancelled` from `run-core.ts` (one
  definition); the sweep, group and overview catch blocks rethrow it, because they would otherwise swallow it as "a sweep failed".
  The shape fitted without bending: having no cancel changes nothing about "is this still the run the reader waits for". The test
  written first and ignored is un-ignored and green, and there is one test per guard, each making the run stop being live at a
  DIFFERENT moment so no guard hides behind another (7 new mutants, all caught). **Deploy:**
  `npx supabase functions deploy generate-summary --project-ref <ref>`.
- **THE SILENT `generation_runs` INSERT, FIXED in its own commit (Sam's ruling, 27 Oct 2026; it ships in the same function, so it needs
  that function deployed, and is not itself verified by a person).** The summary
  did not read the error of that insert: if the write failed, the worker ran with no run id and the summary completed with NO run
  record, so nothing could cancel it, no handover bookkeeping applied, and nothing on screen said so. It was first pinned as
  today's behaviour; Sam ruled that silence was the wrong part. **Now: the start fails with a 500 `Could not start generation`, the
  activity goes `failed` with `generation_failed` and the message, the claim is released so a retry works, and no model call is
  made.** NO recovery was built, deliberately: a half-tracked run that finishes is worse than one that stops and says why. The
  same answer the quiz and flashcards give. The pinned test was changed on purpose (a behaviour change carries its tests) and 4 mutants
  were added (107 in all), all caught. `Job.runId` stays `string | null` only so a continuation already in flight at deploy time does
  not break; a new job always has one.

### The build is the record on the quiz divergences (Sam, 27 Oct 2026)

**On the fourteen quiz divergences between the frames and the build (the open questions of `QUIZ-UI.md`):
THE BUILD IS THE RECORD.** The frames carry placeholder copy and values that were never real decisions, so the
build's version stands and no frame is to be chased.

**The consequence, which is the part that bites:** the frames are now KNOWINGLY BEHIND the build on these points.
Anything built FROM those frames later, MOBILE above all, will inherit the stale values. Nobody is to "fix" the
build back to a frame on these items without Sam reopening it. When building from a quiz frame, read the build for
these points, not the frame. (`QUIZ-UI.md` still lists the questions as open; it is the list of what the frames
say, not a statement that the frames win.)

### No OCR: Grasp does not read the words inside images (RULING, Sam, 27 Oct 2026)

**Grasp does not read the words inside images. This is a decision, not a backlog item, and it is not to be logged as a future
piece.**

**The reason, which is the part that must survive: honestly empty beats unreliably filled.** A page that reports "nothing here" tells
the reader exactly where they stand. A page of garbled OCR does not: neither the reader nor the summary built on top of it can tell
which words were read correctly and which were invented. That is strictly worse than the position we are in now.

It is the same principle as the heading rule (CLAUDE.md, "What extraction can and cannot recover"): missing a real heading costs a wall
of text, which is honest; inventing one puts words on screen that are not in the document. **That principle (honestly empty beats
unreliably filled) is now load-bearing in THREE places and should read that way: the heading rule, no OCR, and a malformed outline
dropped whole rather than half-trusted (see "`extract-document` under test").** It is the same principle as the citation
rule and "never assert a page is empty without evidence", seen from the other side.

It is already covered for the reader: **Document view shows every image as published**, so nothing is hidden from the person. Only the
generators are affected, and the coverage report names the pages they could not use. `extract-document` already says so in words when
a PDF has no text layer at all: "Grasp does not read text from images."

**Reopens only on evidence:** a reader reporting a summary that missed something they could plainly see on the page. Not before.

**Observed limit (Sam, 27 Oct 2026, the 152-page run), NOT a defect:** pages that are images extract as empty and are reported as having
nothing to summarise. A PDF text layer has no words for an image, so the generators have nothing to read, and the coverage report
naming those pages is the correct behaviour.

### `extract-document` under test (27 Oct 2026)

The fourth Edge Function, on the same harness: `extract.test.ts` (20 scenarios), parsing REAL tiny PDFs built byte by byte
(`pdf.ts`) with the REAL `npm:unpdf@0.12.1`. **unpdf is not faked (Sam's ruling):** faking it means changing `index.ts`, and running the
real file unmodified is what makes the harness worth having; and a PDF extractor's faults live in parsing, so a fake would test
everything except the risky part. The harness gained one route (a Storage download, bytes from a per-test map) and nothing else.
- **THESE TESTS DEPEND ON unpdf's BEHAVIOUR. A red after an unpdf (or pdf.js) upgrade may be the parser reading a page differently,
  not a regression of ours.** The import is pinned to an exact version, so this changes only when someone bumps it on purpose; when
  they do, read the failing assertion before suspecting `index.ts`. It is an early warning, which is a feature, but it must be
  recognised as one.
- **Pinned:** only documents with a file are accepted; `processing` the moment the request is answered; every page's text in order with
  the true page count; a page with no text layer is skipped but counted and the others keep their own page numbers; a PDF with no text
  anywhere fails as `no_text_layer` and never reaches generation; the PDF's own bookmarks become the outline with depth (an object
  reference, a bare page index and a named destination all resolve), an unresolvable bookmark is dropped and never guessed, and a PDF
  with no bookmarks has an EMPTY outline (not null); a malformed outline does not fail the extraction; `download_failed` and
  `extract_failed` with the parser's or the database's own reason; a retry replaces the pages instead of appending and clears a failure.
- **Mutation: 18 mutants of `extract-document/index.ts`, all caught** (plus the shared auth and ownership ones). **The whole `npm run mutate:glue` pass is now 127 mutants across the four functions, 0 surviving, 1 known equivalent not run.** (A full pass also caught a summary mutant whose target text my own run-row fix had removed: it reported SKIP, and was re-pointed at the new line.) The first pass left one
  alive and it turned out to be **a KNOWN EQUIVALENT, not run:** the `.trim()` on a page's text changes nothing against unpdf 0.12.1,
  which already returns trimmed text (a test of padded and whitespace-only pages passes with or without it). Today it is belt and
  braces; an unpdf that stops normalising turns the trimming test red.
- **Two behaviours pinned as they stand, and RULED to STAY (Sam, 27 Oct 2026):**
  1. **The old pages are deleted BEFORE the new ones are inserted, in two requests, so a failed insert loses a source's pages.** It
     stays because a retry replaces the pages cleanly and the state says `failed` rather than going quiet. The loss is recoverable by
     the path that already exists, so a transaction rewrite buys little. **If retry ever stops recovering it, this reopens.**
  2. **A malformed outline drops the WHOLE outline, the good entries included.** It stays, and this is an INSTANCE of the principle
     in "No OCR" (honestly empty beats unreliably filled), not a separate judgement: a partly-parsed outline whose structure we could
     not read may point at the wrong pages, and a reader cannot tell which entries to trust.

### Audio and video: the nine rulings, and slice one (28 Oct 2026)

`AUDIO-VIDEO-PLAN.md` holds the plan, the Groq facts with their URLs and the options weighed. Sam answered
all nine rulings it asked for; this records them so the next session does not reopen them.

1. **Option A, with C as its fast path.** The browser extracts and compresses the audio and uploads small
   chunks; a file already under the cap goes as it is. **Audio is compressed, not WAV** (Sam's users are on
   mobile data and WAV is about ten times the bytes). The encoder is a later spike; **Groq will not take bare
   Opus, so it must sit in ogg or webm.**
2. **Confidence is per segment (lines), not per word.** Groq stays; AssemblyAI does not come back for this.
   Groq's words carry timing and no confidence, its segments carry `avg_logprob`, `no_speech_prob` and
   `compression_ratio`. The locked "low-confidence words marked" became "lines" above for that reason. Word-level
   confidence is never faked.
3. **Groq's limits, confirmed on Sam's own account (28 Oct 2026):** 20 requests a minute, 2K a day, 7.2K audio
   seconds an hour, 28.8K a day. **Eight audio-hours a day, shared across the whole account, not per user.**
4. **Transcription state lives on the existing per-source `transcripts` row.** Not a new `sources.status`
   value, not a new job table: a paused transcription must not redefine what a source is to the Library, the
   upload watcher and the source page. **Checked against the real schema first, and it holds with one
   migration:** `transcripts` had no state (it existed only for a finished transcript, `full_text` and
   `segments` NOT NULL), so `20261028175617_transcription_job_state.sql` adds `status`
   (pending/processing/ready/failed/paused), `error_code`, `error_message`, `run_id`, `phase`, `paused_until`
   and `model`, gives the two NOT NULL columns defaults so the row can be claimed before the work, adds the
   table to the Realtime publication, and lets `generation_runs.kind` be `transcription`. The `sources` row stays
   `processing` from upload until the transcript is saved and the title step has run, then `ready`; **a pause
   leaves the source `processing` and says so on the transcript row.**
5. **No scheduler.** No pg_cron, no global pause row, no waking worker. A long 429 stops the run cleanly, keeps
   what exists, and the reader restarts it. **Resume is a button, not infrastructure.** Revisit when there are
   users.
6. **No fairness caps, and that is a LAUNCH BLOCKER, not a build task.** Eight audio-hours a day is one pool for
   everyone, so one long recording can spend every user's day. Nothing limits that. Before any real user is
   let in, a per-file or per-user cap has to exist, and until it does this is a known hole.
7. **The original video IS kept on the server.** Without it every video screen in the design has no picture to
   play. The intended later shape: extract audio, start transcribing at once, upload the original in the
   background behind it. Slice one does not need it; it must not be designed out.
8. **Files cap at 2 hours of audio.** The byte cap for the original video is proposed when the slice that
   takes video gets there.
9. **An undecodable file says "Grasp can't read this file / Try MP4, MOV, M4A, MP3 or WAV."** Not needed in slice
   one, and slice one accepts none of MP4 or MOV, so its own refusal reads "That file type isn't supported yet."
   (mine, flagged).

**Slice one (built 28 Oct 2026, unverified by a person): one small audio file, end to end.** No chunking, no
browser extraction, no stitching, no new screens.

- **`transcribe-source` is generate-summary's pattern unchanged in shape.** Answer 202 and keep working; one
  claim as a single conditional statement on the transcript row (`transcript-claim-store.ts`, the same
  `claimActivity` and `RUNNING_WINDOW_MS` the generators use, so a transcription is refused for four minutes
  while one is alive and the UI's stall threshold is unchanged); a mandatory run row (`generation_runs`, kind
  `transcription`: a start that cannot write it fails with a 500 and releases the claim); `transcripts.phase`
  as the heartbeat, whose write is conditional on `run_id`; `isLive` asked before and after every Groq call and
  before and after the title call; finishing, failure and pause writes conditional on `run_id`. No handover:
  one request does not need one, and the chunking slice adds it.
- **Groq is called once** with `whisper-large-v3-turbo`, `response_format=verbose_json` and both `segment` and
  `word` granularities, and `sources.subject_hint` as the `prompt` (clipped to 500 characters; Groq limits it to
  224 tokens). The file keeps its extension (`audio.m4a`), which is what Groq reads the format from.
  **Nothing in the reply's top-level shape is documented by Groq** (the page documents the segment fields and
  says words carry only "word, start, and end"); `readTranscription` follows the OpenAI-compatible shape, is
  tolerant where the page is silent (`duration` and `words` optional) and strict where the product depends on
  it. **The first real transcription is the proof.**
- **The transcript row carries** full text, language, and `segments`: `{id, text, start_ms, end_ms,
  avg_logprob, no_speech_prob, compression_ratio, words:[{t, start_ms, end_ms}]}`. `sources.duration_ms` is
  filled from the reply. A transcript with no letters in it is `no_speech`, never a transcript.
- **The title step** is one Claude call after the transcript is saved, from the first 6000 characters, six
  words or fewer. **Enforced in code (`cleanTitle`), not trusted to the prompt:** non-empty, at most six words,
  at most 80 characters, at least one letter, not NONE, not "Untitled". **A reply that breaks a rule is rejected,
  never trimmed to fit.** The update is conditional on the title still being the file-derived one. A transcript
  under 15 words is not titled at all. Every way the step can go wrong ends with the file name staying and the
  transcript untouched. It runs before the source is marked `ready`, so the reader lands with the title in place.
  (15 words, 6000 characters and the 1000-token ceiling are untuned.)
- **The 429 path.** `retry-after` is seconds. **30 seconds or less is waited out inside the run, at most twice
  (untuned); anything longer, a third short wait, or a wait that would not fit the 90 s budget pauses the run:**
  `transcripts.status = 'paused'`, `paused_until = now + retry-after`, `error_code = 'rate_limited'`, nothing
  half-written. A 429 with no readable `retry-after` pauses for 60 seconds rather than inventing a failure.
  Groq's rate-limit headers do not say how much audio quota is left, so the first sign of the limit is the 429.
  The screen reads, verbatim: **"Transcription is paused"** / **"Grasp has used up today's speech-to-text
  allowance. Nothing is lost — pick this up again after <time>."** with a Try again button, the time on the
  reader's own clock (`lib/transcription-copy.ts`: a time today, a weekday tomorrow, a date past a week). Try
  again is the same call that started it; a pause is not "already running".
- **The upload path.** `lib/upload.ts` classifies an upload (`classifyUpload`: type first, extension second,
  nothing guessed). A PDF is unchanged: `original.pdf`, 50 MB. Audio is MP3, M4A, WAV, FLAC or OGG, **25 MB**
  (Groq's free-tier cap; the function carries the same number and a test fails if they drift), stored as
  `original.<ext>`. **No video, no bare webm.** The upload page gained the frame's tab row (Document, Audio &
  video, Record with Record disabled, as the Home tiles are), and the screen watches the `transcripts` row as well
  as the source, because the source stays `processing` through a pause.
- **Where the reader lands.** There is no transcript view, so a finished audio source goes to the Library,
  where it carries its title. **Opening it from there reaches the source page, which is still page-shaped and
  shows an empty reader.** That is a known gap of slice one, not an oversight: the page no longer signs the
  audio file's URL for pdf.js (it would have been handed an mp3), and nothing else on it was touched.
- **Not built in slice one, and not to be assumed:** chunking, browser extraction, stitching, handover, video,
  the Record tab, the "what is this about?" field on upload (the column exists and nothing sets it from the
  upload screen yet), the transcript view, the player, chapters, trim, and time-range citations. How the
  generators read a transcript is undecided: **do not fake pages out of a transcript.**
- **Copy that is mine, flagged:** the audio tab's heading and format line ("Choose an audio file", "MP3, M4A,
  WAV, FLAC or OGG, up to 25MB."), "Transcribing...", "That file is over 25MB.", "That file type isn't
  supported yet.", the failure message "No speech was found in this file.", and the Record tab's accessible name.
- **Proved:** `npm run test:glue` runs `transcribe.test.ts` (the real `index.ts`, Groq faked at the fetch
  boundary, never called); `transcription.test.mjs`, `upload.test.mjs` and `transcription-copy.test.mjs` cover the
  pure halves. **Mutation: 73 mutants of `transcribe-source/index.ts` (71 of its own and the shared authorization and ownership ones), all caught by at least one failing test; the rest of `npm run mutate:glue` was not rerun and the other four functions' files were not touched.** The first pass left TWO alive and skipped ONE (a skip is a result to investigate, never a pass): the claim window set to zero survived because the injected rival row was newer than the zero window's cutoff, so the fixture could not tell the windows apart (it now backdates the rival thirty seconds, fresh against four minutes and stale against nothing); the "save landed nowhere" throw survived because the heartbeat guard behind it stopped the run one write later anyway (**a later guard repairing the damage and hiding it**: the test now asserts the run stopped AT the save, by the absence of the next write); and one mutant's search text was wrong. The same assertion was added for the first heartbeat, with its own mutant. `lib/phase-copy.test.mjs` was changed on purpose (a behaviour change carries its tests): it read every migration's `phase in (...)` as the activities phase list and now counts only statements about `activities`, because `transcripts.phase` is another table's column with its own values. **Not proved:** the real
  Groq (reply shape, real 429s), the edge runtime, and the screens against a real session.
- **Guards that overlap here, and are each proved by what they stop FIRST:** the heartbeat's "landed on zero rows"
  throw, the save's, and `isLive` all stop a worker that has been claimed over, one write apart. Each has its own
  test asserting the run stopped at that guard and not at the next; none is declared equivalent.

### Audio slice three: the transcript view and chapters (29 Oct 2026)

Built from `AUDIO-VIDEO-UI.md` (now committed; it is the spec for audio and video behaviour and wording).

- **Chapters are generated** by one Claude call over the saved segments, after the transcript is saved and after
  the title, so a chapter failure never costs the transcript. `readChapters` (`_shared/transcription.ts`) checks the
  model's timestamps in code: every `start_ms` must equal a real segment's start and every `end_ms` a real segment's
  end, in order, without overlap. **One bad chapter rejects the whole reply** (honestly empty beats half-trusted; the
  same principle as a malformed outline). `chapters = null` means none were written (no key, too short, too long,
  truncated, unparseable, failed); `[]` means the model was reached and found nothing to divide. The tab reads the same
  for both and says so in words. It is liveness-checked before and after the call and the write is conditional on
  `run_id`. **Untuned:** 60 words minimum, 250,000 characters maximum (more is skipped, never half-chaptered), 10-word
  titles, a flat 4000-token ceiling. The step reuses phase `titling` as its heartbeat: a new phase value would have needed
  a migration for a few seconds' work.
- **The view:** `MediaReader` replaces the pages and the document toolbar for an audio source (`SourceBody` takes a
  `media` prop; the document path is unchanged). Player (back 5, play/pause, forward 5, scrubber, times), then
  Chapters (default) and Transcripts. Chapters: a time chip, the heading, the description. Transcripts: one chip per
  segment, no chapter headings. Any chip seeks and plays; the line being spoken is the strong one.
- **Not built:** the menu (Select Part, Delete), the section card, range selection, and the time-range citation.
  **Copy that is mine, flagged:** "−5s" / "+5s" (no back/forward glyph is exported, and icons are never hand-drawn), and
  "Grasp couldn't divide this recording into chapters. The full transcript is under Transcripts." and "There is no
  transcript for this recording."
- **Proved:** 10 mutants of the chapters step (`npm run mutate:glue chapters`), all caught after four survivors were
  fixed by tests (no key, truncated reply, a write that lands on another run's row, and a write that lands nowhere
  stopping the run AT that write). **Not proved:** the real model's chapters (does it copy times faithfully? the
  rejection rate is unknown), and the page against a real session. Deploy: `npx supabase functions deploy
  transcribe-source --project-ref <ref>`; no migration.

### Audio slice four, part one: the summary of a recording (6 Nov 2026)

Sam's constraint decided the design: **summary, quiz and flashcards are verified on real documents and are not put at risk
for a feature they do not use.** `citations.ts`, `slots.ts`, the chunker and the coverage logic are UNTOUCHED, not even a type
widening, and the whole existing suite passes unmodified (631 node, 240 glue).

- **A recording is fed to that machinery as numbered units posing as pages.** `_shared/transcript-units.ts`: the transcript is
  cut into units of about two minutes (`TRANSCRIPT_UNIT_WINDOW_MS`, written once), each built from WHOLE segments (a segment is
  never split; one longer than the window is a unit alone), numbered from 1, a trailing unit under a quarter of the window
  folded into the one before, `end_ms` clamped to the recording's duration. **Derived on read, never stored**: no table, no
  migration, and nothing in `source_pages` (rows there would tell the reader, the page count and the document path that a
  recording has pages).
- **The unit number never leaves the generation step.** `_shared/transcript-store.ts` hands a recording's run a client
  (`recordingDb`) that translates at the boundary: `source_pages` is answered from the units; a write to `summaries` has every
  `{page: unit}` rewritten to `{start_ms, end_ms}` before it is sent; a read turns the times back into the unit the glue counts in
  (coverage, prune, order); a write to `activities` drops `phase_pages` (unit numbers) and rewrites "Pages not covered: 3, 4" as
  "Parts not covered: 4:00–6:00". **What is stored is always real times**, so changing the window later cannot move an existing
  citation; the read-back maps a stored start to the unit that CONTAINS it, not the nearest, so it survives a changed window.
- **THE ONE EDIT TO `generate-summary/index.ts`, and why it had to be there.** The shared function reads `cite.page` in its own
  coverage check, prune and sort, and writes it, so "translate when persisted" cannot be done without either changing that glue
  or translating both ways at the database boundary. The second keeps the glue untouched: three seams, all inert for a document
  (`recording` is never set, the client is the service client itself): `kind` added to the source select, a `recording: true` flag
  on the job (rides the handover), and `const db = job.recording ? recordingDb(...) : rawDb`. This is NOT in the protected list
  (index.ts is glue, not the citation machinery) but it is the verified function, so it is stated plainly.
- **The UI renders a time chip that seeks the player.** `TimeRangeChip` ("4:00–6:00", accessible name "Play from 4:00") dispatches
  `SOURCE_SEEK_EVENT`; `MediaReader` listens and calls its own `seek` (the one the transcript chips use), and the mobile sheet drops
  to half so the player behind it shows. **`lib/summary-cite.ts#chipFor` enforces the standing rule by shape: for a recording a
  page cite earns NO chip, for a document a time cite earns none.** The partial notice, the History row and the working lines for a
  recording name no page, no count and no range. Tests render the real components and fail if the word "page" can reach a recording.
- **No disclaimer about transcribed quotes** (Sam): tapping the chip plays the audio and that is the correction.
- **Copy that is mine, flagged:** "This summary doesn't cover the whole recording." / "Some parts had nothing to summarise." /
  "Some parts couldn't be summarised. You can try again." (the page-free partial notice); "Covers part of the recording" (the
  History row); "Still going through the recording…"; and the Get Started subtitle "A summary of this recording, with every point
  linked to the moment it came from." The not-ready working screen reuses Sam's audio line ("Listening to your audio").
- **Known and left alone:** the notice cannot name WHICH stretch is missing (a recording's coverage gaps are computable from the
  units but the panel does not carry the segments, and passing them again would double a large payload); the gap is in the stored
  `error_message` ("Parts not covered: …"). The sweep prompts tell the model "page N", so a model could in principle write "page 3"
  inside a section body; the prompts are shared and unchanged, and nothing strips it. Quiz and flashcards on a recording are not
  built and read an empty `source_pages`. **Not proved:** the real model's summaries of a real transcript, and the screens in a
  real session.
- **Proved:** `transcript-units.test.mjs` (18), `recording.test.ts` (8 scenarios through the real index.ts, asserting on EVERY
  write, not only the final rows), `RecordingSummary.test.mjs` (7). **Mutation: 17 mutants of the server seam and units (in
  `npm run mutate:glue`), all caught; 14 of the UI pieces by a scratch script, all caught.** Two server mutants survived at first and both
  were the tests' fault: the sweep's heartbeat was the only write that carried a unit number and no scenario ran a sweep with the
  assertion on; and "contains" versus "nearest" gave the same answer for every fixture.

### Audio slice four, part two: the quiz of a recording (6 Nov 2026)

Sam verified part one end to end; the approach is reused, not re-invented. **The same two files do the same two jobs**:
`_shared/transcript-units.ts` (the units) and `_shared/transcript-store.ts` (the database-boundary adapter). Same constraint:
`citations.ts`, `slots.ts`, the chunker, the coverage logic AND `quiz.ts` are untouched; the existing suite passes unmodified
(643 node, 249 glue).

- **Three seams in `generate-quiz/index.ts`, all inert for a document** (stated as the summary's were): `kind` added to the source
  select; a `recording: true` flag on the job (rides the handover; placed BEFORE `thinking` because `thinking.test.mjs` reads the
  call's source text and expects `thinking,` last: the code moved, the test did not); and `db = job.recording ? recordingDb(...) :
  rawDb`, plus the same wrap around the one `loadChunks` call the capacity answer makes.
- **The adapter learned the quiz's tables.** A write to `quiz_questions` has its `{page: unit}` cite rewritten to the time range
  (an unknown unit is an error, never a silent skip); a write to `quiz_rejections` has `chunk_page` set to null (it held a unit
  number; the chunk's own text is kept for the audit); `activities.phase_pages` is KEPT for a quiz (`keepPhasePages`: it holds
  question numbers, not units, and the summary's drop would have thrown them away). The slot allocation is untouched: it slices
  the chunks, and chunks come from units, so questions spread across the recording in time order exactly as they do across a
  document (a test pins five questions to five units, first to last).
- **A question whose prose names a page number is not stored.** For a recording there are none, so "on page 3" is wrong whatever it
  goes on to ask. `namesAPageNumber` checks what the model WROTE (stem, options, explanation; digits or number words), never the
  evidence (the speaker's own words may say "turn to page 3"). The row is filtered out of the write, so the run does not count it
  as delivered and the slot is asked again, and lost honestly (`partial`, `questions_not_written`) if it names a page again. This is
  the existing "a question the database did not store is not delivered" mechanism. **It found its own hole in testing**: a stem
  "on page 3" is first caught by the shared numbers-in-text check (3 is not in the chunk), so the guard was never reached and three
  mutants survived; the test now uses a number the chunk really contains. A write whose every row was refused is answered as
  "nothing stored" without being sent (an empty upsert is not a thing to send, and made the run fail as generation_failed).
  The summary has no such guard (its sections cannot be dropped without breaking coverage); that stays a recorded residual.
- **Scope: only "The whole recording"** (`THIS_RECORDING`, same id and scope as the document's, so the server knows one
  whole-source scope). The server refuses a section scope for an audio source (400), and the page offers a recording no sections,
  headings or chapters. Chapters as scope are NOT ruled and are not built.
- **UI.** `TakeQuestion.time` beside `page`; `parseQuestion(row, recording)` decides by the kind of source, not by what the row
  holds (a recording shows no page whatever is stored, a document no time). `QuizResultCard` shows the summary's `TimeRangeChip`
  (the seek is the one already built). The quiz path for a recording reaches no page: tests render the result card and the setup
  form and fail on the word "page", "document", "section", "heading" or "chapter" in what a reader can read.
- **Copy that is mine, flagged:** "The whole recording" (the scope option); "This recording is too short for a quiz"; "This
  recording supports N questions"; "Couldn't check how many questions this recording supports."; and the subtitle (setup form and
  start screen) "Questions written from this recording, each one showing the moment it came from." The replace warning is
  unchanged. **Not changed, still says "document"**: the panel's history line ("This is the quiz made from this document"), which
  is panel-wide and not page wording. Flashcards were not touched; their form is handed the same one-option topic list for a
  recording, so it reads "The whole recording" there too and nothing else about it changed.
- **Known and left alone:** quiz/summary prompts still say "page" to the model (shared, unchanged); only the quiz's stored prose is
  guarded. **Not proved:** the real model's questions on a real transcript, and the screens in a real session.
- **Proved:** `recording-quiz.test.ts` (9 scenarios through the real index.ts, on every write), `RecordingQuiz.test.mjs` (11),
  the adapter's page-guard test in `transcript-units.test.mjs`. **Mutation: 13 server mutants of the quiz seam and adapter in
  `npm run mutate:glue` (the three that survived at first were the guard's, above), all caught; 17 UI mutants by a scratch script, all caught.**

### Chapters failed on a real 37-minute file: reasons, snapping, the ceiling (7 Nov 2026)

**SUPERSEDED 8 Nov 2026 for everything about timestamps (snapping, the tolerance, the pause rule): the model no longer writes them. See "Chapters: the model stops writing timestamps". The reasons-and-outcomes recording, the ceiling and the count guidance below still stand.**

Sam's first long file: transcript, summary and quiz fine, the Chapters tab said "Grasp couldn't divide this recording into
chapters." A 40-second clip having none is correct; 37 minutes is what chapters are for, so this was a failure. **Nobody could tell
which rule bit, and from here it still cannot be said which one did** (no log or database access): the step logged
"cut off" and "not usable" as different lines, so Sam's function log for that run holds the answer, and the next failure now
records it itself. Three changes, in the order the brief gave:

1. **The reason is recorded where it is decided.** `inspectChapters` returns the rule that bit: `not_an_object`,
   `no_chapters_list`, `bad_shape`, `title_invalid`, `description_invalid`, `start_not_near_a_segment_start`,
   `end_not_near_a_segment_end`, `end_before_start`, `out_of_order`, `overlapping`; the step adds `rejected_truncated`,
   `rejected_unparseable`, `failed_call` and the skips (`skipped_too_short`, `skipped_no_key`, `skipped_too_long`); a good run is
   `written` or `nothing_to_divide`. It is logged and stored on the RUN (`generation_runs.chapters_outcome` and `chapters_detail`,
   migration `20261107075300_chapters_outcome.sql`, beside `overview_truncated` and for the same reason: the run did not fail).
   **The detail is numbers only** (the chapter, the offending timestamp and its nearest real boundary, output tokens against the
   ceiling, units, how many values snapped) and never a title or description, which can quote the recording; a test fails if one appears.
   **Apply the migration before deploying `transcribe-source`**: until then the outcome write fails (logged, never fatal) and nothing is recorded.
   To read it: `select chapters_outcome, chapters_detail from generation_runs where kind = 'transcription' order by created_at desc`.
2. **Snapping, not loosening.** The principle is unchanged: a chapter always begins at a real segment START and ends at a real
   segment END, and no timestamp is ever invented. A value within `CHAPTER_SNAP_MS` (1000) of a real boundary snaps to the
   NEAREST boundary of the right kind and the transcript's own number is stored; farther is a real error and still rejects the whole
   reply. The reason for 1000: the model errs by rounding (to the second at worst, 500 ms, which is the 200 ms case that cost the
   file) or by mis-copying a digit (hundreds of ms to minutes away), and a second covers the first with room and sits far under a
   segment; the worst a snap can do is put an edge under a second from where the model meant, on a real moment. Order and overlap are
   checked AFTER snapping, so a raw overlap that is one real boundary is no overlap (and a real overlap or reversal still refuses).
3. **The ceiling, scaled and the description asked for less.** `MAX_CHAPTER_TOKENS` was a flat 4000. Whether it truncated Sam's file
   is NOT known from here: the evidence is an estimate (a dozen-plus chapters at up to 600-character descriptions is about 3000
   visible tokens, and the model's hidden reasoning is billed against the same ceiling and was measured varying about twofold), so it
   was plausibly binding and the two cheapest causes could not be told apart. **Both levers were pulled**: the prompt now asks for ONE
   short sentence (about 25 words) per chapter (validation still allows 600 characters; relaxing a limit would hide the cause), and
   the ceiling is `chapterTokenCeiling(units)` = 3000 + 250 per two-minute unit, floor 4000 (a short recording asks for exactly what it
   did), cap 8000: 37 minutes is 19 units and asks for 7750. A flat bigger number was refused: a ceiling is per reply and cannot know
   how long this recording is. **The cap is a timing limit, not a quality one**: a worker is killed at 150 s and Groq, the title and
   this call share it, so a ceiling that took minutes to fill would risk the source never being marked ready; 8000 tokens is about two
   minutes at the slow end and a real reply is far shorter. UNPROVEN: that 37 minutes now completes within the worker's time.
   The recorded `out_tokens` against `ceiling` will say next time.
- **Existing tests changed on purpose, all chapters, all because the behaviour changed** (a behaviour change carries its tests):
  `transcription.test.mjs` "timestamps must be real segment boundaries" (a value 1 ms off used to be refused; it now snaps, and 1500 ms
  off still refuses) and `transcribe.test.ts` "a chapter on a timestamp the model made up" (the "good beside bad" case was 1 ms off, now
  5 s off). Nothing else was edited.
- **Proved:** 7 new unit tests and 4 new glue scenarios (each rule's reason, the snap through the whole function, the recorded outcome on
  every path, the ceiling at 37 minutes); 8 older chapters mutants re-pointed at the new text and 17 new mutants (the tolerance gone,
  too wide, a value outside it snapping, the model's number stored instead of the boundary's, order checked on raw values, the cap
  and floor of the ceiling, each recording path), all caught. **Not proved:** the real model's chapters on a long file.

### Terminology, a short file's counts, and the summary's page guard (7 Nov 2026)

**The word is chosen once, by the source's kind** (`lib/source-noun.ts`, Sam's ruling). Grasp's source types are Document, Audio/Video,
Record and Link. An UPLOADED file is audio or video; a RECORDING is made inside Grasp with the Record tab (not built). We had called every
audio source "a recording". `mediaNoun(kind)` gives `audio` / `video` / `recording` or null (a document); `thingOf` is "document" or
the noun. Every sentence a reader can see for timed media is built from it: the summary's failures, stall, overview heading, subtitle and
partial notice (`lib/summary-copy.ts`), the reader's chapters-empty and no-transcript lines (`lib/media-reader-copy.ts`), the quiz setup,
start, generating and failed copy, the history line ("This is the quiz made from this audio."), the scope option, the upload working
line and the History row. The scope option keeps one shape: "The whole audio" / "The whole video" / "The whole recording".
Internal identifiers still say "recording" (`recordingDb`, `RecordingPartialNotice`, the `recording` job flag): they mean "any source
with a transcript and times" and never reach a reader; the props that carry the noun are `media` and `noun`.
- **Proved by a sweep, not by hope** (`components/SourceNoun.test.mjs`): every string above plus the real components rendered, for each of
  the three nouns; an audio source never shows "recording" or "video", a video never "recording" or "audio", a recording never "audio" or
  "video", and none says page or document (except the browser's "leave the page"). A component that hard-codes the word fails it.
- **Strings that were wrong for audio besides "recording", found by the sweep and fixed:** "Document Overview" (now "Audio Overview"),
  the summary failures that said "your document", the all-citations-rejected failure and the no-text failure that talked about PAGES for
  an audio source (a page word reaching a reader), the stall notice, "This document could not be read", and the quiz generating/failed lines.
  Every document string is asserted byte-identical.
- **NOT changed, Sam's own design copy that still says "recording" for the source types (flag, his to rule):** the Home line "Drop in a PDF,
  a recording or a link." (`home/page.tsx`), the Library empty state "Every document, recording, video and link…" (it has no "audio"),
  the auth panel "PDFs, recordings, videos, links.", and the Library's "Recordings" filter and source-card label, which are correct for
  the Record kind.
- **Read badly with the word substituted, flagged rather than forced:** "A long audio takes a few minutes." (Sam's agreed upload line, now
  by kind); "Listening to your video" (video upload is not built). The stalled notice says "Longer files" for media where a document says
  "Larger documents" ("audios" is not a word).

**A short file offers what it can** (quiz, media only). Below five questions the dropdown offers exactly what the source can carry ("2
Questions", "1 Question"); only "none" is refused: "This audio is too short to make a quiz from. Try one a few minutes long." Reworded,
mine and flagged: "You can make up to N questions from this audio." / "You can make 1 question from this audio." and "We couldn't work out how
many questions this audio can make." The server (`quiz-request.ts`, quiz only, not mirrored to the flashcards) accepts a count below five
ONLY when it equals the capacity; 3 against a capacity of 10, or 7 of 7, is still a 400. **The server rule is not media-specific (it does not
know the kind): a document whose capacity is exactly 3 would accept a count of 3 sent by hand; only the form is limited to media.** Documents
keep every drawn behaviour (counts 5/10/15/20, the small ones disabled).

**The summary's page-wording guard** (same rule as the quiz's, `transcript-store.ts`). For timed media a section whose heading or body names a
page number is not stored, and an overview that does is stored as nothing. **It needed one edit to `generate-summary/index.ts`, made with care:**
`mergeAccepted` counted a page as covered because its section was ACCEPTED, not because it was STORED, so a refused section would have let an
incomplete summary report `ready`. The write now answers with the sections as stored (`.select("sections")` on the same update, no extra round
trip) and a page counts as covered only if its section is among them. Identical for a document whose write lands (all 240 document-path glue
scenarios pass unedited). Proved: a refused section is swept and recovered; one that keeps naming a page leaves the unit uncovered, `partial`,
`pages_not_summarised`, "Parts not covered: 2:00–4:00" (never `ready`); the heading and the overview are guarded too.
The chapters and title prompts now say the source's noun (default "audio": `transcribe-source` runs for uploaded audio today).

- **Existing tests changed, all mine from the audio slices and all because the copy or the prop changed on purpose** (`RecordingSummary.test.mjs`,
  `RecordingQuiz.test.mjs`: the boolean `recording` became `media`/`timed`, "recording" became the noun, `THIS_RECORDING` became `mediaTopics`).
  No test of the document path was edited. One source-text test (`thinking.test.mjs`) was kept green by reordering my code, as before.
- **Proved:** 12 noun tests, 9 recording-summary and 11 recording-quiz tests (new ones for the short counts, the guard and the covered-only-if-stored
  rule); 9 new server mutants (the guard on the section, heading and overview, covered-vs-stored twice, four on the short-count rule) all caught
  (the heading one survived until a test named it); 33 UI/lib mutants by a scratch script, all caught (two survived until source-wiring assertions were
  added). **Not proved:** the real model's prose never naming a page (the guard stops it being stored; the prompts still say "page" to the model).

### Chapters, second failure: a boundary has two descriptions, and too many chapters (7 Nov 2026)

**SUPERSEDED 8 Nov 2026 for everything about timestamps (snapping, the tolerance, the pause rule): the model no longer writes them. See "Chapters: the model stops writing timestamps". The reasons-and-outcomes recording, the ceiling and the count guidance below still stand.**

The recorded outcomes did their job. A real 37-minute file gave `rejected_truncated out_tokens=8000 ceiling=8000` (before the one-sentence
description prompt) and then `rejected_end_not_near_a_segment_end chapter=17 value=1980965 nearest=1978365 off_ms=2600 out_tokens=2026`.
**Truncation is solved by the shorter-description prompt (8000 tokens down to 2026) and is left alone.**
- **Cause of the second: a PAUSE.** Speech stopped at 1978365 and the next segment began at 1980965 (2600 ms later). The model ended
  the chapter at the start of what follows instead of the end of what precedes: the same boundary described from the other side.
- **Fix: accept both descriptions, resolve to the transcript's own number.** An `end_ms` may match a segment END, or the START of the
  following segment (stored as the preceding segment's end); a `start_ms` may match a segment START, or the END of the preceding segment
  (stored as the following segment's start). The same 1000 ms tolerance applies around either, and it was NOT widened. Nothing is invented:
  every stored value is a number from the transcript, and a property test sweeps values across the pause to prove it. A value matching neither
  side (1300 ms from both) still rejects the whole reply. The other-side edges are counted apart from tolerance snaps (`other_side=N` in
  `chapters_detail`), because they are not near misses. Ties resolve to the same number, so no tie rule exists (one was written, found
  equivalent by mutation and deleted).
- **Fix: ask for fewer chapters.** 17+ over 37 minutes is one every two minutes: paragraphs, and each extra chapter is two more timestamps
  that can fail. `chapterCountRange` asks for ROUGHLY ONE PER THREE TO FIVE MINUTES: most = one per 3 min, fewest = one per 5, floors of 2
  and 3, ceiling 20: **37 minutes -> 8 to 12, six minutes -> 2 to 3, two hours -> 20.** Every number is a named constant in
  `_shared/transcription.ts` (`CHAPTER_MINUTES_PER_CHAPTER_MOST`/`_FEWEST`, `CHAPTERS_FEWEST_FLOOR`, `CHAPTERS_MOST_FLOOR`, `CHAPTERS_CEILING`),
  justified there, because Sam will react to the count. **It is asked for and never enforced:** a reply with more chapters is not rejected
  for its count (a test pins that), since rejecting a good reply for being chatty would repeat the failure. The ask is recorded as `asked=8-12`.
- **Existing tests changed on purpose, both because the behaviour changed deliberately:** the `transcription.test.mjs` case "a start near a
  segment END that is no segment's start must be refused" now asserts it is accepted and resolves forward (that was the old rule); and
  my own `SourceNoun.test.mjs` signature pattern for `chaptersSystemPrompt` gained its optional second parameter. Nothing else was edited.
- **Proved:** a test built from the REAL failure (end 1980965 against a segment ending 1978365 and the next starting 1980965 is stored as
  1978365; 1979665 matches neither side and refuses); the same through the whole function on a 37-minute fixture with one 2600 ms pause;
  the count range at every length; 14 new chapters mutants for this block (the two descriptions, what each resolves to, the count constants and the ask), all caught; the full pass is 279 caught, 0 survived, 0 skipped.
  **Not proved:** the real model's chapter count on a real file.

### Chapters: the model stops writing timestamps (8 Nov 2026) — SUPERSEDES the snapping, the two-sided pause rule and the string/field coercion

Fourth chapters failure, and the data said the approach was wrong, not the tolerance: `rejected_end_not_near_a_segment_end` at `chapter=9
value=873540 nearest=872100 off_ms=1440` on the first ask and `chapter=13 value=1608059 nearest=1606619 off_ms=1440` on the retry. An
identical offset in two different places is systematic, and no tolerance we pick covers a cause we cannot see. (The same audio had also
come back as 475-485 segments where it once returned 434 after compression: not the cause, but the input is no longer what it was.)

- **The contract now matches citations.** For a citation the model writes a chunk id and code maps it to a place, which is why citations have
  never hallucinated. Chapters had handed the model raw milliseconds and asked for them back, the one thing it is bad at. Now `chaptersInput`
  numbers the segments `[N] text` with **no time on them at all**, the model replies `{"chapters":[{"title","first_line","last_line","description"}]}`,
  and `inspectChapters` sets `start_ms = segments[first-1].start_ms` and `end_ms = segments[last-1].end_ms` from OUR data. **A wrong timestamp
  is not caught, it cannot be produced.** The array given to `inspectChapters` must be the one `chaptersInput` numbered (line N is `segments[N-1]`).
- **What is validated is all that is left:** the lines exist (`line_out_of_range`), first <= last (`first_after_last`), chapters in order
  (`out_of_order`) and not overlapping (`overlapping`: a chapter may not start on or before the previous one's last line), plus the title and
  description rules and the shape. A gap between chapters is allowed (a stretch the model could not name is left out). Line numbers must be JSON
  whole numbers: `"1"`, `1.5`, and a model that goes back to writing times are `bad_shape`, and **there is no coercion left**.
- **Deleted, not left "just in case":** `CHAPTER_SNAP_MS` and the snapping, the two-sided pause boundaries (`Boundary`, `nearest`), `asMilliseconds`,
  `timeFields` (the `start`/`end` aliases), `start_not_near_a_segment_start`, `end_not_near_a_segment_end`, `end_before_start`, and the
  `snapped=` / `max_snap_ms=` / `other_side=` fields of `chapters_detail`. A test asserts none of them reappears in the source. The mutation pass
  found one more piece of dead validation on the way (a `typeof` check that `Number.isInteger` already makes redundant), and it went too.
- **Kept:** the one retry with the reason (it rescued a real run), `chapters_outcome` / `chapters_detail` (numbers only; the detail for a line
  failure is `chapter=N first_line=A last_line=B lines=M`), the all-or-nothing rejection, `chapterTokenCeiling`, `chapterCountRange`, and the
  allowlisted field names in a shape failure (the time names stay on the list on purpose: a model that goes back to writing times will show it).
- **Existing tests changed on purpose, all in chapters, all because the contract changed** (a behaviour change carries its tests): the
  timestamp, snapping, tolerance, pause, string/alias and clock-string tests in `transcription.test.mjs` were replaced by line-number ones, and the
  matching scenarios in `transcribe.test.ts` (and their mutants in `mutate-glue.mjs`) were rewritten from times to lines. Nothing outside chapters
  was edited.
- **Proved:** a test from the real failure (a reply naming lines produces chapters whose times are exactly those lines' own segment
  boundaries, on a 480-segment transcript and through the whole function on awkward 1440 ms boundaries); a line number outside the transcript
  rejects (and so do 0, negative, a fractional number, a string); a real 2600 ms pause needs no rule. **Not proved:** that the real model copies
  line numbers faithfully (it should be far better at an integer it is shown than a millisecond value, but the first real 37-minute run is the
  proof; read `chapters_outcome` / `chapters_detail`).
- **Deploy:** `npx supabase functions deploy transcribe-source --project-ref <ref>`. No migration, no app change.

### Chapters, third failure, and the method changed (7 Nov 2026)

**PARTLY SUPERSEDED 8 Nov 2026: the retry, the outcome recording and the shape diagnostics stand; the numeric-string and `start`/`end` coercion are deleted. See "Chapters: the model stops writing timestamps".**

Third distinct cause in three rounds, each costing Sam a deploy and a 37-minute re-upload: `rejected_bad_shape chapter=1 time_fields
out_tokens=350` (chapter 1's start or end was not a number). The individual fixes were right; fixing one variation at a time was the
wrong method. So the approach now corrects this class itself:
1. **One retry, with the reason.** When a reply is refused (an unparseable reply or any of the rules), the model is sent the transcript
   again, its OWN refused reply, and the rule that bit with the offending numbers (the same numbers-only text recorded in
   `chapters_detail`), and asked for a corrected reply (`chaptersRetryInput`). Exactly one. The same token ceiling applies; liveness is
   checked before and after it like any model call (a run claimed over during the retry writes nothing and records nothing); it writes its own
   heartbeat first (it doubles the silence the stall window must cover); a chapters failure still never costs the transcript. **Not retried:** a
   cut-off reply (the same ask at the same ceiling cannot help) and a failed call (there is no reply to correct).
2. **The record carries both.** `chapters_detail` is prefixed `retry=rescued|failed|call_failed first=<outcome> [<first detail>]` when a retry
   happened, and nothing is added when it did not. A rescued retry is outcome `written`; a failed one is the SECOND reply's outcome with the first
   in the prefix; a retry whose own call failed keeps the first rejection and says `call_failed`. **If retries rescue most failures that is worth
   knowing; if they never do, that is too:** count `retry=rescued` against `retry=failed` in the table.
3. **Tolerant at the edge, strict after it.** A numeric string ("1978365") is read as the number it says; a `start`/`end` field is read as
   `start_ms`/`end_ms` (`start_ms` wins when both are present). Then the SAME validation runs (boundaries, tolerance, the two-sided pause rule,
   order, overlap). **A clock string ("33:05") is refused, never guessed:** against a millisecond field it is ambiguous (minutes and seconds? seconds
   and milliseconds?), and guessing is how a wrong timestamp gets stored.
4. **A shape failure says what arrived.** `bad_shape` records the field NAMES present on the chapter and the TYPE of each value, never a value
   or text: `keys=title:string,start:string,end:string,description:string other=1`. **A name is model output and can carry words from the recording,
   so only names on an allowlist are written; any other is counted (`other=N`).** The existing no-content test still enforces it, with its
   vocabulary extended for the type names and the allowlisted names (stated: that test's allowed words changed, its rule did not).
- **Existing tests changed on purpose, all because the behaviour changed deliberately:** the "times as strings" cases (a string of digits used to
  be refused, in `transcription.test.mjs` and twice in `transcribe.test.ts`) now use a clock string, the thing that still refuses, and the new tests
  assert the digit string is accepted; the no-content test's vocabulary as above; and 8 older mutants were re-pointed at the new text (their
  targets moved into the new `attempt` function). No other test was edited, including every one that now sees a retry.
- **Proved:** a string start accepted and stored as a number; `start` read; a clock string refused; a first reply that fails and a second that
  succeeds produces chapters and records the rescue; both failing records both reasons; no retry for a cut-off reply or a failed call; a retry whose
  call fails; the ceiling on the retry at 37 minutes; liveness around the retry; the heartbeat before it; names-and-types-only with a planted marker.
  18 new mutants all caught. **Not proved:** how often the real model is rescued by the retry, or that 37 minutes fits the worker's time with a retry
  (a retry is one more model call of up to the ceiling).

### Audio slice four, part three: flashcards of timed media (7 Nov 2026)

The last generator, and the one whose output PERSISTS: a deck lives on with its due dates, so a bad citation written into it stays wrong across
sessions. Same constraint (`citations.ts`, `slots.ts`, the chunker and the coverage logic untouched), the same two modules (the units and the
database-boundary adapter), no third mechanism.
- **A migration this time** (`20261107131552_flashcards_time_citation.sql`): `flashcards.page` was NOT NULL. It is now nullable, with `start_ms` and
  `end_ms`, and a check that a card carries exactly ONE citation (a page, or a time range, never both and never neither). Existing rows all have a page
  and still satisfy it. **Apply it BEFORE deploying `generate-flashcards`**: the new function writes `page: null`, which the old column refuses. No
  function is redefined, so the verified review queue and the schedule are untouched (`npm run prove:flashcards`, 30 mutants, passes with it applied).
- **Three seams in `generate-flashcards/index.ts`, all inert for a document** (stated as the other two were): `kind` on the source select, a
  `recording: true` flag on the job (rides the handover), and `db = job.recording ? recordingDb(...) : rawDb`, plus the same wrap around the one
  `loadChunks` call that answers capacity, and a 400 for a section scope on a timed source.
- **The adapter learned the deck's tables:** a write to `flashcards` becomes `page: null` with the unit's real `start_ms`/`end_ms` (an unknown unit is an
  error); `flashcard_rejections.chunk_page` is nulled; a card whose QUESTION, ANSWER or EXPLANATION names a page number is not stored (stricter than the
  quiz: Grasp's own explanation is read for as long as the deck lives), so the run does not count it delivered, asks again, and loses the slot honestly
  (`partial`, `cards_not_written`) if it names a page again.
- **The review queue is unchanged, and so is the schedule.** The queue function returns `page`, null for a timed card; the server action
  (`startFlashcardReview`) then reads `id, start_ms, end_ms` for those cards only (`idsNeedingTimes`, `applyTimes`). **A document's deck needs none, so
  the document path makes exactly the calls it always did** (a test pins the guard). The all-cards read carries the times too.
- **UI:** `FlashcardReview` takes `timed` and shows the summary's time chip (never a page chip, never "Page 0"); the all-cards "Source" for timed media is
  plain text that plays the source from there; the deck home, setup form, generating and failed copy and the all-cards line all take the noun
  (`deckCopy`, `deckLine`, `farLine`, `flashcardSetupCopy`, `flashcardsGeneratingCopy`, `flashcardsFailedCopy`, `allCardsLineFor`), each document string
  byte-identical. The locked rule "cards are read-only because each stays tied to the page it came from" holds: for timed media it is tied to the MOMENT.
- **Short files:** the same rule as the quiz, mirrored in `flashcard-request.ts` (the mirroring rule): a count below five is accepted only when it equals
  the capacity; the form offers it ("2 Cards") and refuses only none. **Same caveat as the quiz: the server rule does not know the kind**, so a document
  whose capacity is exactly 3 would accept a hand-sent 3; only the form is limited to timed media.
- **Scope:** only "The whole audio" / "The whole video"; chapters as scope are not ruled and not built; no pages or headings are ever listed.
- **Copy that is mine, flagged:** "Cards written from this audio, each one showing the moment it came from."; "This audio is too short to make flashcards from.
  Try one a few minutes long."; "You can make up to N cards from this audio." / "You can make 1 card from this audio."; "We couldn't work out how many cards
  this audio can make."; the all-cards line "…each card stays tied to the moment it came from."; "Question, answer, source moment and when it comes back".
  Every other changed line is the document's with the noun. **Not changed (Sam's design copy):** the deck's name for a whole source reads "Whole audio ·
  7 Nov" (never displayed).
- **Proved:** 12 glue scenarios through the real index.ts on every write (the deck stores times and a null page, no write carries a page, a round trip
  through the review queue / a replacement, the guard on question and explanation, scope, the short counts, the one-citation check at the schema); 12 node
  tests rendering the real components for each noun; the noun sweep extended to every flashcard string. 16 server mutants (the explanation one survived
  until a test named it) and 34 UI mutants (six survived until source-wiring assertions were added), all caught. **Not proved:** a real deck of audio taken
  through a real review, and the model's cards on a real transcript.

### Audio slice two: squeeze in the browser, and send TWO files (7 Nov 2026)

**PARTLY SUPERSEDED 9 Nov 2026: the heavy ffmpeg path is OFF (`FFMPEG_FALLBACK_ENABLED`, now in `lib/squeeze.ts`), and the second file is a LISTENING COPY made in the browser, not the reader's original. See "Audio slice two, revised". The transcription copy, the length limit and the measurements below still stand.**

Sam hit the 25 MB limit on a 37-minute file and had to shrink it on a third-party website. The size limit is gone; the limit a reader meets is
LENGTH ("This audio is longer than two hours. Try a shorter one."). Audio only: video is a later block.

**THE APPROACH WAS DECIDED AND MEASURED BEFORE IT WAS BUILT.** Two ways to get audio out of a file in a browser:
- **WebCodecs, through Mediabunny** (`mediabunny` 1.65.2, MPL-2.0, ~0.15 MB brotli, zero runtime dependencies): the browser's own decoders and Opus
  encoder, reading the Blob lazily in slices. Coverage: Chrome, Edge, Opera, Samsung Internet and Android Chrome from 94, Firefox DESKTOP from 130 (not Firefox
  for Android), Safari from 26. **Nigeria mobile (StatCounter, Oct 2026): Chrome 68.2%, Opera 19.5%, Safari 9.3%, Samsung 1.1%, UC 0.8%, Firefox 0.6%.** So at
  least ~69% (Chrome plus Samsung) are certain to get the light path, up to ~88% if Opera is mostly Chromium-based Opera (it includes Opera Mini, which cannot
  run it and is not separated in the data), and Safari 26+ adds some of the 9.3%. **Most people get the light path, so it is used, with the heavy tool as fallback.**
- **ffmpeg compiled to WebAssembly** (`@ffmpeg/core` 0.12.10): **32.2 MB raw, 10.2 MB gzip, 9.3 MB brotli (jsDelivr serves brotli), plus a 112 KB loader.** It
  lands on the FIRST audio upload of whoever needs it, on mobile data, so it is used only when the light path cannot decode the file or this browser cannot encode
  Opus. Single-threaded. Measured in Chrome on this Mac: ten minutes of audio in 8.7 s; **NOT measured on a phone** (expect several times slower, so a two-hour file
  may take many minutes there). **The core is built `--enable-gpl` (GPL-2.0-or-later; x264 and others, none used here): serving it to users' browsers is
  distribution under the GPL, a licence question for SAM to settle before this ships; `FFMPEG_FALLBACK_ENABLED` in `lib/squeeze-ffmpeg.ts` turns the heavy path
  off in one place** (stragglers then get "can't read"). It loads from a pinned jsDelivr URL with its SHA-256 checked, in an inline worker, with the input mounted
  by WORKERFS (not copied into wasm memory). If the CDN cannot be reached the reader gets "Grasp can't read this file": there is no ruled sentence for that.

**What is produced:** mono, 16 kHz (what Groq transcribes at), Opus at 24 kbps, in OGG (Groq's page lists ogg and webm and not bare Opus). **Measured in a real
Chrome (`npm run check:squeeze`, not in `verify`): a TWO-HOUR input squeezes to 20.4 MB (the cap is 25 MiB) in 57 s, with a peak JS heap of 87 MB for a 230 MB
input, with real progress; two hours and a minute is refused in 0.1 s before any work; real speech (macOS `say`, 16 s) came out at 47 KB (~23 kbps).** Inputs proved:
WAV mono and 44.1 kHz stereo, AAC in M4A (both Mediabunny-written and `afconvert`-written), FLAC, and Ogg/Opus again. **NOT proved: MP3 (no sample or encoder here), that
Groq accepts this Ogg/Opus (no Groq key on this machine: the first real upload is the proof), any browser but Chrome, any phone.** The check was itself proved: with the
bitrate raised it fails (55.8 MB for two hours).

**TWO FILES.** `createAudioUpload` signs `{user}/{source}/squeezed.ogg` and `original.{ext}`. The squeezed copy goes up FIRST and transcription starts on it at once; the
original follows in the background (`lib/original-upload.ts`, module-level so it outlives the upload screen) and is what the player plays. `sources` gained (migration
`20261107183313_audio_two_files.sql`): `transcribe_path` (the squeezed copy; `transcribe-source` reads it when set, else `storage_path`), `original_state`
('uploading' | 'ready' | 'failed', null for a document and for older audio) and `original_state_at`. `storage_path` is unchanged: the original.
- **A failed or abandoned original leaves a source that works for everything but playback, and says so** (`OriginalNotice`, `lib/original-state.ts`). The page tells four
  situations apart: there, still uploading (in this tab, or started under ten minutes ago elsewhere), left behind (a row that says 'uploading' that this tab is not carrying and
  is older than ten minutes: the reader closed the tab) and failed. For the last two it says playback is unavailable, that transcript/chapters/summary/quiz/flashcards still
  work, and offers "Choose the file again" (same-size check, then upload to the same path; the server marks it 'ready' only if the object is really there and the size matches).
  Leaving the tab mid-upload is warned about (`beforeunload`).
- **The original's size is bounded by SUPABASE, not by Grasp.** The `sources` bucket sets no limit of its own; the project's global file size limit applies (50 MB on the free
  plan). A larger original (a 37-minute WAV is ~390 MB) will fail to upload and the source will say it cannot be played; the transcript is unaffected. There is no resumable (TUS)
  upload, so a large original on weak mobile data is fragile. Both are for Sam to weigh; neither can be fixed here.
- **`transcribe-source`:** a squeezed copy over 25 MB means the AUDIO is too long and says so in the ruled words; a source with no squeezed copy keeps the old size checks and
  the old sentence. The original's `size_bytes` no longer blocks a source that has a squeezed copy.
- **Deleting a source removes both objects.**
- **Deploy order: migration first.** The source page selects `original_state` and `original_state_at`; a column that does not exist is a PostgREST 42703 that 404s every source page.
- **Existing tests changed on purpose, both because the limit went:** `lib/upload.test.mjs` (`maxBytesFor("audio")` was the 25 MB cap, now unbounded) and `lib/upload-status.test.mjs`
  (the screen had to contain "That's too big for now — try an audio file under 25 MB.", which must no longer be there). No other test was edited.
- **Copy that is mine, flagged:** "MP3, M4A, WAV, FLAC or OGG, up to two hours." (the picker's line); the original-upload notices ("The original is still uploading", "This audio can't be
  played yet", their bodies, "Choose the file again", "That doesn't look like the file you uploaded. Choose the same one.", "That didn't upload. Try again."). The ruled copy ("Getting your file
  ready", "Squeezing it down so it uploads quickly.", the too-long and unreadable lines) is verbatim. The notices say "audio" literally: they are shown for audio sources only.
- **Proved:** `check:squeeze` (real Chrome, both paths); 16 + 8 node tests (the two-hour budget, the words, the heavy path's arguments, log parsing and pinned digests, the order of the upload
  screen, the playback state machine and its honesty, the verification of the original); 7 glue scenarios (a squeezed copy transcribed as audio.ogg; a failed or unfinished original leaves a whole
  transcript; any original size; the cap; a missing squeezed copy is not replaced by the original; a document is untouched); 6 server mutants and 44 client mutants, all caught (six survived until
  tests named them). **Not proved:** a phone, a slow connection, Safari, Firefox, Groq's acceptance, and the whole flow in a signed-in session (no credentials here).

### Audio slice two, revised: the ffmpeg path is off, the second file is a listening copy, the Chapters tab is live (9 Nov 2026)

Three rulings by Sam, built together. **They supersede the matching parts of "Audio slice two: squeeze in the browser, and send TWO files"**
(the heavy path being shipped, the second file being the reader's original, and the 7 Nov notices' wording); what that section says about
the transcription copy, the length limit and the real-Chrome measurements still stands.

**1. The ffmpeg fallback is OFF, by one constant, and the code stays.** `FFMPEG_FALLBACK_ENABLED` is `false` in `lib/squeeze.ts` (it moved
there from `squeeze-ffmpeg.ts`, next to the gate that reads it; nothing in the heavy path reads it any more). Why, in Sam's words: it
serves browsers WebCodecs misses, which on Nigerian mobile is essentially Firefox on Android at 0.6%, and nobody there uses it; against
that, a silent 9 MB download onto someone's mobile data at their first upload, and a GPL question in a product he intends to pitch.
Shipping it later is that constant (and the licence question settled first). Forcing `engine: "ffmpeg"` bypasses the flag, so
`npm run check:squeeze` still proves the code behind it (60 s and 10 min through it, too-long, not-audio) while it is off.
- **A browser without WebCodecs is told so, blaming the BROWSER**: "Grasp can't open audio in this browser. Try Chrome, Edge or Safari."
  (`SQUEEZE_COPY.unsupportedBrowser`, `UnsupportedBrowserError`). **FLAGGED, mine in the exact words:** Sam said "something like"; and it points a
  Safari that is too old at Safari, because the code cannot tell an old Safari from a new one.
- **Asked as early as possible: when the audio tab is chosen, before the file picker** (`canOpenAudioHere()`; the picker is disabled and the
  sentence shown). The squeezer asks again at the point of use, so a drop or a click in the few milliseconds before the answer is told the
  same thing, with nothing done to the file. A document never asks. If the browser CAN do the work but not read THIS file (a codec it cannot
  decode), it is still the file that is "unreadable": that is true of the file, and the fallback is off.

**2. The second file is a LISTENING COPY the browser makes, not the reader's original.** The original was capped at 50 MB by the storage plan,
so a large file transcribed fine and then never played. Now the small copy goes first and transcription starts on it (unchanged), and a
copy Grasp makes follows in the background at a quality comfortable for speech and a size that always fits. The reader keeps their own
file; Grasp is a study tool, not a storage locker. Everything else about the two-file flow stays: background, module-level, survives the
screen unmounting, `beforeunload` warning, the honest "can't play yet" path as the safety net (it should now almost never fire).
- **What it is (`LISTEN` in `lib/squeeze.ts`): mono, 48 kHz, Opus at 28 kbps, in WebM.** WebM and not Ogg because Safari plays Opus in WebM
  (17.4 and up, consistently) and has not been shown to play it in Ogg (WebKit bug reports; I did not test Safari). Made in the browser by the
  same pipeline as the other copy (`makeListeningCopy`, another profile), decoding the reader's file a second time, in the background.
  A WebM written to memory has a duration and cues: Chrome's `<audio>` loads it with the real length and SEEKS (checked).
- **THE TWO NUMBERS Sam asked for, measured in a real Chrome on two real hours (`npm run check:squeeze`):**
  - **Bitrate 28 kbps; a two-hour input makes 25.9 MB, 52% of the 50 MB storage limit** (the bar is under 60%). 32 kbps was the first choice and
    measured 29.6 MB (59% on synthetic audio, over 60% on real speech): not "well under", for a difference nobody can hear in speech, so it was
    refused on its own bar once measured. Real speech (macOS `say`) came out at an effective 27.0 / 30.1 / 33.3 kbps for targets 24 / 28 / 32.
  - **Could ONE file have served both transcription and playback? Almost, and not comfortably.** WebM at 24 kbps, two hours, is **22.5 MB: it
    fits Groq's 25 MB cap**, with about 10% to spare. 28 kbps is 25.9 MB: **over by 4%**. The highest WebM rate that fits is about 26.5 kbps. So a
    single file would have to sit at 24 to 26 kbps, with margins that a long, busy recording could erode (real speech ran about 3% above the
    synthetic figure). Whether 24 kbps is comfortable to LISTEN to is a matter of ears, and is Sam's to judge before the simplification is put to
    him: `SQUEEZE_SAMPLES_DIR=<dir> npm run check:squeeze` writes the same 22-second passage of real speech at each rate (the transcription
    copy, 24, 28 and 32 kbps) to listen to. A set was written to `Claude outputs/listening-samples/`.
- **The container's framing was under-estimated, and the real encode said so.** The estimate used 1.03 (measured for Ogg) for both. WebM spends a
  block header on every 20 ms packet and measured 1.08 to 1.09 at these rates, so the estimate came out 4% under what an encode weighs. The
  overhead is now a field of each profile (Ogg 1.03, WebM 1.10, rounded up), and a test holds the estimate at or above every real encode measured.
- **The server side:** `createAudioUpload` signs `listen.webm` (not `original.<ext>`) and still sets `size_bytes` to the size of the reader's OWN
  file, which is how "choose the file again" recognises the file they brought. `finishOriginalUpload(sourceId, uploaded, bytes)` is `ready` only
  when the object exists and is EXACTLY the size the browser says it sent (the file is no longer the reader's, so its size is no longer compared
  with theirs). `createOriginalTicket` points an older source (whose path is an `original.m4a`) at `listen.webm` in the same folder, so a WebM is
  never written under another format's name. **Names kept on purpose:** `original_state`, `original_state_at`, `finishOriginalUpload`,
  `createOriginalTicket` and `OriginalNotice` keep the "original" they were born with: renaming a column and every reader of it is a migration for
  no behaviour. They now mean "the playback file"; each file says so at its top. `lib/original-upload.ts` became `lib/listening-copy.ts`, because
  that one's job changed.
- **No migration and no Edge Function change.** `transcribe-source` never knew what the second file was.
- **Copy that is mine, flagged:** the two notice titles and bodies are reworded for a file that is no longer an upload of the original: "Playback is
  still being prepared" / "You can read the transcript and use the summary, quiz and flashcards now. Playback will be ready when it finishes. Keep
  this tab open until then." / "Its copy for playback didn't finish, so there is nothing to play. The transcript, chapters, summary, quiz and
  flashcards all still work." ("This audio can't be played yet", "Choose the file again" and the other two lines are unchanged.)
- **Existing tests changed on purpose, all because the behaviour changed deliberately:** `lib/squeeze.test.mjs` (the profile gained `container` and
  `overhead`; the upload screen now calls `prepareListeningCopy` and passes `contentType`; the server action signs `listen.` not `original.`; the
  source-text check read `original-upload.ts`, now `listening-copy.ts`) and `lib/original-state.test.mjs` (the two notice wordings, and the
  server check that compared the object's size with the reader's file now compares it with what the browser sent). Nothing else was edited.
- **Not proved:** Safari and Firefox playback of the WebM (none here), a phone (the second decode competes with the page for CPU in the background),
  and the whole flow in a signed-in session (no credentials). The listening copy needs a second full decode, so a two-hour file costs about another
  minute of work on a desktop, in the background, after transcription has started.

**3. The Chapters tab updates itself.** Sam's report: after uploading, the tab showed nothing until a reload. **Cause:** the source page is rendered
once on the server, and a transcript lands first with its chapters written seconds later (the row only says `ready` after the chapters step). A
reader who opened the source in between was handed a snapshot with the words and no chapters, and the tab told them Grasp "couldn't divide" the audio:
a claim about a step that had not finished, shown as though it had failed, and never corrected until they reloaded. The summary panel has watched its
row from the start; the player did not. **Fix:** `MediaReaderLive` watches the TRANSCRIPT row of this source (`useWatchedRow`, only while it is pending)
and when the row settles asks the server for the page again in ONE request (`router.refresh()`, once: `createRefreshOnce`), which keeps the tab the
reader is on and the audio that is playing. The pure decisions live in `lib/transcript-live.ts` (`isTranscriptPending`, `isTranscriptSettled`,
`shouldRefreshForRow`). `MediaReader` takes `pending` and says "not yet" instead of "couldn't" while the work is going.
- **Copy that is mine, flagged:** "Grasp is dividing this audio into chapters. They will appear here." and "Grasp is still writing this audio down. It
  will appear here." (with the source's own noun). A transcript that is `paused` is not pending: that is the reader's to resume, not a wait the page
  can end.
- **Tests that fail on the old behaviour** (`components/MediaReaderLive.test.mjs`): the empty tab says "not yet" and not "couldn't" while pending
  (both tabs); the real `createRowWatcher` is driven through processing, then ready, delivered twice (an event and a poll), and the page is fetched
  again exactly once; a dropped socket is covered by the poll; the page passes `pending` and the reader watches `transcripts` filtered to this source
  only while waiting. 79 UI-side mutants in all (the ruling-1 gate, the early check, the listening copy and its server checks, and the live Chapters wire), all caught;
  the one that survived at first was the Transcripts tab's line, which a render could not reach until the reader took an `initialTab`. The
  mutation script for those lives in the session scratchpad, not the repo.
- **Not proved:** the live update against a real session (no credentials here): open a source while it is still being made and watch the Chapters tab
  fill in without a reload.

### Audio: the player and the tabs are pinned (9 Nov 2026)

Sam, after using the transcript view on a 37-minute file: the PLAYER and the Chapters/Transcripts tab pair stay at the top of the content
area and the lists scroll under them. **`MediaReader` only: the document reader, `SourceBody`, `PdfDocument` and `DocumentText` are untouched**
(pinned by a hash in `components/MediaReaderPin.test.mjs`, so a change to them fails there and is made on purpose).
- **Shape.** One wrapper (`data-media-pin`) round the player card and the tab pair; the lists, the notice about the file and everything else
  are where they were. The title is NOT pinned (Sam named only the player and the tabs, and the page header already carries it); the reader is
  not given a title. The notice (`OriginalNotice`) scrolls away with the content.
- **It is `position: sticky` inside the pane's own scroller**, so seeking, the tabs and the live chapter refresh are the same elements with
  the same wiring: a refresh keeps the scroll position and the audio, as before.
- **The ground is `bg/white-0`, the pane's own token**, so text scrolling under it cannot show through in either theme (hit-tested in the
  browser: the pinned box is the element at every point of its height, light and dark). No border, shadow or blur, so a short transcript with
  nothing to scroll looks as it did. `z-5`, above the rows and below the page header (`z-10`).
- **The top.** Below `lg` the title is outside the scroller and the top is 0. From `lg` it sits under the sticky page header:
  `calc(var(--source-header-h,16px) - 16px)`, because `--source-header-h` is the header's height plus the 16px of air `SourceBody` adds
  (`readingTop = chromeHeight + 16`). **That 16 is one number in two files**, and a test holds both.
  **A sticky element sticks inside its scroller's padding**, which cost a wrong measurement before it was understood: the real pane's scroller
  has no padding of its own (its padding is on a div inside), which is what lets the pinned area reach the edge. The test pins that class
  string, and the style guide's fixture is built the same way.
- **Only where there is room.** `[@media(min-height:560px)]`: in a window under 560px tall a pinned player would leave a sliver for the list,
  so it scrolls with the content there. Measured at 360x640 the pinned area is 188px, a third of a 640px-tall phone's content area (22% of an 844px
  one); `check:overflow` is clean at 360 and 390. The player card is tighter below `sm` (smaller padding and gaps).
- **A row scrolled to must not end up behind the player.** Every row carries `scroll-margin-top: calc(var(--media-pin-bottom, 0px) + 8px)`, and
  `--media-pin-bottom` is MEASURED (the pinned area's top plus its height; zero when nothing is pinned) and kept current by a `ResizeObserver` and
  the window's resize. Checked in the browser: a chapter row and a transcript row scrolled to land exactly 8px below the pinned area, in both
  themes. **Nothing in the player scrolls a row on seek today**: tapping a timestamp seeks the audio and does not move the list, so this
  margin is for any scroll-to (the browser's, or a later one) and not something a seek currently exercises. Say so if Sam expects the list to
  follow the playing line: that is not built.
- **Not proved:** the real source page (no credentials here): the style guide's fixture is the pane in miniature, not the page, so the header's
  measured height and the mobile top bar are exercised only by reasoning and by the test that pins the `+ 16`. A phone, and Safari's handling of
  sticky inside an overflow scroller (long-standing, but not seen here).
- **Tests:** 11 in `MediaReaderPin.test.mjs`; 25 mutants of the layout and the document files, all caught; the full glue mutation pass is
  unaffected by this change and was run to completion before the commit.

### Audio: the active transcript line is orange in light (9 Nov 2026)

Sam: in dark the line being spoken goes white, clearly visible, and stays as it is; in light it goes black, "against the normal text nobody can
tell which line is active". The highlight was muted text to full-strength ink, which is grey to white in dark and grey to black in light.
- **Light only: the active line takes `orange/600`** (`#c83f04`, Figma 01-Foundations, Light). It is the LIGHTEST step of the ramp that reads as text
  on `bg/white-0`: **5.04:1** (and 4.62:1 even on `bg/weak-50`). 500 is 3.16:1 and 400 is 2.78:1, the same reason the in-panel buttons went dark in October;
  700 passes with room but is heavier than it needs to be. The ramp was read from Figma with a read-only script; **nothing in Figma was touched.**
- **Dark is unchanged**: the class is `text-orange-600 dark:text-text-strong-950` (`ACTIVE_LINE` in `MediaReader.tsx`), so dark keeps exactly the
  token it had, white on `#18181b`. Verified in the browser: light `rgb(200, 63, 4)` against muted `rgb(82, 88, 102)`; dark `rgb(255, 255, 255)`
  against muted `rgb(153, 160, 174)`.
- **A token the code did not have.** `--orange-600` is added to `globals.css` with the ramp's own values, `#c83f04` light and `#e97135` dark, and
  mapped into the theme (`text-orange-600`). The dark value is declared for the ramp's sake and nothing uses it.
- **The precedent, as it really is.** Read aloud on a document marks the current sentence with an orange tint BAND (`::highlight(grasp-read)`,
  `orange/500` at 22% light and 30% dark, ink `text/strong-950`), and the word inside it at 55%; it is not purple. (`purple/200` is the avatar accent
  and nothing else.) So "orange" already means "this is the line right now", and the transcript now says it in the same colour family. It is
  ink and not a band because the brief was a deeper orange ink for the line; a band behind the line would be the closer match to read aloud, and
  it would change dark too unless it were kept to light. Not built.
- **Nothing else about the transcript view moved**: the list, the chips, the row spacing, the scroll margin, and which line is active are as they were.
- **Tests** (`components/MediaReaderActive.test.mjs`, 6): the exact classes for the active and the muted line; dark's token unchanged; 600 is the
  lightest ramp step at 4.5:1 on white and 500 is not (computed from the Figma values, recorded in the test); the token is the ramp's exactly, in both
  themes, and wired into the theme. 11 mutants, all caught. **Not proved:** the live line against real playback (the style guide's first line is
  active at position 0); a person's eye on it.

### Audio: the player's menu, and choosing a range, part one (10 Nov 2026)

Sam's frames `Audio Edit` (5598:17366; the menu is 5598:17582) and `Audio Trim Audio` (5598:17734), AUDIO-VIDEO-UI.md 2.5 and 2.6. **Part one is the menu,
choosing the range, and remembering it. What a range DOES (it scopes summary, quiz and flashcards) is part two and is NOT built:** today a range is stored and
shown and nothing reads it. A range scopes generation and nothing else: the file is not cut, nothing is re-encoded, no source is made, and the chapters and
the transcript stay whole (a test renders both tabs with a range applied and counts the rows).
- **The menu.** The vertical dots at the player bar's far right (`more-vertical`) open a card over the player with exactly two items, in order: **Select Part**
  (scissor) and **Delete** (red, trash). `components/MediaMenu.tsx`: Escape and a press outside close it, arrow keys move between items, focus goes to the
  first item and back to the dots. **Delete is the Library's Delete**: `MediaReaderLive` hosts the SAME `DeleteSourceDialog` (a hash pins it unchanged) and
  calls the SAME `deleteSource` (one delete in `actions.ts`, a test counts it), with the same confirm and the same cascade; afterwards it goes to `/library`
  and refreshes the sidebar. The menu only ASKS; the dialog confirms. The dialog names what exists, built from the same rows the Library uses (the activities
  that exist, and the transcript, which is not an activity).
- **Two icons exported from Figma, with Sam's say-so** (asked, then downloaded): `scissor.svg` (5598:17599) and `delete-02.svg` (5598:17614). The only edit is the
  baked stroke swapped for `currentColor`; the scissor was exported as the inner vector of its 20px box, so it is given the full 20x20 canvas (offset 1.4583,
  from the frame's own inset). `Icon` has both names. The orange/400 ramp step is now in `globals.css` in both themes (dark `#ff9a68`; hover/primary has its own
  dark value and does not read it).
- **The range.** Select Part puts two orange handles on the scrubber, draws the chosen stretch solid between them, and shows `From* [ ] To* [ ] Select Part
  Clear` under the player (`components/MediaRange.tsx`). Both times are required. **One draft, two views** (`lib/media-range.ts`): the fields' TEXT is what was
  typed, the handles stand at the last times that were valid; typing moves the handles whenever the text is a time, dragging rewrites the text, so they cannot
  disagree (a randomised test runs 400 sequences of typing, dragging and leaving a field and checks it). Times are `m:ss`, `mm:ss`, `h:mm:ss`; **a bare "90" is NOT
  parsed** (it could as well be 90 minutes). Handles snap to the second, cannot leave the file and cannot cross; a field left half-typed goes back to its handle's
  time. Keyboard: arrows move a handle a second (ten with Shift). The layer over the scrubber ignores the pointer and only the two handles take it, so pressing the
  track still seeks. **Seeking, the pinned header, the live refresh and the active-line highlight are untouched** (the scrubber is still the same native input).
- **Cannot be applied** (`checkRange`, one function used by the screen, the action AND mirrored by the table): "to" before or equal to "from"; outside the file
  (past its length, or before 0); not whole numbers; no known length. Select Part is off until there is something to apply, and a line says which way a
  complete pair is wrong. The same rules are in the database (below), so neither side can store what the other would refuse.
- **Remembered with the source, never hidden.** Migration `<timestamp>_source_range.sql`: `sources.range_start_ms`, `sources.range_end_ms` (nullable integers) and
  constraint `sources_range_valid`: both set or both null, `range_end_ms > range_start_ms`, `range_start_ms >= 0`, and inside `duration_ms` (a range needs a known
  length). One range per source, on the source row, so it goes with the source on delete (no extra cascade, and a test deletes one). `setSourceRange(sourceId,
  range|null)` validates against the stored length with `checkRange`, audio only, and says "saved" only over a row that changed. **Whenever a range is applied, its
  handles and its From/To row are on screen from the first render** (a test renders it with no interaction); Clear removes both and puts the media back to full length.
  **Order to deploy: the migration FIRST.** The source page now selects the two columns, and a column that does not exist is a PostgREST 42703 that 404s every
  source page (the same trap as `sources.outline`).
- **Defaults and choices that are MINE, flagged.** Select Part starts from the WHOLE file (From 0:00, To the end) and narrows from there; Select Part is off when the
  draft equals what is applied, and when nothing is applied and the draft is the whole file (that is no range); Clear exits the mode (no handles, no row) after
  forgetting an applied range; a Clear or Select Part that fails to save is NOT shown as done. Copy, all mine because none was drawn: "To has to be after From.",
  "That reaches past the end of the audio." (the source's own noun), "Use a time like 1:30.", "Couldn't save that part. Try again.", the dots' name "More
  options", and the handles' names "Part starts at" / "Part ends at".
- **Where it departs from the frames, each with its reason.** "Select Part" is orange/600 ink (5.04:1), not the frame's orange/500 (3.16:1 on white fails for text), the
  same step the active transcript line took; the Delete label is `state/error/text`, the token the Library's Delete uses (the frame draws red/500, 3.35:1), with the
  trash taking the same colour; the menu card is radius 14 with a hairline (the frame draws 16 and none; in dark the hairline is what separates it); the fields are on
  `bg/weak-50` like every other field (the standing ruling) where the frame draws white with a border; the handles are 24px tall where the frame's are 51 (this scrubber
  is a thin row, not a bar); the first menu row is highlighted on hover and focus (the frame draws it highlighted at rest). The chosen stretch uses `bg/strong-950`,
  as drawn, which inverts to white in dark.
- **The pinned area gets taller with the row in it, so it asks for more room.** Measured at 360 wide with the real pane's width: the row is two lines, 88px, and the
  pinned area is **298px**, about 40% of a 740px phone. Rather than eat the list, **with a range showing it pins only in a window 760px tall** (560px without one); on
  a short window the area scrolls with the content. A laptop window under 760px tall therefore stops pinning while a range is showing: say so if that is wrong.
- **THE STACKING BUG A TEST COULD NOT HAVE FOUND.** The first build had the menu's box centred with a CSS transform, which made the box its own stacking context, so
  the menu's own z-index only ordered it inside that box, and the later, positioned scrubber painted over it and swallowed the clicks on Select Part (a real click did
  nothing; a script's `.click()` worked). Found by hit-testing the point in a browser; fixed with `z-20` and no transform; a test pins both. The lesson stands with the
  hash and the hit-test: a control that is drawn and wired can still be unclickable.
- **Seen in passing, NOT changed (audio is verified):** in the Chapters tab the timestamp chip stretches to the full width of the list (the chapter row is a column
  without `items-start`; the Transcripts rows have it). A one-class fix if Sam wants it.
- **Handle alignment caveat.** The handles' track is inset 8px each side, which is where Chrome's native slider thumb (16px) travels; Firefox's and Safari's thumbs are
  wider, so at the very ends the playhead can sit a few pixels off a handle there. The handles agree with the fields and each other everywhere.
- **Proved.** `lib/media-range.test.mjs` (15), `components/MediaRange.test.mjs` (24), a pin test for the taller gate, and `_testing/source-range.test.ts` (10 real-schema
  checks of the constraint in PGlite; 8 mutants of the constraint's clauses all caught). 63 UI and wiring mutants (the rules, the row, the handles, the menu, the
  reader, the live wrapper, the page, the action) plus 3 for the gate, all caught after four survivors were closed (the minimum range compared against itself, the
  emptied-field check covering only To, the blur-to-settle wiring, and whether Select Part is offered at all). Driven in a real browser in light and dark at desktop
  and at 360 and 390: the menu, Select Part, typing, dragging, applying, a time before From, a time past the end, a half-typed field on blur, and Clear.
  **Not proved:** the real source page (no credentials here; the style guide holds the same components with stub handlers that never reach the server), the delete
  flow end to end through the real dialog and action, `setSourceRange` against real PostgREST, a finger dragging a handle on a phone, and Safari or Firefox.
- **Existing tests changed on purpose, both because the behaviour changed deliberately:** `components/MediaReaderPin.test.mjs` pinned `<MediaReaderLive>`'s output as
  `<MediaReader {...reader} />`; it now also hands the reader its menu's two functions, so the assertion reads `<MediaReader {...reader} range={range} onDelete=...`.
  And the pin test gained the taller-window case. Nothing else was edited.

### Audio: a range scopes generation, trim part two (10 Nov 2026)

A range on a source ("Select Part", `sources.range_start_ms`/`range_end_ms`) now means **generate from THAT STRETCH ONLY**, for summary, quiz and flashcards.
It scopes generation and nothing else: the transcript and chapters stay whole, the file is not cut, no source is made. `citations.ts`, `slots.ts`, the chunker
and the coverage logic are UNTOUCHED.
- **The seam, and why there.** Where the transcript becomes units: `buildTranscriptUnits` filters the segments to the range BEFORE cutting units, so units, chunks,
  slots, coverage and citations run unchanged over what remains. `loadRecordingUnits(raw, sourceId, range)` is the one door every generator and every capacity
  answer already went through. **I looked for a cleaner seam and did not find one**: filtering after the units would cut a unit in half, and filtering chunks
  would change what `slots.ts` slices.
- **THE RULE FOR A SEGMENT ON THE BOUNDARY (chosen, and why).** A segment is IN only if it lies WHOLLY inside the range, **give or take 1.5 s at each edge**
  (`RANGE_SLACK_MS`, `inScope`); it is never cut. A segment that reaches more than the slack past an edge is OUT, whole. Because the reader picks to the second and a
  segment ends between seconds, the common straddler (a fraction of a second over) is IN. **Why not "any overlap" or "more than half in":** both can put a citation
  (and words the reader did not select) several seconds outside the part, up to a whole segment, which breaks "never somewhere they did not select". **The cost, said
  plainly:** a segment straddling an edge by MORE than 1.5 s is left out even if most of it was inside, so a pick can lose up to one segment at each end. A unit
  built from what is in starts at its first segment's own start and ends at its last one's own end, so a citation is outside the part by at most the slack.
- **What each `index.ts` changed (all three, the same shape).** (1) The `sources` select also reads `range_start_ms, range_end_ms`. (2) The range is read ONCE at the
  start of a run (audio only; a document has none) and carried on the job as `range`, next to `recording: true`, so **a handover cuts the transcript exactly as the run it
  continues, even if the reader changes the range meanwhile** (tested by changing it inside the handover). (3) `loadRecordingUnits` is given that range, in the run and
  in the capacity answer. (4) The claim records `scope_start_ms`/`scope_end_ms` on the activity: what it was BUILT FROM. (5) A resume refuses to continue a run cut another way.
- **A resume never mixes cuts.** The summary's "Try again" on a partial is a resume; it continues from a cursor into the unit list of the run it continues. If the part
  was picked, changed or cleared since, `sameScope(prior, range)` is false and it **starts again, from scratch, over the part picked now** (otherwise: sections cited from
  the old part beside sections from the new, and a cursor into a list that is no longer the same list). Quiz and flashcards resume only when a request sends `resume: true`
  and **nothing in the product sends it** (grep), so for them it is unreachable from a screen; the server still answers `409 range_changed` and touches nothing.
- **Migration, and the ORDER.** `20261110134044_activity_scope.sql`: `activities.scope_start_ms`, `scope_end_ms` (nullable, both-or-neither, `end > start`). Null is the whole
  file (every activity there has been, and every document's). **Apply it BEFORE deploying the three functions**: they now select those columns from `activities`, and a missing
  column is a PostgREST 42703 that fails the start. Then deploy `generate-summary`, `generate-quiz`, `generate-flashcards`, then the app.
- **Too short, honestly.** The rule already in place, unchanged: a part that holds no segment is `no_text` (409) for a quiz and a deck and a failed `no_text` summary, with no
  model call; a part that holds a little reports its real capacity (a few: offered, and a bigger ask is `exceeds_capacity` 422 naming how many it can); only none is refused.
  Said in the part's own words now (below).
- **The picker and the range cannot disagree.** `mediaTopics(noun, range)`: with no range it reads "The whole audio", as it always did; with one it NAMES THE STRETCH ("The part
  from 0:20 to 0:50") and is still the only option. Every sentence on the forms that said "this audio" says "the part you picked" / "that part" while one is set
  (`part` flag, default false: every existing string is byte-identical, pinned). The capacity is asked AGAIN when the part changes (`rangeKey` is in the question's key), a
  quiz or deck of a part is NAMED for the part, and after Select Part or Clear the player fetches the page again (`router.refresh()`), so the panels learn the new range in
  one request. The generator reads the range from the source itself; what the client sends is unchanged.
- **Copy that is MINE, flagged:** "The part from 0:20 to 0:50"; "Questions written from the part you picked, each one showing the moment it came from." / "Cards written from..." /
  "A summary of the part you picked, with every point linked to the moment it came from."; "That part is too short to make a quiz from. Pick a longer one." (and "...flashcards...");
  "You can make up to N questions/cards from that part." / "1 question"; "We couldn't work out how many questions/cards that part can make."; and the summary's "The part you picked has no
  words in it. Pick a longer one, or clear it to use the whole <noun>." (not "no transcript yet": there is one).
- **The small fix.** The Chapters tab's timestamp chip stretched the width of the row because the chapter row is a column; `self-start` on the chip (one class) makes it hug its text. Measured:
  43px in a 720px row.
- **NOT done, and a gap to rule on.** An activity made BEFORE a range was picked or changed is NOT re-scoped and the screen does not say what it was built from: the scope is recorded on the
  activity now, but nothing reads it back (the History lines still say "made from this audio"). Changing the range does not touch an existing summary, quiz or deck; it is the NEXT generation
  that uses it. A range changed WHILE a run is going does not affect that run (it is pinned).
- **Proved.** `_testing/recording-range.test.ts` (18 scenarios, through the real functions): no range is cut as always; a summary, a quiz and a deck cite only inside the range and the model is never shown a segment
  outside it; the boundary rule at every edge with real fractional times; transcript and chapters untouched; too short refused or offered; resume allowed when unchanged and not when changed (summary: starts again over the
  new part and nothing from the old cut is left; quiz and deck: 409); handover pinned; a document records no part. `transcript-range.test.mjs` (8, with 300-run property tests: every unit inside the range within the
  slack, nothing inside left out, nothing outside let in; and the function and the browser agree what a range is). `MediaRangeScope.test.mjs` (11). **28 server mutants (`npm run mutate:glue "range:"`) and 24 screen
  mutants, all caught.** Driven in a real browser in light and dark: the picker with and without a part, and the chip. **Not proved:** the real model's output over a part; `scope_*` against real PostgREST; the
  whole flow in a signed-in session (pick a part, then generate: do the citations land inside it?); the refresh round trip after Select Part.
- **Existing tests changed on purpose, each a pin on text this change moved:** `transcript-units.test.mjs` (the job is `{ recording: true, range }`); `RecordingQuiz`, `RecordingFlashcards` and `RecordingSummary` tests
  (the copy functions take `part`; the picker takes the range); `MediaRange.test.mjs`, mine from part one (the live wrapper refreshes after a save; the page reads one `pickedPart`). Nothing else was edited.

### Video: audio with a picture, and the picture never leaves the machine (10 Nov 2026)

**SECOND PASS THE SAME DAY OVERTURNED PARTS OF THIS SECTION: read "Video, second pass" below it. Where a line here is overturned it says SUPERSEDED. The first thing it overturned was a CLAIM: this section said the video is never uploaded, and the listening copy held the video.**

Sam's four rulings, built; **unverified by a person**. Frames `Video - upload` (`393:5550`), `Video - Uploading` (`393:14472`), `Video - Uploaded chapter`
(`393:14918`), `Video - transcripts` (`393:15194`), light and dark (`5600:31180`, `5600:32965`, `5600:33415`, `5600:33693`).

1. **THE VIDEO IS NEVER UPLOADED.** Not to Supabase, not anywhere. It plays from the file on the reader's own disk through a `blob:` URL that points at the File itself
   (nothing is read into memory or sent), so playback is instant. A test fails if `uploadToSignedUrl` is ever given the file on the video path, if the server grows a path for
   the video, or if the local-file store touches storage, a cookie or the network.
2. **What IS uploaded is what audio uploads, plus a thumbnail:** the squeezed sound (transcription), the listening copy (a WebM the browser makes; **SUPERSEDED: it was NOT sound only, it carried the video re-encoded to VP9, found and fixed in the second pass**), and ONE frame
   (`thumbnail.jpg`, `sources.thumbnail_path`, migration `20261110160709_source_thumbnail.sql`). The frame is taken `THUMBNAIL_AT_SECONDS` (3) in, never 0:00; a frame
   whose mean brightness is under `DARK_MEAN` (14) is passed over for a later candidate (8, 15, 30 s, clamped inside a short clip), and if all are dark the brightest is kept.
   `thumbnail_path` is set only after the object is verified present and exactly the size sent (`finishThumbnailUpload`), so a row never points at nothing; a failed
   thumbnail costs the picture and nothing else.
3. **A later visit:** the thumbnail is the poster and Sam's sentence sits under it, verbatim: "Your video stays on your device. Grasp keeps the sound and what it learned.
   Choose the file again to watch it." plus the existing "Choose the file again" button. **The sound still plays** (from the listening copy, under the thumbnail), which is
   what "Grasp keeps the sound" means on screen. Choosing the file again is NOT an upload: it is checked against the one brought (`sameVideo`: the same size AND, when the
   browser can say, the same length within 1.5 s; the size is checked first so a different file is called different and not unplayable) and handed to the player;
   playback is instant and the reader keeps their place (position and play state are carried across the change of source). If the sound's listening copy never arrived
   (`original_state` not ready), the file in hand also remakes it in the background, so one choosing repairs both. The audio notice (`OriginalNotice`) is not shown for a video.
   The file lives in `lib/local-media.ts`, module state, for as long as the tab is open: **a reload, a new tab or a later visit finds nothing**, which is the design.
4. **SUPERSEDED (the player now overlays its controls and PINS; see the second pass).** ~~THE PICTURE COLLAPSES WHEN SCROLLING, by scrolling.~~ **(was:)** It sits ABOVE the pinned wrapper (the bar and the tabs) and is not pinned, so the list scrolling carries it up and away and
   leaves only the slim bar and tabs; at the top it is simply there, because it never left. No scroll handler, no height animation, nothing that can jump or fight the
   scroll (measured: the pinned wrapper stays 214 px tall and sticks while the picture's bottom goes to -170 by scrollTop 600, and returns at 0). **Sam will judge it on
   screen; if he wants an animated collapse (the picture shrinking to nothing as he scrolls) that is a different build with a scroll listener and a layout-jump risk to
   manage, and it is his to ask for.**

**WHAT ALREADY WORKED, ESTABLISHED BEFORE BUILDING (the brief's first ask), and proved in a real Chrome (`npm run check:video`).** The squeeze opens every container
(`ALL_FORMATS`) and takes the PRIMARY AUDIO TRACK, so there is **no second path**. Real MP4 (H.264 + AAC), MOV (H.264 + AAC) and WebM (VP9 + Opus) files built in the browser
(a coloured picture with a black intro, real speech from macOS `say`; the AAC is the OS's own, muxed in, because this Chrome cannot encode AAC) each: squeeze to mono 16 kHz
Opus in Ogg at the right length (20.1 s for a 20 s file) and decode back; make the WebM listening copy; make a JPEG thumbnail (640 wide) that is NOT the black intro; play in
Chrome's own `<video>` from a blob URL and SEEK in it; and report the same length through `readVideoDurationMs`. **What it does NOT handle:** a file whose sound this browser
cannot decode (unreadable); a video with no audio track at all (see below); HEVC and other codecs a browser lacks (no encoder here to build one, so unproved either way); and
every browser but Chrome, and any phone. A thumbnail check was proved by breaking the dark-frame rule (three containers red). The check is not in `verify`: it needs Chrome.

**EVERYTHING DOWNSTREAM IS UNCHANGED, and the one thing that had to change is a gate, not a special case.** Transcription, chapters, summary, quiz, flashcards, trim and
citations are audio's, untouched. What said `kind === "audio"` (five places, four functions: `generate-quiz`, `generate-flashcards`, `generate-summary` twice, `transcribe-source`)
asked "does this source have a transcript and times?" and now asks `isTimedMedia(kind)` (`_shared/transcript-units.ts`, one place, `audio || video`). No behaviour differs between
the two kinds in any function; `recording` (the Record tab's kind) joins that predicate when it is built, and nowhere else. On the client the same question is `isTimedKind` /
`isTimedUpload` (`lib/upload.ts`). **Stop-and-tell was the brief's rule if a special case were needed; none was.** Pinned by `_testing/video.test.ts` (a `video` source through all four
functions: transcribed from its sound, summarised, quizzed and carded with TIME RANGES and a null page, only the whole source or a picked part, a document still refused), and 7 mutants that
restore each old gate or break the predicate (all caught; one survived until a video with a picked part was added, because a video with no range cannot tell whether the gate reads it).

**A file the browser cannot decode:** the ruling-9 sentence, now naming the video formats: "Grasp can't read this file. Try MP4, MOV, M4A, MP3 or WAV."
(`SQUEEZE_COPY.unreadable`). **A video with no sound** (a screen recording with no microphone) is its own case, `NoSoundError` (a subclass of `UnreadableError`, so nothing that
catches the parent changes): "This file has no sound for Grasp to listen to." **MINE, flagged**: the ruled sentence would blame the format of a perfectly good file. A file that says
video and has NO picture (an audio-only `.mp4`) is stored as audio, because that is what it is: only an AFFIRMATIVE "there is no video track" demotes it, and a failure to look at
the picture is not evidence there is none. "audio/mp4" stays audio and "video/mp4" is video (the type is trusted first, then the extension).

**Picker. SUPERSEDED: the two pills are built (see the second pass).** One picker for the "Audio & video" tab accepting both (`AUDIO_ACCEPT` now carries `video/mp4`, `video/quicktime`, `video/webm`, `video/x-m4v`, `.mp4`, `.mov`, `.m4v`, `.webm`).
**The frame draws two pills, `Upload Video` / `Upload Audio`, and they are NOT built**: the file says which it is, a pill would only be a second click, and audio shipped without them. Sam to
say if he wants them. Heading "Choose an audio or video file" / "Drag and drop your audio or video file", line "MP3, M4A, WAV, FLAC, OGG, MP4, MOV or WEBM, up to two hours." (**MINE, flagged**).
`/upload` is behind a session and was not driven here; the copy is pinned by tests and the components by the style guide.

**Library and Home.** The row shows the thumbnail where a document shows its icon (36x24, radius 6; the phone's second line is indented to match) and the Home card shows it as its
cover art; a video whose frame could not be read keeps its icon. Signed server-side in ONE `createSignedUrls` call for the list (`lib/thumbnails.ts`), never per row from the browser.
Deleting a source removes the thumbnail object with the other two.

**Existing tests changed on purpose, each a pin on text this change moved (a behaviour change carries its tests):** `lib/upload.test.mjs` (video left the "not accepted" list; the picker
now offers it), `lib/squeeze.test.mjs` (the unreadable sentence; the tooLong sentence takes its noun; the upload call gained the video argument; the delete removes three objects),
`lib/upload-status.test.mjs` (the unreadable line is read from `SQUEEZE_COPY`), `lib/original-state.test.mjs` (the audio notice is for audio only; controls are off with nothing to play, not
with no URL), `components/MediaRange.test.mjs` (Delete also forgets a video's local file; the select reads `thumbnail_path`; the dialog's subject carries the source's own kind; the range
action admits both timed kinds), `components/MediaReaderPin.test.mjs` (the live wrapper also hands the reader `video`), `supabase/functions/_shared/transcript-units.test.mjs` (the summary's
gate is the predicate). No test of the document path was edited.

**Proved.** `npm test` 832 (new: `lib/video.test.mjs`, `components/MediaVideo.test.mjs`); `_testing/video.test.ts` 7 scenarios; `npm run check:video` (above); style guide block in light and dark and at 390
(no horizontal scroll), `check:overflow` clean at 360 and 390; scroll-away measured. **UI mutation: 39 mutants of the new client code, all caught** (the first pass left four: two were my
runner not including `upload.test.mjs`, one only changed the first of three `disabled` matches, and one pinned nothing about the squeezer throwing `NoSoundError`). **The full `npm run mutate:glue` pass is
recorded in the report that announced this commit.**

**NOT proved:** the whole flow in a signed-in session (upload a real video, land on the source, scroll, reload, choose the file again); a real phone, Safari or Firefox; a real photographic frame's
thumbnail size (the synthetic gradient is 6.1 KB; a real frame is unmeasured and expected in the tens of KB, JPEG at quality 0.72, 640 wide); HEVC; a video larger than the browser's own limits for a
blob; `thumbnail_path` against real PostgREST and the signed-URL batch against real Storage; Groq's acceptance of the squeezed copy from a video. **Not built:** the animated collapse; the two pills;
the picture inside the quiz, flashcard and summary citation cards ("a miniature of the source", `AUDIO-VIDEO-UI.md` §6: audio and video citations are still a time chip that seeks the player).

**Observed, NOT changed (audio is verified): (1) FIXED IN THE SECOND PASS.** `MediaReader`'s listener effect is `[]` and the `<audio>` element is conditional on the URL, so an audio source whose URL arrives AFTER mount (the
listening copy finishing while the page is open, then `router.refresh()`) never gets `timeupdate` listeners: the position and play state would not update until a remount. A video is not affected (its
element is always there). Worth a look the next time audio is touched. (2) A dev-only React warning ("Each child in a list should have a unique key", from `MediaReader` via the style guide's Gallery)
appears on `/styleguide` and **predates this work** (it is there with HEAD's `MediaReader` and the video block removed). (3) The chapters and title prompts still say "audio" to the model for a video
(`chaptersSystemPrompt("audio", range)`): the model sees a transcript either way, and a video's noun is not threaded into the transcription run. (4) The `Video - transcripts` frame still draws chapter
headings inside its transcript list; the build follows the audio rule (none), as `AUDIO-VIDEO-UI.md` already records.

**Deploy order:** (1) apply `20261110160709_source_thumbnail.sql` in the SQL Editor and insert its `schema_migrations` row (version `20261110160709`, name `source_thumbnail`): **the source page, the
Library and Home now select `thumbnail_path`, and a column that does not exist is a PostgREST 42703 that 404s every one of them**; (2) redeploy `generate-summary`, `generate-quiz`, `generate-flashcards`
and `transcribe-source` (`npx supabase functions deploy <name> --project-ref <ref>`; the gate changed in all four; the earlier migrations `20261110090302` and `20261110134044` must already be applied);
(3) the app. Until (2), a video would upload and then be refused by transcription (400 "does not handle video"), visibly and harmlessly.

### Video, second pass: a leak found, the player overlays and pins, two pills, "nothing to divide", the audio freeze (10 Nov 2026)

Sam used the first build. One of his reloads showed a MOVING picture where the design said a thumbnail; chasing it found that **the first pass did not do what it said**.

**1. THE LISTENING COPY HELD THE VIDEO (found from Sam's reload; fixed; Sam's ruling A).** The conversion for the WebM listening copy had no `video: { discard: true }`, so Mediabunny kept the picture: a VP9 video passed through, and H.264 (MP4, MOV, M4V) **re-encoded to VP9 in the browser on every upload**. Measured on the real fixtures: a 464 KB MP4 made a 143 KB copy holding `video:vp9, audio:opus`. The player then played that copy on a later visit, so the video was on the server after all, the "gone on reload" design was not what shipped, and a long video would have spent minutes re-encoding a picture nobody asked to keep. The transcription copy was never affected (Ogg cannot hold a picture). **I had said "the video is never uploaded", and the tests proved only that the original FILE was not sent; none opened the copy that WAS sent.** Fixed three ways, because a test that only checks what we did not send is not enough:
- the conversion discards video (`lib/squeeze.ts`), so no picture is re-encoded;
- **`assertAudioOnly`** opens the finished bytes and refuses to hand them on if a video track is in them (`PictureInCopyError`, a plain `Error`, never "can't read this file"), so the invariant is enforced on every upload and not only proved once;
- `npm run check:video` opens BOTH uploaded copies for every container we accept (MP4, **M4V**, MOV, WebM) and requires audio-only, one `audio:opus` track and sound's size (73 KB for 20 s, against 143 KB when it held the picture). Proved red twice: with the discard removed (the guard throws) and with discard AND guard removed (only the test is left; it names the track and the size). In `verify`: source pins of the same (`lib/video.test.mjs`), including that the heavy path (off) still passes `-vn`.
**A later visit is now what was designed (option A):** thumbnail, Sam's sentence, the sound, one click to watch. **Nothing about the video is on the device after a reload either**: `lib/local-media.ts` is an in-memory Map plus a `blob:` URL (no storage of any kind, nothing in IndexedDB or OPFS), so a reload, a new tab, closing the browser or another device loses it, and a client-side navigation or a hot reload keeps it. Quota and eviction therefore do not apply. **Persisting the chosen file on the device (OPFS) was offered and NOT chosen**: it would duplicate a large file on the user's disk and be evictable. Sam is deleting his existing video sources himself, so there is **no migration of old ones**; any old video source still has a video-bearing `listen.webm` until it is deleted (owner-only, signed for an hour, removed with the source).

**2. THE VIDEO PLAYER OVERLAYS ITS CONTROLS AND PINS (Sam's ruling, REVERSING the earlier "the picture scrolls away").** Play, pause, scrub and the times are INSIDE the picture, YouTube style, so the player is one compact block (the stage, and the tabs) and that block pins with the lists scrolling under it. Audio keeps its slim bar, byte for byte (a test pins its markup). Rules, each tested (`lib/media-events.ts`, `components/MediaVideo.test.mjs`, `npm run check:player`):
- Controls show while the pointer is over the picture, while the KEYBOARD is in it (`:focus-visible` only: a mouse click leaves focus on Play, and counting that held the controls up for ever, found by the browser check), while the menu is open, for 3 s after a tap on touch, and **while the video is not playing**. **That last one is the single departure from "fade when it leaves", FLAGGED:** a paused or never-started video with no controls is a still image with nothing to press, and on touch there is no pointer to bring them back. Sam to say if he wants them gone when paused too.
- Touch: a tap on the picture shows them; a tap while they are up and the video plays hides them; they fade by themselves after 3 s. The click the browser sends after a tap does NOT also toggle play. A mouse click on the picture plays and pauses.
- Only the controls take pointer events (and only while shown); the strips carrying the scrims do not, so a click anywhere else on the picture reaches the video.
- The scrim is the ratified `bg/overlay` (black at 40% in both themes), stacked twice so white holds on a bright frame; the ink is `art/ink` (white in both themes; `text/white-0` would invert to dark in dark). The Select Part / Delete menu is on the picture's top right and its dots take the same ink.
- **The sentence about where the picture is (the later-visit message and "Choose the file again") sits ABOVE the player, not pinned**, so it scrolls away and the pinned block stays the stage and the tabs. **FLAGGED**: the first build put it under the picture; pinned that would be most of a phone.
- **MEASURED pinned height (`npm run check:player`, the real source-page width, 16 px gutters):** 360x740: stage 328x185, **pinned 257 px = 35% of the screen**; 390x844: stage 358x201, **pinned 273 px = 32%**. **With a range applied the From/To row adds 100 px: 357 px = 48% at 360x740 (and it does NOT pin there, because a range row asks for a window 760 px tall, an existing rule) and 373 px = 44% at 390x844 (pins).** Plain it ships; **a range on a small phone is a lot of screen for a pinned block, and it is Sam's to weigh** (the row could move into the menu, or the range could unpin the block, as it already does under 760 px).
- Pinned geometry on desktop: scrolling the list 1500 px leaves the picture at the top of the pane and the block the same size.
- Existing pins changed on purpose: "THE PICTURE IS NOT PINNED" is replaced by "THE VIDEO PLAYER PINS" (`MediaVideo.test.mjs`); the menu's z-index test now checks both menus (`MediaRange.test.mjs`).

**3. THE TWO PILLS ARE BUILT.** `Upload Video` and `Upload Audio` inside the Audio & video tab, in the segmented control the frame draws (`Source Mode Tabs`: the same control the document tab's "Upload file / Paste text" is; it replaces that pair in this tab only), **Upload Video pressed first**, as drawn. Each takes only its own kind: its own picker (`VIDEO_ACCEPT` / `AUDIO_ACCEPT`, no longer a union), its own heading and format line, and a file of the other kind is refused BEFORE anything is squeezed. `classifyForPill` (pure, `lib/upload.ts`) decides; every accepted type belongs to exactly one pill (a test sweeps them). `audio/webm` is audio now (a webm that says it is audio is the Audio pill's; a bare `.webm` is still taken for video). Pressing a pill clears the last refusal. The document tab is untouched. **Copy, MINE, flagged:** "That's an audio file. Use Upload Audio for it." and "That's a video file. Use Upload Video for it."; the headings "Choose a video file" / "Drag and drop your video file" and "Choose an audio file" / "Drag and drop your audio file"; the lines "MP4, MOV or WEBM, up to two hours." and "MP3, M4A, WAV, FLAC or OGG, up to two hours." (the audio one is the old line). The frame's own "Upload Audio" button text beside the drop zone is debris from another frame (the build keeps "Browse files"). `/upload` needs a session and was not driven here: the screen is pinned by source tests (`components/UploadPills.test.mjs`), the decision by unit tests.

**4. "NOTHING TO DIVIDE" IS A JUDGEMENT.** `chapters = []` is the run's `nothing_to_divide` (asked, found nothing) and `null` is none written (a failure, a skip, too long, too short); the tab used one failure sentence for both, so a two-minute video that was correctly left whole read as broken. Now `[]` says **"Grasp found nothing in this video worth dividing into chapters. The full transcript is under Transcripts."** (the source's own noun; **MINE, flagged**; it echoes the summary's own judgement, "had nothing to summarise"), and `null` keeps "Grasp couldn't divide this video into chapters…" byte for byte. The page keeps `[]` as `[]` and treats a stored list it cannot read as `null`, so "found nothing" is only ever said about a real empty answer. **KNOWN, not built: a recording too short for chapters (under 60 words, `skipped_too_short`) is stored as `null` and still reads as the failure sentence**; telling it apart means reading the run's `chapters_outcome` onto the page, which is Sam's to ask for. Changed on purpose: `MediaReaderLive.test.mjs` had `[]` reading as the failure.

**5. THE AUDIO PLAYBACK FREEZE IS FIXED, at its cause.** The player attached its listeners in a mount-only effect (`[]`) that read `audio.current`, and the `<audio>` element exists only once a URL does. A listening copy finishing while the page was open (the URL arrives, the page refreshes in place, the component is kept) mounted the element AFTER that effect had run: it was never wired, so no position, no play state, no length until a reload. Now the wiring belongs to the ELEMENT: `lib/media-events.ts#bindMediaEvents` is bound by a callback ref (`attachMedia`) the moment an element is attached, undone when it goes, and it reads the element's CURRENT state on binding (an event that already fired is not fired again). **Reproduced in a real browser and proved to fail on the old behaviour:** `npm run check:player` plays the style guide's `LateAudioPreview` (a player that mounts with no URL and gets one 600 ms later, component kept): on the old effect the button stays on "Play" and the clock at 0:00 (both red); on the fix it flips to "Pause" and the clock moves. In `verify`: pure binding tests (including the late element being caught up) and a source test that fails on a mount-only effect reading the element (red on the old code, proved).

**Proved this round.** `npm test` 863 (new: `lib/media-events.test.mjs`, `components/UploadPills.test.mjs`, `components/ChaptersEmpty.test.mjs`, more in `lib/video.test.mjs`, `lib/upload.test.mjs`, `components/MediaVideo.test.mjs`); `check:video` (4 containers, what is INSIDE the copies); `check:player` (the freeze; the overlay on mouse and touch; pinning; the pinned height at 360 and 390); style guide in light and dark and at 360/390 by eye, `check:overflow` clean at 360 and 390. **UI mutation: 45 mutants of this round's client code, all caught** (first pass left 5 survivors and 1 skip: pins that did not exist for the second tap, the blur guard, the dots' ink, the menu-open report and the wrong-kind condition, and a prefix collision in `data-media-stage`). The full `npm run mutate:glue` pass is in the report that announced this commit; no Edge Function changed this round.
**Not proved:** the whole flow in a signed-in session; a real phone, Safari or Firefox (`:focus-visible`, pointer events and `<video playsinline>` behave differently there); HEVC; touch on a REAL device (the check emulates touch in Chrome); the pinned player on the real source page (measured on the style guide's pane at the real width, not on the page itself).
**Deploy:** no migration, no function change this round. The app only.

### The From/To row does not pin; "too short" is not a failure (11 Nov 2026)

Two small rulings of Sam's, after he had used the video player. Audio and video are otherwise as verified.

**1. THE RANGE ROW DOES NOT PIN.** With a range applied the pinned block had reached 44% of a 390x844 phone (48% at 360x740, where it did not pin at all). Now the player and the tabs pin and **the From/To row scrolls away with the list**; it is the first thing in the list, directly under the pinned block. The range stays obvious because its **handles are on the scrubber, and the scrubber is pinned**. Measured on the real source-page width (`npm run check:player`): 360x740 stage 328x185, **pinned 257 px = 35% with or without a range**; 390x844 stage 358x201, **273 px = 32% with or without**. Before: +100 px.
- **The special case is gone, as Sam expected.** `PIN_WITH_RANGE` (the 760 px window a range asked for) is deleted: ONE pin rule everywhere, a window 560 px tall, range or not. Proved both ways: a unit test that the pinned block's classes are identical with and without a range and that no `760` remains in the code; and in a real browser the block pins WITH a range at 360x740 (it used to stop pinning there).
- **One consequence worth knowing, and handled:** pressing Select Part from the pinned menu with the list scrolled would have opened the fields out of sight above the list. Choosing a part now scrolls the row into view, below the pinned block (`scrollIntoView({block:"nearest"})`, with the same scroll margin every row has). Only choosing does this: a range already applied when the page loads does not move the page. Checked at 390 and 360 after scrolling the list 600 px: the fields land directly under the pinned block and fully inside the pane; scrolled further they go away and the handles stay.
- Existing pin replaced on purpose: "with a range showing ... asks for a TALLER window, 760px" became "a range does not change when the player pins" plus "THE FROM/TO ROW IS NOT PINNED" (`MediaReaderPin.test.mjs`).

**2. "TOO SHORT FOR CHAPTERS" IS NOT A FAILURE.** The Chapters tab's empty state now has three reasons and three sentences (`lib/chapters-empty.ts`):

| what happened | stored as | the tab says |
|---|---|---|
| asked, the model found nothing worth dividing | `chapters = []`, run outcome `nothing_to_divide` | "Grasp found nothing in this {noun} worth dividing into chapters. The full transcript is under Transcripts." (built 10 Nov) |
| never asked: under the word floor | `chapters = null`, run outcome `skipped_too_short` | **"This {noun} is too short to divide into chapters. The full transcript is under Transcripts."** (**MINE, flagged**) |
| asked and failed, or no recorded outcome | `chapters = null` | "Grasp couldn't divide this {noun} into chapters. The full transcript is under Transcripts." (unchanged, byte for byte) |
`chapters` alone cannot tell the last two apart, so **the page now reads the run's recorded `chapters_outcome`**: the transcript row embeds its run through the existing foreign key (`transcripts.run_id` to `generation_runs`), so it is the same query and **no extra round trip**; the owner can already read their runs (RLS). The too-short sentence names no number (the floor is a word count the reader cannot see and may change), the source's noun is substituted, and it is a plain fact, in the shape of its two neighbours.
- **A transcript with no recorded outcome** (made before outcomes were recorded) is "failed", which is what it always said: nothing is claimed that the record does not support. **`skipped_too_long` and `skipped_no_key` are also "never asked" but are not the material being short, so they keep the failure wording rather than getting a sentence they did not earn.**
- A test pins that the outcome code the page waits for is the code `transcribe-source` records (`record("skipped_too_short")`), so a renamed code cannot silently turn every too-short recording back into a failure.

**Proved.** `npm test` 871 (new in `ChaptersEmpty.test.mjs`, `MediaReaderPin.test.mjs`); `check:player` (pins with a range, same height with and without, the row comes into view and scrolls away, the handles stay); style guide in light and dark at 360 and 390 with and without a range, and the three empty states side by side in both themes; `check:overflow` clean. **UI mutation: 18 mutants of this change, all caught.** The full `npm run mutate:glue` pass is in the report that announced the commit; no Edge Function changed. **Not proved:** the real source page (this is the style guide's pane at the real width), and `generation_runs(chapters_outcome)` against real PostgREST (the embed is a to-one through a foreign key; the reader handles an object or a one-element array).
**Deploy:** the app only. No migration, no function change.

### Record, part one: making a recording (11 Nov 2026)

The Record tab is live. **Part two (low-confidence lines marked in the transcript) is NOT in this block.** A recording is audio, so after Stop it is a source of kind `recording` that takes the path an uploaded audio file takes (transcribe-source, the title, the chapters, the player, trim, summary, quiz, flashcards). Frames, light and dark: `Record - before you start` (`5965:8340` / `5965:8668`), `in progress` (`5965:8986` / `5965:12326`), `barely hearing you` (`5965:9307` / `5965:12647`), `transcribing` (`5965:9631` / `5965:12971`), `transcription failed` (`5965:9926` / `5965:13266`). **Built, unverified by a person.**

**What is new:** the act of recording (`components/Recorder.tsx`), what is decided about what to send (`lib/recording.ts`), the level rule (`lib/recording-level.ts`), the leave guard (`lib/use-leave-guard.ts`), the words (`lib/recording-copy.ts`), the three screens after Stop (`components/RecordingScreens.tsx`), and on the server one action that makes the source (`createRecordingUpload`) plus one that confirms the save (`confirmRecordingSaved`). **Nothing downstream got a special case.** `recording` joined the two predicates that ask "does this source have a transcript and times?" (`isTimedMedia`, `isTimedKind`) and nowhere else, as their own comments promised; a `recording` source runs through all four functions in `_testing/record.test.ts` and cites time ranges and a null page.

**1. Before you start.** The mic check starts on arrival (the frame draws live bars before Start): it asks for the microphone, shows the level and says "We can hear you" when it does. **The subject field STAYS here (Sam's ruling), is OPTIONAL (Start works with it empty), and is the first thing that has ever filled `sources.subject_hint`**, which reaches Groq as its `prompt` (proved through the real function: the field is Groq's prompt; empty means no prompt). A refused, missing or busy microphone and an unsupported browser each say so in their own words, with Try again, and Start is off.

**2. In progress.** The clock (the RECORDED time: a pause is not in the file), the live meter, the subject line, "We can hear you clearly", Pause / Resume and Stop and transcribe, and Sam's reassurance line verbatim. **It is TRUE: nothing leaves the machine until Stop.** The recorder imports no server and calls no fetch (a test fails if it ever does), and in a real browser not one fetch or XHR is made between Start and Stop (the check listens before Start is pressed, after its first version listened after, and missed a request fired by Start itself: caught by planting one).

**3. Barely hearing you.** The warning is Sam's, verbatim, and **recording CONTINUES: it warns, it never stops or blocks** (a test pins that the low-input path calls nothing that ends the recording; in Chrome the clock keeps running and Stop still works). The rule (`lib/recording-level.ts`): low when the LOUDEST thing in the last 6 s is under -48 dBFS (the peak, not the average, because speech is mostly pauses), not in the first seconds, and it LATCHES until the input is heard properly. **Measured on real speech through a fake microphone at four gains (`npm run check:recording`):** a normal signal is heard in 0.1 s and never warned about; -20 dB is the same; -40 dB is RESCUED by Chrome's automatic gain (the browser measured the loudest 100 ms at -20 dBFS) and is heard; **-60 dB warns at 6.1 s while the gain is still catching up (it is audible by 10.3 s), and without the latch that flashed for 2.7 s, so it latches (4.2 s)**; a signal that stays quiet with no gain to rescue it (50 dB down, AGC off) is never heard and warns at 6.1 s and stays. **Known limit:** a speaker silent for the whole window looks like a mic too quiet and gets the warning; it clears when sound returns and costs a line of text. None of the numbers is tuned against many microphones.

**4. Stop, and the two things to work out.**
- **Does it need the squeeze? Measured, and the answer is "not for size, but yes for now".** MediaRecorder in Chrome writes mono **Opus in WebM at 22.4 kbps effective** when asked for 24: **two hours is 19.2 MiB**, under Groq's cap, so the recording COULD be the transcription copy. The raw file has **no duration** (the player says `Infinity`, the container metadata is empty), so the listening copy needs the existing remux regardless, and it reads the file fine (224 ms for 24 s). **Sending it raw is OFF (`RECORDING_TRANSCRIBES_RAW = false`) for two reasons found by running it:** (a) `transcribe-source` REFUSES a bare `.webm` (`AUDIO_EXTENSIONS`, Sam's ruling of 28 Oct, "no video containers and no bare webm"), which a test shows still stands, so every Chrome recording sent raw would have failed `unsupported_file`; overturning that ruling for recordings is one extension in one allow-list and is **Sam's to decide**; (b) Groq's acceptance of this WebM has never been seen with a real key. So the transcription copy is the **squeezed** one, the proven path. **Cost, measured:** the squeeze runs at about 1% of the recording's length (26 s for a 47-minute lecture, about 1.1 minutes for two hours, EXTRAPOLATED from 24 s), and the squeezed copy is 88% of the recording's size.
- **The locked rule "raw audio is saved before transcription starts" HOLDS, literally.** Order after Stop: (1) the recording AS IT WAS MADE is uploaded FIRST (`sources.raw_path`, migration `20261111153246_source_raw_path.sql`) and **the server is asked to confirm the object is there at exactly the size sent (`confirmRecordingSaved`) before anything says "saved"**; (2) only then is the squeezed copy made and uploaded; (3) transcription starts and the listening copy is made behind it, exactly as for audio. A squeeze that fails cannot lose the recording. **The price of keeping the rule literally, said plainly:** the raw object and the squeezed one are almost the same size, so a recording uploads about **twice** (about 19 + 19 + 25 MiB for two hours with the listening copy; about 8 + 8 + 10 MiB for a 47-minute lecture), on the mobile data this product is designed for. **The switch is the way to halve it** (raw is the transcription copy), once (a) and (b) are settled.
- **What "saved" and "safe" mean on screen:** "Recording saved… it cannot be lost from here" and the frame's "Your recording is safe" are shown ONLY after the server confirmed the object. A failure BEFORE that shows a screen the frames do not draw ("We couldn't save your recording": it is still in this tab, try again) and **removes the empty source it made** so a retry leaves no ghost in the Library; a source that was saved is never removed. A failed transcription is retried with the same call that started it, on the same source (a test shows a failed run restarting).

**5. Losing the recording is the worst outcome. What was done:**
- `useLeaveGuard` asks before the reader leaves while recording, while paused, while it is being finished, and from Stop until the server has confirmed the save. **Three routes, all driven in a real browser:** closing the tab or reloading (the browser's own prompt; the words cannot be set), **a click on a link in the app** (the router moves without unloading the page, so `beforeunload` never fires: a capture-phase click listener asks first and cancels on "stay"), and **the Back button** (a sentinel history entry is pushed so the first Back lands on the same page and is asked about; staying puts the sentinel back, so the NEXT Back asks again). Refusing keeps recording.
- The screen is kept awake while recording where the browser allows (a locked phone ends a recording), and asked again when the page comes back.
- A microphone that is unplugged or revoked ends the recording but **keeps what was recorded** and says so.
- At two hours it stops by itself and KEEPS what it has; a line says so in the last five minutes.
**What still CANNOT be protected, and the screen does not pretend it can:** a crash, or the browser or the OS killing the tab (a phone locking its screen where the browser ignores the wake lock, running out of battery or memory); a sleeping laptop; the network or the power going; closing the tab where the browser suppresses the prompt (it may for a page the reader has not interacted with; here they have). **Nothing is saved to the device while recording: the recording is in the tab's memory until Stop, so any of those loses it.** A journal of the recording in browser storage (so a crash could be recovered on the next visit) would close most of that gap; it needs a recovery screen nobody has drawn or worded, so it is NOT built and is Sam's to ask for. Also: **closing the tab in the minute or so after the upload while the listening copy is still being made** leaves a recording that is saved and transcribed but unplayable, and the audio notice's "Choose the file again" is a dead end for a recording (there is no file on the device): the same warning (`beforeunload`) covers that window, and the dead end is NOT given a special case.

**6. The two-hour cap applies:** one constant (`RECORDING_MAX_MS` is `MAX_AUDIO_DURATION_MS`, a test fails if it ever grows a copy), stops by itself, keeps what it has, checked again on the server.

**What is NOT built, and why.** The Transcribing frame's chapter-by-chapter list ("Transcribing…", "Queued"): Grasp writes chapters AFTER the whole transcript exists, so no chapter is ever in progress and the list would be a made-up status. The mic icon on Start (`mic-01`, node `5965:8564`): icons come from their Figma node by id and it has not been exported, so the buttons are text only (Sam to export it). The title and chapters prompts still say "audio" to the model for a recording, as they do for a video (the model sees a transcript either way).

**Copy, and where it came from.** SAM'S, VERBATIM (pinned by tests): the heading and its line, the field's label, placeholder and help, the mic check's label, "We can hear you" and its help, Start recording, RECORDING, "We can hear you clearly", Pause, Stop and transcribe, **the reassurance line**, **the whole low-input warning** (status, heading, body), Transcribing, "Leave it running", the saved line, and the failure screen (title, line, the meta line, both buttons, the help). **MINE, FLAGGED:** "Optional" (beside the field's label); "Waiting for your microphone…" and "We can't hear you yet"; the refused / missing / busy / unsupported states ("Grasp can't use your microphone" / "Access to it is blocked for this site. Allow the microphone in your browser's site settings, then try again."; "No microphone found" / "Plug one in, or check that the one you have is switched on, then try again."; "Your microphone is busy" / "Another app or tab is using it. Close that, then try again."; "Grasp can't record in this browser" / "Try Chrome, Edge or Safari.") and "Try again"; "Resume" and "Paused"; "This recording stops by itself at two hours."; "This recording reached two hours, so it stopped there. Everything up to then is saved and is being transcribed."; "The microphone disconnected, so the recording ends there. Everything before that is saved and is being transcribed."; "That was too short to keep. Nothing was recorded."; the leave prompts ("You are still recording. If you leave now, the recording is lost. Press Cancel to stay and keep recording." and the not-yet-saved variant); the "couldn't save" screen ("We couldn't save your recording" / "It is still here, in this tab. Try again before you close it." / "Try saving again"); and **the Transcribing screen's line, which REPLACES the frame's**: the frame says "About 2 minutes for a 47-minute recording. You can leave this screen — we will tell you when it is ready." and neither half is true (no time has been measured, and nothing notifies anyone), so it says "Grasp is writing down every word. A long recording takes a few minutes. You can leave this screen: it will be in your Library when it is ready."

**Where the build departs from the frames' COLOURS and TYPE (a divergence for the design to move, not a decision to remember):** the frames draw the helper lines, the subtitle and the reassurance in `text/soft-400` (about 2.6:1 at 13 px); built `text/sub-600`. The warning's status line is drawn in raw `#ff8447` (2.6:1 on white); built `orange/600`. The clock is Onest SemiBold 56 (no such step in the ramp: only Light has a 56); built `onest-semibold-5xl` (48/54). "Stop and transcribe" is orange `fill/primary` with `text/on-primary`, as the frame draws it (a second orange button beside New source). Meter bars are 4 px wide, radius 2, `fill/primary`, and shrink to fit a phone (the first build clipped the last bar at 390).

**Existing tests changed on purpose, each a pin on text this change moved (a behaviour change carries its tests):** `lib/squeeze.test.mjs` (the mic and WebCodecs question is asked for the audio AND record tabs, a document still never asks; and a source delete removes a fourth object, `raw_path`), `lib/upload-status.test.mjs` ("Leave it running" is the one place the upload screen names `/library`), `lib/video.test.mjs` (the upload screen's uploads go through one `send` helper for a recording; the video file is still never on the wire), `_testing/video.test.ts` (`recording` is timed media). No test of the document path was edited.

**Proved.** `npm test` 916 (new: `lib/recording.test.mjs`, `lib/recording-level.test.mjs`, `components/Recorder.test.mjs`); `_testing/record.test.ts` 5 scenarios through the real functions; **`npm run check:recording`** (a real MediaRecorder with real speech through a fake microphone at four gains: what it writes, that the pause leaves no gap, that the existing squeeze and listening copy read it, the level rule); **`npm run check:recording-ui`** (the real screen in Chrome: the mic check, a recording with a pause and its length equal to the RECORDED time, nothing sent, the warning while recording continues, the leave guard by link, Back and closing the tab, the refused / missing / busy microphone including a real browser refusal, screenshots light and dark at 390 and 360 with no horizontal overflow). Both checks were proved red by breaking the thing they claim: a hidden fetch added to Start (caught), the click guard removed (caught), and the level rule's boundary and latch (caught by unit pins). **UI mutation: 54 mutants of this change, all caught** (the first pass left five survivors and one skip: a strict boundary, the latch after a reset, the cap's exact condition, the history sentinel, an inverted confirm, a mutant with the wrong text; plus a hole in the browser check, above). Server mutants: 4 for the gate, the prompt and which copy is read, all caught. The full `npm run mutate:glue` pass is in the report that announced the commit.
**NOT proved:** a person's real microphone and a recording of real length; Safari (AAC in MP4, and its own idea of a bitrate) and Firefox; a phone, above all its screen lock; the upload after Stop in a signed-in session (this machine has no credentials, so `createRecordingUpload`, the confirm and the retry were never run against real Supabase); Groq with a real key; the leave guard in a real Next route (it was driven on the style guide, which is one); two hours of anything (the cap is a unit-tested constant and a source pin, not a two-hour run).
**Deploy order:** (1) apply `20261111153246_source_raw_path.sql` in the SQL Editor and insert its `schema_migrations` row (version `20261111153246`, name `source_raw_path`): **`deleteSource` selects `raw_path`, so without the column EVERY source delete fails**; (2) redeploy `generate-summary`, `generate-quiz`, `generate-flashcards` and `transcribe-source` (`npx supabase functions deploy <name> --project-ref <ref>`; the one predicate widened, and a recording source is refused by the old ones); (3) the app.

### Record, part one, after Sam's real recording (11 Nov 2026)

Sam recorded for real: recording, pause, resume, save, transcription and playback all worked, including in a noisy room (Groq handled it). Three findings, and the rulings behind them. **Built; verified in unit tests and a real Chrome; NOT yet by a person.**

1. **STOP MEANS TRANSCRIBE. The leave prompt never fires on Grasp's own navigation (Sam's ruling).** Cause: the Recorder's guard and the upload screen's guard were two separate hooks; when Stop replaced the Recorder, its cleanup called `history.back()` to remove its sentinel history entry, and the NEW guard on the saving screen read that as the reader pressing Back and asked. Fix: ONE controller (`lib/leave-guard.ts`, `createLeaveGuard`) shared by every holder, with a holder set (a hand-off between two holders never uninstalls, pushes, goes back or asks) and its own history moves marked so they are never read as the reader's (`ignoredPops`). `use-leave-guard.ts` is the hook over it. The reader's real attempts (close, reload, an in-app link, Back) are still asked, from Stop until the server has confirmed the save. Proved with a fake-browser test file and, in a real Chrome, a Stop that raises no dialog and a Back during the save that still asks. **Proved red on the old hook (HEAD's version).** **Nothing about discarding a finished recording is built (Sam has not designed it).**
2. **A microphone taken away mid-recording keeps what was recorded and says what happened.** An ending nobody asked for (track ended: unplugged or permission revoked) is treated as a Stop: everything recorded up to then is kept and goes down the normal save path, and the screens say why (`endNote`/`endTail` in `lib/recording-copy.ts`, **MINE, flagged**), naming blocked permission when `navigator.permissions` says denied and a lost microphone otherwise. Proved in Chrome by ending the tracks; **real revocation cannot be reproduced headless and is UNPROVED.**
3. **The low-input warning missed Sam's covered microphone, and the rule changed.** Chrome's automatic gain lifts a covered mic's hiss to an ordinary level, so "how loud" is answered "fine". **Measured through Chrome with noise suppression, echo cancellation and gain on (`scripts/measure-low-input.mjs`, speech from `say` with each situation applied, 100 ms levels, spread = p90 minus p10):** covered mic nobody talking 3.7 dB, empty room 3.2, speech across a room 11.7, speech through a hand 26.7, very quiet close speaker 44.0, speech in a loud room 40.9, normal 68.6. **Chosen: a signal is also LOW when its spread over the window is under `FLAT_SPREAD_DB` = 8**, more than twice the flat cases and 3.7 under the quietest speech: speech varies by tens of dB, a covered or empty mic is a steady hiss, and gain cannot lift variation into existence. The peak rule stays (it still catches a mic that gain cannot rescue). **Limits, said plainly:** speech through a hand WITH gain is not flat (26.7) and is left to the peak rule; a speaker silent for the whole 6 s window looks flat and gets the line of text, which clears when they speak; a steady loud noise with nobody speaking is warned, which is true. A covered mic with gain lifting it to -32 dBFS is warned at 6.2 s in `check:recording` and the old rule never would have. Numbers are from a synthetic hand and a fake mic through Chrome's real pipeline, **not a real hand on a real mic: that is UNPROVED and Sam's hand over the mic is the check.**
4. **Noise suppression and echo cancellation are ON at capture** (`RECORDER_AUDIO_CONSTRAINTS`: mono, `noiseSuppression`, `echoCancellation`, `autoGainControl` all true; Chrome reports them applied). **Nothing is cleaned out of an already-recorded file (Sam's ruling, and not to be reopened).** They work with the warning because the warning no longer depends on loudness alone.
- **Tests changed on purpose (a behaviour change carries its tests):** `lib/recording-level.test.mjs` fed constant levels to mean "audible"; a constant is now flat, so those cases use a varying signal, and "one loud syllable" became "a spoken phrase" (a single reading in sixty is not speech); two `Recorder.test.mjs` pins on removed copy keys and the leave-guard source file.
- **Proved:** `npm test` 933, `check:recording` (covered mic, ordinary speech never warns, constraints applied), `check:recording-ui` (Stop with no dialog, track lost mid-recording), 18 scratch mutants of this turn's code all caught (three survived at first and gained tests: spread strictness, the too-few-readings guard, p90/p10 versus max/min).

### Sign in with Google, and the eye (12 Nov 2026)

Built; **verified up to Google's own sign-in page, and not past it: nobody has signed in with Google through Grasp yet.** `npm run check:google-auth` (real Chrome, the live project, not in `verify`) proves the button on sign-in AND register reaches `accounts.google.com` (so the provider is enabled and Supabase accepted the redirect), that Supabase was told to come back to `<origin>/auth/callback?from=<screen>`, that the PKCE verifier cookie was set, and every callback outcome below.
- **The route is `/auth/callback`** (`app/auth/callback/route.ts`, public in the proxy). It swaps the PKCE code for a session (`exchangeCodeForSession`) and sends the person on. **Supabase's Redirect URL allow-list must contain it for every origin**: `http://localhost:3000/**` covers development; **production needs `https://<its domain>/auth/callback` or a `/**` pattern**, or Supabase silently falls back to the Site URL. Every decision is in `lib/auth/oauth.ts` (`finishOAuth`, 17 tests, 30 scratch mutants all caught); the route only touches the request and the cookies. **The OAuth redirect origin is read from the request headers** (`originFromHeaders`, forwarded host and proto first), so no site-URL env var exists; a spoofed Host cannot do harm because the allow-list refuses an address it does not list.
- **A new Google sign-in gets an account and lands on Home**, the same place an email signup lands. The `handle_new_user` trigger reads `full_name` from the user metadata, which Google supplies. **A Google account skips the OTP step**: Google has verified the address, and a code to the same inbox would prove nothing more. (CLAUDE.md's "Signup includes an OTP step" is about the email signup; Sam to confirm this reading.)
- **CANCELLING at Google is not an error** (`error=access_denied`): back on the screen the button was pressed on (`from` rides on the redirect URL), the page they were bounced from kept, **and nothing said at all**; the URL carries no marker a screen could turn into a sentence. **Any other error, a code that will not exchange, or a start that cannot begin** returns to that screen with `?oauth=failed` and **one line under the Google button, copy MINE and flagged: "Google sign-in didn't finish. Try again, or use your email."** A hand-opened callback goes to `/login` and blames nobody. `next` must be a path inside the app (`//`, `/\`, schemes and control characters are refused); `from` is only ever login or register.
- **An existing email-and-password account whose address matches the Google account: WHAT SUPABASE DOES, from its docs and the auth server's own `DetermineAccountLinking` (NOT observed here: it needs a real Google account).** The decision rests on the PROVIDER's email: **if Google reports the address as verified and exactly one existing user has that email, Google is linked as a second identity on THAT user. No second account is created, the user id stays, and the sources, summaries and name are all there.** The function does not look at whether the existing account's own email was confirmed; the docs add that when an identity links, Supabase "will remove any other unconfirmed identities" on that user (so an email signup never confirmed with a code loses that unconfirmed identity: what that does to its password is **not established**). After linking, both ways in reach the one account. **So the person is in the SAME account they already had, which is the least confusing outcome; no notice was built** (it would need copy nobody has drawn, and the Home sidebar already names the account). If Sam wants a line ("You're signed in to your existing account"), it is his to word. Several users with one email, or an unverified Google email, take other paths in that function; the unverified case creates a separate account. **Not checked: that this project has not switched "link accounts with the same email" off.**
- **Apple stays removed.** The button is its own form outside the email form (a button inside it would post the typed password to the Google action and wait on the email fields' required checks), disabled while the round trip starts (a second press would start a second one; the label does not change), with the failure line below it.
- **THE EYE.** The toggle drew `eye` in both states; it draws `eye-off` once the password is shown (`passwordToggleIcon`, tested for both states, and in a real Chrome the mask image changes on Enter). `eye-off.svg` is the design system's `eye-off-line` (MY DS library, the sibling of the `eye-line` the frames use), **exported with permission, never drawn**: the path data is exactly what Figma exported, `fill` swapped for `currentColor`, and **only the viewBox differs (`-1.3333 -1.3333 26.6667 26.6667`)** because the library glyph fills 90% of its 24px box while the committed `eye.svg` (exported from the frame's 20px instance) fills 81%, so it would have jumped in size on every toggle; both now measure 20px and look the same size. The words, `aria-pressed`, focus ring, hidden default and 44px target are untouched.
- **Copy that is MINE:** "Google sign-in didn't finish. Try again, or use your email." (and nothing else; the cancel says nothing on purpose).
- **Not proved:** a real Google sign-in end to end; what Supabase actually redirects with after a real cancel at Google (the handling reads `error=access_denied` in the QUERY string, which is what the PKCE flow uses; an error in the URL fragment cannot be read by a server route and would arrive as a hand-opened callback, i.e. back on `/login` quietly); the linking behaviour above; the callback in production; a real phone.

### Password reset, and two removals (11 Nov 2026; reset became a CODE on 12 Nov)

Sam's rulings; **built, unverified by a person after the 12 Nov change** (he tested the 11 Nov link version: identical answers for a real and an unknown address, the email arrived, the password changed). Frames: **Forgot password** (`380:10943`) and **Create new password** (`380:11112`) as drawn; **Reset link expired** (`5647:8284`) **became the wrong-or-expired-CODE state** and **the design should be updated to match** (a divergence, Sam will update the frame). No frame draws the code screen or a success after the new password: those are mine.

**BY CODE, NOT BY LINK (Sam, 12 Nov 2026).** The email carries a six-digit code, as signup does. Two reasons, both his and both right: signup already asks for a code, so two mechanisms for two email checks is incoherent; and on a phone an emailed link often opens inside the mail app's own browser, where the person is not signed in and behaviour gets strange, whereas a code does not care which app they are in.
- **The flow, on one route (`/forgot-password`, `components/ForgotPasswordFlow.tsx`):** the email address, then the code (the SAME `OtpForm` signup uses, generalised by props, no second input), then the new password. Login's "Forgot Password?" is a real link. The address lives in the component's state, **not in the URL**; a reload starts again (one more email, nothing leaked). `/reset-password` now redirects to `/forgot-password`, so a link already in an inbox lands at the start of the flow instead of an error.
- **The mail goes through Supabase Auth (`resetPasswordForEmail`), the same path as the signup code**; no second mail path. The check is `verifyOtp({ email, token, type: "recovery" })` (`checkResetCode`, in one place).
- **IDENTICAL ANSWERS, now in two places.** A request answers the same for an address with an account and one without (unchanged rule: auth's rate limit, refusals and sending failures read as "sent"; only a request that never reached Supabase is told apart). **The code check answers the same too**: a wrong code, an EXPIRED code, an already-USED code and a code for an address with NO ACCOUNT are one answer, "invalid", because GoTrue cannot tell them apart and the screen must not either. A malformed code is "invalid" without asking the server. The code screen is shown for every accepted request. **The cost, stated: a real sending failure for an existing address reads as "a code is on its way" and is visible only in the server log.**
- **A used code cannot be used again.** GoTrue spends a recovery code on the first success, so a second attempt fails exactly like a wrong one; the flow has no other way into the password step (it needs the session the code opened, and `setNewPassword` no longer accepts a token at all). **Proved:** `checkResetCode` against a stand-in that spends codes (so our handling of the failure, and that nothing in our code keeps a code alive); **NOT proved: GoTrue itself spending the code** (documented behaviour, not seen here).
- **If the session the code opened is gone before the password is saved** ("timed out"), the screen says so, offers a new code and nothing is blamed on the reader. **A password Supabase refuses (too weak, the same as the old) leaves the session where it is**, so the next try needs no second code (the earlier `recovered` juggling is deleted). **Once the password is set every OTHER session ends**, and the person lands signed in on Home.
- **THE CODE'S REAL LIFETIME IS NOT KNOWN.** The assumption carried from 11 Nov, that a reset lives as long as `OTP expiry` (600 s), was checked and is **UNPROVEN**: Supabase documents that setting as covering every email token, but a 2022 thread ([supabase/supabase#6603](https://github.com/supabase/supabase/discussions/6603)) says cloud recovery tokens were fixed at 24 hours, and a newer issue ([#40989](https://github.com/supabase/supabase/issues/40989)) reports recovery links failing as expired regardless of the setting. **Sam's observation that the link opened the reset screen after ten minutes is NOT evidence about expiry: that page deliberately did not check the token on load.** The copy states no number. **The test, for Sam: request a code, wait eleven minutes, submit it; "That code isn't right, or it has expired." means 600 s holds, and acceptance means it does not.** If it does not hold, an app-side expiry is the fix and is Sam's to rule.
- **COPY THAT IS MINE, FLAGGED:** the code screen's title "Check your email" and body "If that address has an account, a 6-digit code is on its way. It only works once, and only for a short time."; the wrong-or-expired line **"That code isn't right, or it has expired."** (it replaces the frame's "This link has expired" body); "If that address has an account, a new code is on its way." (after a resend); "We couldn't reach the server. Check your connection and try again."; and the timed-out state: "This reset took too long and has to start again. Ask for a new code and we will email it straight away." with "Send a new code". "Didn't get it? Resend code" is signup's existing line. Everything else is the frames' words.
- **FOUND WHILE REUSING THE INPUT, FIXED, and it affects SIGNUP: "Resend code" never worked.** The button called the resend action with an EMPTY form (`resend(new FormData())`), so no address was sent, and Supabase answered with an error. It now sends the address. **Signup's resend has never been seen working by a person; treat it as untested until Sam presses it.** The signup screen is otherwise unchanged (the shared component defaults to signup's actions and copy, and the new props are off).
- **DASHBOARD CHANGE SAM MUST MAKE** (also `supabase/README.md`, item 7): the **Reset Password** email template body must carry `{{ .Token }}` instead of a link. Site URL no longer matters for reset.

**SHOW / HIDE ON EVERY PASSWORD FIELD (Sam, 12 Nov 2026).** The control already existed on every password field (sign-in, register, new password) because they all use `AuthField`; **what was missing was an obvious state**: it was an eye glyph that never changed, with only its accessible name toggling. Now: a visible **"Show" / "Hide"** word beside the eye (the icon set has no crossed-out eye and icons are never hand-drawn, so the state is in words), `aria-pressed`, `aria-controls` tied to its input, a visible focus ring, reachable and operable by keyboard (Enter and Space, driven in a real browser), and a **44px target on a phone** (36 from `sm`). **Hidden by default.** One component, so every password field has it and none is a bare input (a test fails if one appears). **Copy that is mine:** "Show" and "Hide". Not changed: each of register's two password fields has its own control (revealing one does not reveal the other).

**TWO REMOVALS (Sam's verbal go-ahead, 11 Nov 2026), DIVERGENCES FOR THE DESIGN TO CATCH UP WITH:** (1) **the Apple button is removed** from Login and Register: Apple sign-in needs a paid Apple developer account, which breaks his no-spend rule during the build; the frames still draw it, and the Google button stays (dimmed, inert) until it is built properly in the next block. `public/brand/apple.svg` is left in the repo, unused. (2) **The Share button is removed** from the source header: he does not yet know what would be shared, and a disabled button explained only by a hover tooltip was exactly what the dead-promises pass removed; it returns when sharing is designed.

**Proved (12 Nov):** `lib/auth-reset.test.mjs` (27); 29 scratch mutants of the new code all caught (the first pass left nine alive and each gained a pin: the mismatch check, "ok means verified", the unreachable branches, the resend wiring, the lost-session restart); in a real Chrome against the style guide at 360 and 390, light and dark: the wrong-or-expired state and the resend link after it, hidden by default, Enter and Space toggling, 44px target, no horizontal overflow. **Not proved:** a real reset by code end to end (needs the dashboard template and an inbox), the real GoTrue answers for an unknown address, the rate limit and a spent code, the code's real lifetime (above), and `verifyOtp(type: recovery)` against this project.

### Paste text, and numbered parts (13 Nov 2026)

**RENAMED 13 Nov 2026 (see "Word and text files" below): `sources.pasted` is now `sources.has_parts`, the job flag `pasted` is `parts`, `pastedDb` is `partsDb`, and the
`SourceBody` prop is `numberedParts`.** The section below says `pasted` throughout because that is what it was when written; read it as `has_parts`. Nothing else in it changed.

The Document tab's second pill ("Paste text", reference `Document upload — paste text`, `5596:15519`) is live. **Built; unverified by a person: this machine has no credentials, so the
flow through a real session (paste, add, the title, a generated summary with its chips) has not been run.** The screen and the reader are on the style guide in both themes at 360 and 390.

- **THE DECISION, and why: pasted text is a `document` with PARTS, not its own source kind.** `sources.kind` stays `document`; a new column `sources.pasted` (a check constraint makes it
  true only for a document) says its places are parts. The two reasons: to the reader it is still a Document (Sam's information architecture, and Paste text lives inside the Document
  tab), and **the parts are stored as `source_pages` rows (`page` = the part number), so the chunker, the citation resolver, the coverage logic and the quiz and flashcard slicing read
  them exactly as they read a PDF's pages and none of them is touched.** A new kind would have meant a fifth gate in every function for no gain, as `isTimedMedia` was for audio. What
  it costs: the column is named `page` and the stored citation is `{page: N}`; the screen never says so (below). `page_count` holds the part count.
- **A PART IS A RUN OF WHOLE PARAGRAPHS (`_shared/text-parts.ts`), sized like a page, never splitting a paragraph, numbered from 1.** Greedy: paragraphs are added until the part has
  reached `PART_TARGET_CHARS` (3,000, **untuned**; a PDF page is 2,000 to 3,000), then it closes, so a part overshoots by at most one paragraph and a paragraph longer than the target
  is a part by itself. A last part under `PART_MIN_TAIL_CHARS` (1,000) is folded into the one before, so a text never ends on a stub the summary would call empty. Every part begins
  exactly where a paragraph begins. **A paragraph is a block between blank lines, with one exception that is named so it is not mistaken for a bug: a block longer than
  `BLOCK_SPLIT_CHARS` (6,000) that holds single line breaks is cut on those lines.** That is a paste with no blank lines to go by (a transcript, one speaker per line), where one block
  would be one enormous "paragraph" and a hundred thousand characters would be Part 1. **The cost, stated: a hard-wrapped paste with no blank lines at all is cut mid-sentence at a
  line wrap,** and one unbroken wall of text with no line breaks cannot be cut and is one oversized part. Neither is invented around. Parts are cut once, when the text is added, and
  the text can never change afterwards, so a stored citation cannot drift (the units of a recording are re-derived on read because a transcript can be re-cut; this is not).
- **How it gets there: `ingest-text`, a fourth sibling of `extract-document`.** The browser uploads the text to Storage as `original.txt` (the signed-URL door a PDF uses; a server action's body
  is small), `ingest-text` answers 202, cuts the parts, writes `source_pages`, has Grasp name it and marks the source ready. The source stays `processing` until the parts are written AND
  the title step has run, as audio's does. `extract-document` is untouched. The stored text is kept (a retry reads it, the source delete already removes it).
- **The title is audio's rule, one definition: `cleanTitle`** (six words or fewer, no placeholder or number, enforced in code, a bad reply rejected and never trimmed). A text under 15
  words is not titled. **The honest fallback is "Pasted text · 13 Nov"** (mine): it says what the thing is and when, and claims nothing about its content. The model's title only
  replaces it while it is still the fallback (a name someone set meanwhile is theirs). A title that cannot be written is never a failure.
- **What cannot be added (`checkText`, one answer in the browser, the server action and the function).** Empty or wordless text, text of `MIN_TEXT_CHARS` = 201 or fewer (`EMPTY_PAGE_MAX_CHARS`
  is the summary's own floor, one definition: a shorter paste has nothing askable), and text over `MAX_TEXT_CHARS` = 100,000 (measured on the tidied text). "Add text" is off until the text can
  be added; an over-long paste says why as an error, a short one as a quiet hint, an empty box says nothing.
- **NO PAGE REACHES A READER OF PASTED TEXT, in three layers.** (1) `useUnitWords` / `partWords` (`lib/part-words.ts`, `components/SourceUnit.tsx`): `SourceBody` provides whether the source is pasted,
  and every sentence the document path builds with "page" passes through `w()` at the component that renders it (the summary panel and its notice and failures, History, the start screens,
  the quiz and flashcard setup, the deck home, All cards); "leave the page" is the one phrase kept. A document's `w` is the identity. (2) `PageChip` reads "Part N", and **tapping it scrolls to the
  part and marks it for three seconds** (`highlightSourcePart`, a `grasp-cite` highlight in the read-aloud orange band, below search and read aloud in priority; the part's text and not its label; a
  browser with no highlight API still gets the scroll). (3) **The prose guard, below.** `components/PastedText.test.mjs` renders the real components inside and outside the provider and fails on
  any "page" left for a pasted source, and shows a document still says it. **Why a word-swap and not a fork of every copy builder:** a second copy of every sentence is a second thing to drift.
  It is tested at the render boundary rather than trusted.
- **THE PROSE GUARD (Sam's ruling, 13 Nov: add it).** The generators' prompts say "page" to the model (shared, unchanged), so a section, a question or a card could name one in its own words. Audio
  already refuses to store that (`recordingDb`); pasted text now does too, **in `_shared/text-store.ts` (`pastedDb`), which reuses the recording's own guards and renames nothing else**.
  A summary section whose heading or body names a page is not stored (its part stays uncovered, the sweep asks again, and it is lost honestly as `partial` / `pages_not_summarised` if it keeps
  doing it); an overview that does is stored as nothing; a quiz question or a flashcard that does is not stored (the slot is asked again, then lost, `partial`); the gap sentence "Pages not
  covered: 2" is written "Parts not covered: 2". The evidence is the author's own words and is never checked. **WHAT I CHANGED IN THE THREE VERIFIED GENERATORS, plainly, and nothing else:** each of
  `generate-summary`, `generate-quiz` and `generate-flashcards`/`index.ts` gained (a) `pasted` in the source select, (b) a `pasted?: boolean` on the job (it rides the handover), (c) the db line
  `... : job.pasted ? pastedDb(rawDb) : rawDb`, and (d) `...(source.pasted ? { pasted: true } : {})` where the job is built. All four are inert for a document: `pasted` is false, `rawDb` is chosen,
  and a test runs the same model through a file document and shows it keeps a section that names a page. The summary's line stayed on one line so its existing pin is unedited.
  **Sam regenerating one summary, one quiz and one deck on a real document is still the confirmation that the verified path is unchanged.**
- **THE TEXTAREA FOLLOWS THE RULING, NOT THE FRAME (Sam, 13 Nov).** Built on `bg/weak-50` with no border (the 7 Oct field ruling); the frame draws white with a `stroke/sub-300` border. A recorded divergence; Sam will update the frame.
  The button is the frame's orange (`fill/primary`, `text/on-primary`, as New source), disabled to `bg/weak-50` / `text/soft-400`.
- **Copy that is MINE, flagged:** the cap and refusals: "That is too long to paste (the limit is about 100,000 characters). Upload it as a PDF instead." (true: a PDF is the one file the tab takes),
  "That is too short for Grasp to work from. Add a few more sentences.", "There are no words in that for Grasp to read."; the working screen "Reading your text" / "Grasp is reading it through and giving it a name.";
  the fallback title "Pasted text · 13 Nov"; the box's accessible name "Text to add"; the reader's labels "Part N". Sam's, verbatim: the placeholder, "Upload file", "Paste text", "Add text".
- **Existing tests changed on purpose, each a pin on text this change moved (a behaviour change carries its tests):** `DeadPromises` (Paste text is no longer a dead label), the two document-reader hash
  pins in `MediaReaderPin` and `MediaRange` (the branch's one label is now `{pasted ? "Part" : "Page"}`: identical markup for a document; nothing else in the branch moved, because the provider is a separate
  wrapper component around the reader), `RecordingSummary` (the subtitle passes through `w`), `video.test` (a pasted text uploads its own blob). The test loader gained stubs for `next/cache`,
  `next/headers` and `next/navigation` so a component that imports the actions can be rendered; calling one throws.
- **Proved:** `text-parts.test.mjs` (a part never splits a paragraph over 300 random texts, exact reconstruction, every part starts at a paragraph start, numbering, the tail, the limits),
  `part-words.test.mjs`, `PastedText.test.mjs` (the sweep, the chip's scroll and highlight against a faked browser, the source pins), `_testing/text.test.ts` (23 scenarios through the real `ingest-text/index.ts`
  and the three generators with the guard, each with its document twin proving the seam inert). **Also run in a real Chrome against the style guide:** "Part 3" scrolls to part 3, marks exactly its text
  without the label, and clears after three seconds. **Mutation: 50 glue mutant pairs of `ingest-text`, the parts module, the guard and the three seams (`npm run mutate:glue pasted`), and THE FULL `npm run mutate:glue` PASS: 405 pairs, 0 survived, 0 skipped
  (the first pass skipped six whose target text this change had moved, so they were re-pointed at the new lines and re-run, all caught: a SKIP is a result to investigate). Two pasted survivors were fixed by tests (the processing flag, the gap sentence) and one is recorded below; 42 scratch UI mutants (the screen, the action, the page, the chip, the highlight, the words and every leaf that applies them), all caught after three survivors gained tests (two sentences the sweep cannot render, now pinned, and the working screen's exact copy).**
  **ONE KNOWN EQUIVALENT, not run:** removing `source.kind !== "document" ||` from `ingest-text`: the check constraint makes a pasted source of another kind impossible, so `!source.pasted` already refuses audio.
- **Not proved:** the whole flow in a signed-in session; Safari and Firefox (the highlight API, `setStartAfter`); a phone; the real model's title and summary of a real paste; **the real model writing "page 3" and
  the guard catching it** (the fake does); the 100,000-character case through the real Edge runtime (CPU limits); `pasted` against real PostgREST.
- **Deploy order: apply `20261112220248_sources_pasted.sql` FIRST** (SQL Editor, then insert its `schema_migrations` row: version `20261112220248`, name `sources_pasted`): **the source page and the three generators now
  select `pasted`, and a column that does not exist is a PostgREST `42703` that 404s every source page and fails every generation start.** Then `npx supabase functions deploy ingest-text --project-ref <ref>`
  (new) and redeploy `generate-summary`, `generate-quiz`, `generate-flashcards` the same way, then the app. Until the generators are redeployed a pasted text would work but be unguarded against prose naming a page.

### Word and text files: DOCX and TXT, as parts (13 Nov 2026)

Sam designed the Documents box as "PDF, DOCX or TXT" and it was narrowed to PDF because that was the truth. It is true again. **Built; unverified by a person: this machine has no
credentials, so no real upload has gone through a signed-in session.**

- **THE INSIGHT, and the rule it sets: neither a .txt nor a .docx has real pages.** Word computes pagination at render time and does not store it; only a PDF has pages. So BOTH
  use the PARTS system built for pasted text (runs of whole paragraphs, numbered from 1, cited "Part N", tapping scrolls and marks the passage). A text file is pasted text that arrived
  as a file; a Word file is the same once its words are out. **Nothing was written twice**: `text-parts.ts`, the Part wording, the chips and the prose guard are reused as they were.
- **THE FLAG, RENAMED: `sources.pasted` is `sources.has_parts`** (`20261113065558_sources_has_parts.sql`: a rename, so every existing row keeps its value and the check that a source
  with parts is a document). It says what it means: "this source's places are PARTS, not pages". It stays ONE flag; there is no second beside it. The job flag on the three
  generators is `parts`, the guard is `partsDb`, and `SourceBody`'s prop is `numberedParts` (not `hasParts`: `MediaRangeScope.test.mjs` forbids that word in the document reader
  because it means "a picked part" there). **DEPLOY ORDER, and the window it leaves:** apply the migration, then redeploy `generate-summary`, `generate-quiz`, `generate-flashcards`
  and `ingest-text` AT ONCE: the previous versions select the old column name and fail their start until replaced. Then the app (its upload inserts `has_parts`).
- **`ingest-text` reads all three; `extract-document` is untouched** (a test asserts it knows nothing of parts, Word or text). The reader is chosen by the STORED object's extension, which
  the server set from what it classified the upload as, so a client cannot choose it (a real .docx stored as `original.txt` is read as text and refused; text stored as
  `original.docx` is refused as not Word). After the bytes are read it is one path: `checkText`, `cutParts`, `source_pages`, the title, ready. Words differ by `via`: a pasted source has
  no `original_name` and keeps the paste box's refusals byte for byte; a file gets its own.
- **THE DOCX LIBRARY: `mammoth` 1.12.3 (BSD-2, `extractRawText`), pinned exactly, in `_shared/docx-text.ts`.** Why it, and what was checked: it is the standard reader, it returns one
  blank line between paragraphs (exactly what `cutParts` takes), and it RUNS where extraction runs (under Deno via `npm:`, as `unpdf` does). **mammoth 1.13.0, the newest when this was
  written, FAILS under Deno 2.9.7** ("ExternalPromise.resolve is not a function": its promise layer assigns to `Object.prototype.__proto__`, which Deno disables); 1.8.0 to 1.12.3 all run.
  1.12.3 is above the 1.11.0 that fixed an external-image path-read advisory, and `extractRawText` never touches images anyway. **Bump it only by running `npm run test:glue` on the new version.**
  **NOT checked: the real Supabase edge runtime** (this machine runs Deno 2.9.7; the edge runtime is its own build). It is the unproved item that matters most; if mammoth does not load there,
  `ingest-text` fails at import and the three paste paths fail with it, so check pasted text works after the deploy.
- **WHAT IS AND IS NOT READ from a Word file, measured on real files:** the body: headings, list items and table cells, each its own paragraph, accents and Yorùbá tone marks intact.
  **Not read, and not invented: headers, footers, footnotes, endnotes, text boxes, anything inside a picture.** A Word file whose substance is a footnote or a text box will read thin;
  that is the honest limit, pinned by a test so a change shows.
- **THE MEMORY GUARD, found by measurement, not assumed.** mammoth costs about 100 bytes of memory per byte of `word/document.xml` (a 1 MB body, about 620,000 characters, costs about 120 MB
  over the runtime's own; a 92 KB file unpacked to a 4 MB body and 293 MB RSS). A function killed by memory leaves the source on "processing" for ever. So the zip's own DIRECTORY (fflate,
  the only thing it is used for, never to read the document) says how big the body will be before anything is unpacked, and over `MAX_DOCUMENT_XML_BYTES` (2 MiB, about 100 times what
  100,000 characters needs) is refused with the too-long sentence. **Known and stated: a heavily formatted Word file under 100,000 characters whose body is over 2 MiB is refused with a
  sentence that talks about characters.** It is rare and the sentence is honest about the limit's intent. The directory could lie about sizes; that only hurts the liar's own request.
- **Text files: encodings, and "a file that claims to be text may not be"** (`_shared/text-decode.ts`, pure). A byte-order mark says the encoding (UTF-8, UTF-16 LE or BE); UTF-32 is
  refused. Otherwise: plainly-something-else magic bytes (PDF, zip, OLE, PNG, JPEG, GIF, gzip) refuse it, a NUL byte means binary, valid UTF-8 is UTF-8 (strict), and anything else is read as
  **Windows-1252, the ONE fallback** (an old Notepad "ANSI" file; every byte maps, so this step cannot fail, which is why the last check exists), then control characters over 1% of the text refuse it.
  It is a fallback, not detection; a file in another legacy code page (Cyrillic, Greek) will read as Windows-1252 and look wrong. That is the limit and it is not hidden.
- **THE CAPS, true and stated.** The box says "PDF, DOCX or TXT. PDF up to 50MB; the others up to about 100,000 characters." The character cap is what the text is held to (the same as pasted
  text; a 100,000-character document is about 35 pages). **Beneath it are byte guards, named when met, never a surprise:** Word 20 MB (a picture-heavy file: a 47 MB test file read with 142 MB
  of memory, so 20 MB leaves room), text 1 MB (a pre-read saving: over it is over the character cap anyway). The real object's size is checked in the function, not the client's claim.
- **Title: Grasp names the source from its content** (the audio rules, `cleanTitle`: six words or fewer, enforced in code; under 15 words is not titled). The file name stays as the honest
  fallback; the model's title replaces it only while it is still the file name.
- **Nothing downstream needed a special case**, proved: a Word file goes through summary, quiz and flashcards in `file-parts.test.ts`, citing PART numbers with no time anywhere, and the
  prose guard refuses a question and an explanation that name a page (the test asserts the model DID name one, and that no other check was what stopped it).
- **The classification** (`lib/upload.ts`): the type is trusted first (`text/plain` is text, the Word type is Word), then the extension (a browser may call a .docx a zip, or a .txt nothing).
  **Not taken: `.doc`, `.rtf`, `.pages`, `.md`, `.odt`.** A file the Documents box cannot read is now told "That file type isn't supported. Try a PDF, DOCX or TXT file." where it used to be
  told the audio formats. `documentHasParts` is the one place an upload's flag is decided.
- **Real files, not stand-ins** (`_testing/fixtures`, all small, all committed): a .docx written by macOS's own writer (`textutil`), one from the `docx` library with headings, a numbered list, a
  table, a footnote, a header, a footer and Yorùbá, a real Word 97 `.doc` made by `textutil` and renamed .docx, an empty .docx, a picture-only .docx, a 620,000-character .docx, and text in UTF-8, UTF-8 with
  a mark, CRLF, UTF-16 LE, UTF-16 BE and Windows-1252. **No file written by Microsoft Word itself was available on this machine**; Word's own output is richer than either writer's (styles, fields,
  tracked changes, comments). Run a real one before trusting it widely.
- **COPY THAT IS MINE, FLAGGED** (none was drawn): the box's line "PDF, DOCX or TXT. PDF up to 50MB; the others up to about 100,000 characters." (the frame's was "PDF, DOCX or TXT, up to 50MB.",
  which cannot be true of all three); "That file is over 20MB." / "That file is over 1MB." (the PDF's "over 50MB" is the sentence that was there); "That file type isn't supported. Try a PDF, DOCX
  or TXT file."; and the six file refusals: *too long* "This has more text than Grasp can take from a Word or text file (the limit is about 100,000 characters). Save it as a PDF and upload that
  instead."; *too short* "There is too little text in this file for Grasp to work from."; *no words* "There are no words in this file for Grasp to read."; *not text* "This doesn't look like a text file, so
  Grasp can't read it."; *not Word* "This isn't a Word (.docx) file, so Grasp can't read it. Save it as .docx from Word, or paste the text instead."; *older or protected* "This is an older or
  password-protected Word file, which Grasp can't open. Save a copy as .docx without a password, or paste the text instead."; *no text in it* "There is no text in this Word file. Grasp does not
  read words inside images." (the last echoes the PDF's own no-text sentence). The suggestion "save it as a PDF" is true: a PDF is not held to the character cap.
- **Proved:** `text-decode.test.mjs` (13, real files and the first-bytes, NUL and one-percent boundaries), `file-parts.test.ts` (24 scenarios through the real function and the real mammoth),
  `DocumentFiles.test.mjs` and the upload tests. **Mutation: the full `npm run mutate:glue` pass is 446 (mutant, function) pairs, 0 survived, 0 skipped**, of which about 45 are new for Word and text files (`"file: "`, `"docx: "`, `"decode: "`, `"parts: "`), **all caught after the survivors were
  fixed** (a guard behind a guard hid the Word byte guard until a real 3 MB Word file was read; a "reader fails" path nothing reached until a zip with a garbage body; one nonsense mutant of mine;
  three KNOWN EQUIVALENTS removed and recorded in the runner: the UTF-8 mark, the UTF-32 refusals and the txt byte guard, each reproduced exactly by a later step), plus 22 scratch client mutants.
- **Not proved:** a real upload in a signed-in session; a file written by Microsoft Word; the Supabase edge runtime loading mammoth and fflate and holding a 20 MB Word file in memory (the 142 MB
  figure is a local measurement); a phone's file picker offering .docx and .txt; Safari and Firefox.
- **Existing tests changed on purpose, each a pin on the PDF-only behaviour this change ended:** `DeadPromises` (the box names three), `upload.test` (Word and text are documents now; the not-accepted list is
  .doc, .rtf, .pages, .md, .odt), `squeeze.test` (the document ceiling is by kind), `UploadPills.test` (the document picker), the two hash pins of the document reader in `MediaReaderPin` and
  `MediaRange` (the prop was renamed; the markup is byte-identical for a document), and `PastedText.test` (the prop and column names).

### The cap on uploaded files, and the one plain phrase (13 Nov 2026, Sam's ruling; SUPERSEDES the cap, byte-guard and copy bullets of "Word and text files" above)

The 100,000-character cap came from PASTING, where it is sound, and did not transfer to files: a 152-page PDF went through Grasp while a 40-page Word file would have been refused, and
"save it as a PDF instead" showed the limit was arbitrary. **Pasting and uploading are different acts.** The paste cap stays at 100,000 (`MAX_TEXT_CHARS`).

- **The file cap is `MAX_FILE_TEXT_CHARS` = 1,000,000 characters, chosen from measurement.** Real PDFs through Grasp's own extractor (unpdf 0.12.1, this machine): a 107-page one is 63,548 characters (594 a
  page), a 152-page one 93,828 (617: that is probably the PDF Sam ran, and it is UNDER the old cap, so the old cap was not what let it through; a slide-like page is short), a 214-page one 132,803 (621),
  a 470-page book 357,091 (760). Dense prose runs about 2,500 a page, so a 400-page prose book is about a million. A million is 2.8 times the 470-page book and above anything met in ordinary use. It is
  not infinite on purpose: one source of several million characters is a very large generation bill.
- **The REAL limit on a Word file is the memory guard** (`MAX_DOCUMENT_XML_BYTES`, 2 MiB of `word/document.xml`, measured at about 100 bytes of memory per byte). In characters that is about 1.2 million of light
  markup, about 500,000 at ordinary Word markup (about 4 bytes of XML a character) and about 240,000 at very heavy markup (a textutil-made file runs 9). So for Word the guard usually bites before the cap, and the
  cap is what a plain text file meets. **A file the guard refuses gets its honest reason, not a character count**: code `docx_too_big`, "This Word file is too large for Grasp to open. Try saving it again without
  extra formatting, or split it into smaller files." (a test builds a real Word body over the guard and one under the cap, and asserts each gets its own sentence).
- **Byte guards are 20 MB for Word AND text** (text was 1 MB: a pre-read saving that is not needed now the cap is a million; 20 MB of text is a 40 MB string, comfortably held). A Word file over 20 MB gets the
  memory sentence (it is too large to open), a text file over it the character one.
- **The box says one plain phrase, one unit: "PDF, DOCX or TXT, up to 20MB."** (MINE, flagged.) It is true of all three as a floor: a PDF is in fact allowed up to 50MB and a reader who brings a bigger one is told
  "That file is over 50MB." The line understates PDFs rather than naming two numbers; Sam can rule it "up to 50MB" only if Word's byte guard is raised to match, which the memory measurement (a 47 MB file read with 142 MB,
  plus the two copies the download makes) does not support without testing on the real edge runtime.
- **Refusals revisited (MINE, flagged):** *file too long* "This has more text than Grasp can take from one file (the limit is about 1,000,000 characters). Try splitting it into smaller files." (no escape into another
  format, and no page count, which a reader of parts must not be shown); *paste too long* "That is too long to paste (the limit is about 100,000 characters). Upload it as a file instead." (was "as a PDF"); *Word too
  large* as above; "That file is over 20MB." now serves Word and text alike. The other file refusals are unchanged.
- **Proved:** a real 620,000-character Word file (8,000 paragraphs, over the old cap) now becomes 150+ parts; 150,000 characters as a text file is read and the same text pasted is still refused with the new paste
  sentence; a Word body of over a million characters under the memory guard gets the character sentence; one over the guard gets `docx_too_big`; the full pass is now 453 pairs, 0 survived, 0 skipped (the two byte guards being equal
  makes swapping them equivalent, recorded in the runner). **Not proved:** a million-character ingest on the real edge runtime (CPU time and memory; locally 620,000 characters took 119 ms).

### The New source screens, after Sam's rulings on NEW-SOURCE-DIFF.md (14 Nov 2026)

All five frames (`Document upload — file`, `— paste text`, `Video - upload`, `Audio - upload`, `Record — before you start`); the diff and each divergence are in `NEW-SOURCE-DIFF.md`. **Nothing about what these screens DO changed**: the same uploads, the same
recorder, the same ingest. Built; **not seen in a signed-in session** (no credentials here); seen on the style guide, light and dark, at 1440, 390 and 360.

- **THE SUPPORTING-TEXT COLOUR (the important one).** `#99a0ae` (`text/soft-400`) is 2.63:1 on white, under the floor even for large text, and it was in the frames AND the build, so it is the design system, not a drift. **Moved to `text/sub-600` (7.13:1)
  wherever it did the job of supporting text. 19 product sites in 15 files, plus 15 style-guide captions:** Home's lead line and its "or"; the processing line; the summary working line; the Record "Optional" tag; the upload box's format line; the Library
  date-group heading, the row's chips and the row menu's trigger (a working control: sub-600, strong on hover); the OTP expired hint; the history and source "Page N" micro-labels; the sidebar's unselected nav items, its "Recent" caption, the account email
  and its chevron; the index note; the empty state's line; the source card's type label. **LEFT ON PURPOSE, where low contrast is the point (43 lines in 22 files, pinned by file in `NewSourceScreen.test.mjs`):** every disabled control (buttons, chips,
  steppers, the muted read-aloud volume, Select, Input, the social button while it starts); every placeholder; the "not available yet" tiles and Home's disabled link row; decorative dots and bullets; and icons beside text that says what they mean (field icons,
  file-type icons, icon tiles). **One judgement call to flag: `Button`'s `ghostSoft` (the grey "Back" on All cards) stays soft-400**: it is a WORKING button, but Sam ruled it grey on purpose on 10 Oct ("Back" is not a primary action); at 2.63:1 it is the
  one enabled control left on the grey, and he may want it moved. **The token is unchanged** (`--text-soft-400` is still `#99a0ae`, `#717784` in dark): inactive things still use it. **A consequence to know about:** where a line used soft-400 to sit BELOW a
  sub-600 neighbour (Library chips and dates, the sidebar caption), the two are now the same colour and the hierarchy is carried by size and weight alone. Dark was checked numerically (sub-600 is `#99a0ae`, brighter than the `#717784` it replaced; the
  disabled chips stay `#717784`); a person should look at the Library and the sidebar in dark. **A guard stands behind it:** a test fails on any NEW use of soft-400 outside the allow-listed files and counts.
- **ONE ORANGE BUTTON.** `Add text` is the dark `primary` button, like `Browse files` and `Start recording`. The 7 Oct rule stands: **New source is the one orange button, every other button is black**, which is what makes the orange mean something. The
  frames draw `Add text` and `Browse files` orange (white ink at 3.16:1 on the Document frame, dark ink on the others): frame to be corrected.
- **THE TAB BAR** is the frame's: a full-width underline bar, an icon and a label on each tab (`file-02`, `play-list`, `mic-02`), the active one orange with an orange underline (`UploadTabs`). **Divergences, for the frame to catch up:** the active orange is
  `orange/600` `#c83f04` (5.04:1), not the frame's `#fb7237` (2.78:1), the step the active transcript line already uses, and the underline takes it too (an indicator needs 3:1); **no chevron after each label** (the frame draws one; it reads as a menu that
  opens, and Sam's ruling did not mention it, so it is not built); **below 420px the icons are hidden** so "Audio & video" fits a 360 phone (the three labels would otherwise truncate); the tabs are `flex-auto`, not equal thirds, for the same reason.
- **THE PANEL** (`UploadPanel`, from 1280px, in `UploadShell` beside the upload): the source type for a header, the welcome, and Quiz, Flashcards and Summary **disabled** (the inactive look: weak ground, soft-400, `cursor-not-allowed`). To read as "not yet" and
  not broken, the line under the headline changes from "Pick a tool to generate from this source." to **"Add a source first, then pick a tool."** (MINE, flagged: the invitation would invite a press that does nothing). Its header follows the tab (Document,
  Audio/Video, Record). **Not drawn, by earlier rulings:** the ask box, `Quick`, `Beta` (6 and 7 Oct) and the minimise `–` (piece 9).
- **THE PANE HEADER** (`UploadPaneHeader`, from 1024px; below that the top bar already names the screen): `Untitled` (the frame's word; there is no source to name yet) and the orange New source, which on this page points at itself, as drawn. **No Share** (11 Nov).
- **TYPE FOLLOWS THE FRAMES:** the desktop Document heading is `cal-2xl` 28/32 (was `cal-xl` 24/28); the upload format line and the Record intro are `body` 16/26 (were `body-large` 18/28). Phones are unchanged.
- **THE TEXT FILE GUARD IS 5MB** (was 20MB, which I set on 13 Nov). Measured: a text file peaks at about 12 times its size in memory, 20MB at 247MB (very likely over what the runtime allows, so a big text file would have CRASHED rather than been refused) and 5MB at
  102MB. 5MB is above any text under the million-character cap, so nobody loses anything. **The box line became "PDF, DOCX or TXT. Up to 20MB, or 5MB for text."** (MINE, flagged: "up to 20MB" stopped being true of text). The refusal is "That file is over 5MB."
- **NOT CHANGED, and Sam will fix the frames:** the Audio and Video frames still say "Drag and drop your document" and claim "high-accuracy transcriptions", a promise nothing measures. The build says "Drag and drop your audio/video file" and the real formats and limit.
- **COPY THAT IS MINE, FLAGGED:** "Add a source first, then pick a tool."; "PDF, DOCX or TXT. Up to 20MB, or 5MB for text."; "That file is over 5MB."; `Untitled` (the frame's, kept). Everything else is existing copy or the frames'.
- **Proved:** `components/NewSourceScreen.test.mjs` (16: the tabs, no chevron, no segmented ground, orange/600 and the recorded divergence, the header with no Share, the panel disabled on each tab with no ask box, the welcome unchanged elsewhere, Add text dark, the type steps, the
  chrome above every idle tab, the pinned soft-400 leftovers by file, and that the moved lines are sub-600), `lib/upload.test.mjs` and `text-decode.test.mjs` for the 5MB, and `file-parts.test.ts` for a real 7MB Word file read under the 5MB text guard (which is what kills a swapped-guards
  mutant). `check:overflow` clean at 360 and 390. **Mutation: the full `npm run mutate:glue` pass is 454 pairs, 0 survived, 0 skipped, and 25 scratch client mutants of this change are all caught.** **Not proved:** a real upload through the new tab bar in a signed-in session; the panel at 1280px on the real page (the style guide shows it in a 1180px box); a phone.
- **Existing tests changed on purpose (a behaviour change carries its tests):** the two document-reader hash pins (`MediaReaderPin`, `MediaRange`: the "Page N" label's colour moved to sub-600, no structure moved), `DeadPromises` (the page renders the shell), `PastedText`
  (Add text is the primary button), `Recorder` (the Record tab is in `UploadTabs`), `upload.test` and `text-decode.test` (5MB).

### Links: the fourth source type (14 Nov 2026)

Sam's rulings, built. **Built; not seen in a signed-in session (no credentials here), and the Edge Function has not met the real Supabase runtime or the real open web: it was run against
saved real pages.** The row and every state are on the style guide, light and dark, at 360 and 390.

- **A link is worth adding only when Grasp can read ENOUGH from it.** A source nothing can be generated from is a bookmark, not a source, so too little text is refused AT THE PREVIEW, with a reason, and nothing dead lands in the Library.
  **"Enough" is not a number picked for the purpose:** it is what the generators need. The smallest quiz or deck is five questions and each owes one askable chunk, so a page is enough when `cutParts` and `chunkPages` (the generators' own functions)
  give at least `MIN_LINK_CHUNKS` = 5 chunks of more than `EMPTY_PAGE_MAX_CHARS` (`_shared/link-text.ts`). **Measured on real pages:** Wikipedia "Impact assessment" 665 words / 5 chunks (passes, just), the React docs 1,787 / 12, a Scientific
  American article 2,477 / 15, a New Yorker article 1,075 / 7, a Wired article 882 / 6; **refused:** example.com 25 words / 0, X's page for a profile 17 / 0, a YouTube watch page 0 / 0, **and a real 672-word Scientific American article at 4 chunks.** That last one is the
  honest cost of the rule: a short article can be refused, depending on how its paragraphs fall. It is one constant if Sam wants it looser (4 would let that article in; the quiz would then offer fewer than five questions for it).
- **THE BOX IS IN BOTH PLACES:** Home (the row as drawn, in place of the dead "Paste a link / Not available yet") and a fourth New source tab, `Link`. One component (`LinkBox`) in both. The tab has no frame: its heading "Paste a link" and line "A web page or an
  article. Grasp reads its text." are mine. **Home has no "Not available yet" left.**
- **NO SPECIAL HANDLING FOR VIDEO, OR ANYTHING.** The page is fetched, its readable text taken, enough of it required. A YouTube page has a title and a description and no readable article: **Readability returns 0 characters for the real watch page**, and it fails the
  check by itself and says so. No YouTube logic, no captions (their API serves only a video's owner, and the libraries that appear to work scrape an undocumented endpoint against their terms): a test reads the code and fails if the words appear, and
  asserts exactly ONE request was made for a YouTube address. **No paywall rule either.** Scientific American marks every article `isAccessibleForFree: false` yet serves the full text, so that marker would refuse readable pages; it was looked at and left out.
  A page that serves only a teaser with enough words will be accepted as that teaser. That is a known limit, not a defect we can detect.
- **A link that cannot be read is a normal outcome, made fast and honest.** One request (no retry), at most four redirects, 7s per request and 12s in all, 3MB of body read as a stream and abandoned past the cap, HTML only. A refusal is a 200 with a reason, not an error.
- **THE SHAPE:** preview (`ingest-link`, `{action:"preview", url}`) fetches, reads and decides, and writes NOTHING; "Add as source" creates a `link` source with `has_parts` (`createLinkSource`) and `ingest-link` reads the page AGAIN (the same checks: a page that changed fails
  honestly) into numbered PARTS, named by the page's own title, with `source_url` (the FINAL address after redirects) and `original_name` (the host). A second fetch of one page, on the reader's explicit press, is the price of not storing a preview. A web page has no pages,
  so it is the PARTS system: everything downstream (summary, quiz, flashcards, the prose guard, "Part N" chips) is unchanged, proved by a summary run in the glue tests.
  **Migration `20261114173111_links_have_parts.sql`** relaxes `sources_has_parts_is_document` to allow `link` (the table already had the `link` kind and `source_url`). **Apply it first**, then deploy `ingest-link` (new), then the app.
- **SECURITY (SSRF), `_shared/link-guard.ts` and `link-fetch.ts`.** Only http and https, no credentials in the address, **ports 80 and 443 only**, a public-looking name (not `localhost`, not a single label, not `.local` `.internal` `.lan` `.home.arpa`), and the name is RESOLVED and
  **every** address it resolves to must be public: loopback, private, link-local (which includes the cloud metadata address 169.254.169.254), carrier-grade NAT, multicast, reserved and documentation ranges, and the IPv6 equivalents including an IPv4 address written inside an IPv6 one
  (mapped, compatible, NAT64, 6to4). One blocked address among several refuses the host (the shape of a rebinding attempt). Redirects are followed BY HAND, each one parsed and resolved and checked again. `new URL()` normalises `http://2130706433/`, `0x7f.1` and octal forms to dotted
  decimal, so disguised IPs are judged as what they are. The guard fails closed (a string that is not an address is refused). **The refusal says the same thing whatever the address was** (a test asserts loopback and metadata give identical answers), so it maps nothing. The function
  requires a SIGNED-IN USER, not just a valid token (the anon key is a valid token): without that it would be a page-fetcher for the internet. Grasp says who it is (`Grasp/1.0 (study tool; reads one page when its user pastes the link)`), sends no cookie and no referrer, and does not pretend to be a browser.
  **KNOWN LIMITS, stated:** (1) **DNS rebinding:** the name is resolved by the guard and again by the runtime when it connects, so a hostile DNS server that answers differently the second time could slip a private address past; closing it needs the connection pinned to the checked address, which
  the runtime's `fetch` does not offer. (2) **No per-user rate limit:** a signed-in user could call the preview in a loop; the client never does, and there is no scheduler to add one to. (3) Only the page's TEXT is kept and nothing it says is executed, but the picture the page declares is loaded by the READER'S browser (see below).
- **EXTRACTION: `@mozilla/readability` 0.5.0 over `linkedom` 0.18.5, both pinned**, in `_shared/link-extract.ts`. Readability is the algorithm behind Firefox's Reader View (Apache-2.0); linkedom is a small DOM that runs without a browser (ISC); jsdom was the other candidate and is far heavier for no gain here.
  **They run under Deno through `npm:` as `unpdf` and `mammoth` do (checked on real pages here, Deno 2.9.7); NOT checked on the real Supabase edge runtime**, so check a preview works right after the deploy. What comes out keeps the page's own paragraphs (a blank line between blocks, a line break for `<br>`,
  list items as their own lines); **table cells were found NOT to come out separately** (Readability treats a small table as layout) and that is left. A page with an empty or broken body gives no text, which is "too little", never an error.
- **THE PREVIEW ROW** (frames `Home dashboard link detected`, `Link failed — cannot fetch`): the link tile, the field, a round dark submit arrow; below, a card with the thumbnail, the title, `host · N words · kind`, **Add as source**, and a cross. The kind is `article` only when the page says `og:type` is article, else `web page`: never a guess, never `video`. The
  length is a MEASURED word count. **The thumbnail is the page's own declared picture (`og:image`), https only, loaded by the reader's browser with no referrer; Grasp does not copy it.** It means the reader's browser contacts that site's image host (as opening the page would); if it will not load, or there is none,
  the link glyph shows. Flagged: a privacy trade, easy to remove.
- **DIVERGENCES FROM THE FRAMES (the frames to be corrected):** `Add as source` and `Try again` are the DARK primary button where the frames draw them orange (the 7 Oct rule, Sam's 14 Nov ruling: New source is the one orange button); the meta line is `text/sub-600` where the frame draws `#99a0ae` (2.63:1); the
  failure body is `state/error/text` where the frame draws `#fb3748` (3.35:1); the radii 15 and 16 are the scale's 14; the card stacks (text, then the buttons) below 640px, which the frame does not draw. The frame's meta shows a duration (`41:20`); a web page has none, so the length is its word count.
- **COPY: Sam's, verbatim:** "Couldn't reach this link", "Add as source", "Try again". **His second sentence ("The video may be private or removed. Check the address and try again.") is NOT used as written:** it is for a video and Grasp has no video logic. **MINE, every one flagged:**
  *unreachable* "The page may be private or removed, or it may not let Grasp in. Check the address and try again." (his sentence with "page" for "video" and one clause added, because a site refusing a program is the commonest reason);
  *not public* (title "Couldn't reach this link") "Grasp can only read public web pages."; *unreadable* "Couldn't read this link" / "This address isn't a web page Grasp can read. It may be a file, or too large.";
  *too little* "Not enough to read here" / "This page has too little text to make anything from. A page that is mostly video or pictures, or that needs a sign-in or JavaScript to show its words, can't be read." (a video is named as an EXAMPLE of a page with little text, not as a case the code knows);
  *not a web address* "That isn't a web address" / "Check that it starts with https:// and try again."; *the check itself failed* "Couldn't check this link" / "Something went wrong on our side. Try again in a moment."; the status lines "Looking at this page…" and "Reading this page…"; the field's name "Link to a web page", the
  arrow's "Check this link", the cross's "Clear this link"; and the tab's "Paste a link" / "A web page or an article. Grasp reads its text.". The placeholder "Paste a link" and `Untitled` are existing words.
- **THE TAB BAR IS NOW FOUR TABS, MEASURED (14 Nov 2026), not squeezed.** Icons hide below a 420px viewport (as with three tabs). The widths are the real pane (viewport minus the two 8px gutters), with `flex-auto` tabs:

  | viewport | pane | tab widths (Document / Audio & video / Record / Link) | label room | icons |
  |---|---|---|---|---|
  | 360 | 344 | 95 / 119 / 75 / 55 | every label fits untruncated; the tightest has 14px either side | hidden |
  | 390 | 374 | 103 / 126 / 83 / 62 | untruncated | hidden |
  | 420 | 404 | 110 / 134 / 90 / 70 | untruncated, 0px overflow; the tightest (Audio & video) has 11px to spare with its icon | shown |

  What it takes: nothing new. The labels need 233px in all (68 + 91 + 47 + 27); with icons and gaps four tabs need about 361px, so the 420px rule leaves 43px at the threshold and the icons could in principle show from about 380px, but that leaves 13px of slack across the bar and was judged a squeeze, so it stays at 420.
- **Proved:** `link-guard.test.mjs` (9: every range at both edges, v6, mapped, disguises, fail-closed), `link-text.test.mjs` (4, the boundary and stub chunks), `link.test.ts` (29 glue scenarios on REAL saved pages: Wikipedia, Scientific American, X (JavaScript only), a YouTube watch page (first 400KB), example.com, a 403; redirects; 24 private addresses and
  disguises; names that resolve privately, including one public and one private; a redirect to metadata; the add, the retry, the failure at add time; a summary through the guard), `LinkBox.test.mjs` (12, every state rendered through the real component). **Mutation: the full `npm run mutate:glue` pass is 517 pairs, 0 survived, 0 skipped (63 of them new, for links), plus 32 scratch client mutants of the box, its decisions, the actions and the tab, all caught** (survivors were the stateful box's own logic, which a static render cannot reach: it was moved into pure functions and tested, and the component's use of them is pinned).
  Equivalents recorded in the runner: removing the `::1` and `::` rules in the guard (the IPv4-compatible rule below them blocks both).
- **Not proved:** a real preview and add through a signed-in session; the real edge runtime loading Readability and linkedom and resolving names (`Deno.resolveDns`); real sites that block bots or serve different HTML to a program; a phone.
- **Existing tests changed on purpose:** `DeadPromises` (Home has no "Not available yet" left; the page renders the shell), `NewSourceScreen` (four tabs, the soft-400 list), `DeadPromises` for `SourceTab`.

### The ask box is removed, and "Analyze for insights" with it (19 Nov 2026, Sam's ruling)

**Grasp does not answer questions about a source, and nothing in the product offers to.** Not planned, not "later".
Reasons, his: the three tools make things a reader KEEPS (a summary, a quiz, a deck), and a chat answer evaporates when the
summary regenerates (his October ruling: the thread lives only as long as its summary); and the cost per question is small but
the FREQUENCY is unbounded: it is the one thing in Grasp that scales with chattiness rather than with sources, which is not
something to ship before there is a pricing model.

- **What was removed from the build: nothing, because it was never built.** The box was drawn at the foot of the Summary, welcome,
  Record and Audio & video panels, and was never rendered, even inert (6 and 7 Oct). A sweep of `app/`, `components/`, `lib/` and
  `supabase/` found: no ask input, no "Analyze for insights", no ask-thread table, no migration, no function, no placeholder, help
  line or empty state that refers to asking. The welcome's supporting line already read "Pick a tool to generate from this source."
  What was stale was only WRITING: comments saying the box "returns with Phase 3" or "when the box is built" (`WelcomePanel`,
  `SelectionMenu`, the style guide's notes) and four docs (`PANEL-UI.md`, `SUMMARY-UI.md`, `SCREENS.md`, this file). All now say it is not planned.
- **Pinned:** `components/NoAsking.test.mjs` renders the welcome (with and without a source), a finished summary's chrome and the
  selection menu and fails on any ask or insights wording, and scans every shipped source file's STRINGS for the same.
- **If asking ever returns it is narrower: select a passage, ask about THAT.** Do not build towards it; do not make it harder.
  The selection menu is where it would live, which is the only reason that menu's comment names it.
- **The frames diverge, and Sam will update his file:** `05 · Summary — after a question` (the whole thread), the ask box on
  `04 · Summary ready`, the welcome, and the Record and Audio & video sections, and "Analyze for insights" beside the edit
  and copy icons under a finished summary. Build is the record.
- **Not changed:** the summary, quiz, flashcards and all four source types (no behaviour file was touched outside comments).

### The 4-minute window is defined once (3 Oct 2026)

`RUNNING_WINDOW_MS` in `supabase/functions/_shared/claim.ts` is the **only**
place the number is written. It had been three copies — the summary's literal,
`STALLED_AFTER_MS` in `lib/stall.ts`, and the New summary button's rule —
held together by a test that read one of them as *text*, which meant a test
that was wrong about where a constant lived. That was not a coupling worth
keeping, so it is gone rather than guarded.

- The generators (`generate-summary`, `generate-quiz`) import it.
- `lib/stall.ts` derives `STALLED_AFTER_MS` from it. The shared module has no
  runtime dependencies, so the UI can import it; the other direction would not
  deploy, because an edge function bundles only its own directory.
- The History **New summary** button re-enables on `isStalled`, so it follows.
- `lib/stall.test.mjs` fails if a generator grows a private copy, if the number
  appears twice in `claim.ts`, or if the UI threshold stops being the shared one.
  (It was edited to read the shared constant: the rule was never "don't touch a
  test", it was "don't edit a test to make a behaviour change pass".)

**Anything that changes what "alive" means still has to be decided as one
thing:** the heartbeat cadence (`activities.phase` writes), the worker wall
clock, or the window. The heartbeat fixed the known cause of a false stall, but
a single long model call still writes nothing while it runs, so the window is a
judgement about the longest silence a healthy run can have.

**The quiz attempt lock deliberately has no window.** It refuses on
`status in ('processing','pending')`, not on "touched recently" — a fourth copy
of the number would defeat the point of this section, and lifting the lock after
four silent minutes would expose exactly what it hides. See the quiz section.

### The watcher: a terminal row pauses it, never silences it (3 Oct 2026)

`useWatchedRow` is a thin wrapper over `lib/row-watcher.ts`, which has the fetch,
the subscription and the timers injected so the failing sequence can be tested
without React or a live channel — the same pattern as the speech stub. Five
rules, each proved red by breaking it once:

1. A terminal row **pauses polling**. It never makes the watcher deaf.
2. Any later row, from an event or a poll, is delivered; a non-terminal row
   **resumes** polling.
3. `refresh()` resumes polling and reads now, so a caller that has just started
   work can say "look again" without waiting for an event a dropped socket may
   never send. `SummaryPanel` calls it after the server accepts a run, so the row
   it reads is already `processing` and not the finished one it was opened on.
4. A fetch that began before an event arrived is **discarded** — it may be older
   than the event, and would put a stale terminal row on top of a fresh one.
5. A failing read is **reported once per streak and never thrown**. The old hook
   discarded the error, so a poll that could never succeed looked exactly like a
   job that had not finished.

**The start-once guard is per watched row, not per component.** `startedRef` was a
flag that lived as long as the component, so after a failed extraction, Try
again and a second upload, `DocumentUpload` watched the new source and never
started extracting it — the same family of bug, found while auditing callers.
`createStartGate` keys it by `table|filter|match`: a second row starts its own
job, and a re-mount of the same watch (React's double-invoked effects) does not
start it twice.

**Callers:** `SummaryPanel` was hit by the latch. `DocumentUpload` was not (every
upload watches a brand-new source id, so the effect re-runs), but was hit by the
start guard. The quiz will use the same hook with `match: { kind: "quiz" }` and
is covered by both fixes; it should call `refresh()` after starting a run, as the
summary does. `lib/use-watched-row.test.mjs` fails if the hook grows a latch of
its own or the panel stops calling `refresh()`.

Not covered: the History "New summary" button is still enabled while a run is in
progress. The server now answers 409 and the panel attaches, so it costs nothing,
but a button that does nothing is the kind of thing worth a decision later.

**Verified (4 Oct 2026).** Sam watched the panel in a browser, on a source with an
existing summary, click New summary, and it went processing → progress → finished
summary on its own with no reload. A trace from the probe corroborates it: the
channel `SUBSCRIBED` with Realtime's `Subscribed to PostgreSQL … ok` for
`activities` (so the table is in the publication); `refresh()` reached the live
watcher instance, not a stale one; every row reached the panel within about 5 ms
of arriving; the final `ready` landed 8 ms after its database write; and the
watcher that had opened on a `ready` row heard the whole next run. **The original
failure was the pre-fix build, running before the dev server was restarted.** The
latch is dead. This was "built, unverified" until then; it is not any more.

**The probe stays, behind its flag** (`lib/watch-debug.ts`). Off unless
`localStorage.setItem("grasp-watch-debug", "1")` is set on that origin and the
page reloaded; read the trace with `copy(JSON.stringify(window.__graspWatch,
null, 1))`. It records channel statuses and Realtime `system` messages, every
event, every poll tick and fetch (with stale ones marked), every `refresh()` and
the watcher instance it reached, and what the panel did with each row. It is
**redacted at write time**, not by asking whoever pastes it to check: JWTs,
bearer headers, secret-named parameters and keys, and any opaque run of 32+
characters are masked, and rows are cut to an allowlist (ids, states, timestamps)
so no title, message or section text can reach it. Tests cover the leaks that
matter, including 300 randomised planted secrets, and every layer was broken once.
It exists because this watcher failed a human test twice and a reasoned diagnosis
was wrong the first time. The next live-update bug should start from a trace.

**No 2 s unconditional poll (dropped).** There was no evidence for it. In the
trace Realtime delivered the first three events as one burst about 11 s late, and
the 4 s poll plus `refresh()` carried the state across the gap without anything
breaking — that is the mechanism working, and polling faster would only churn. The
point of the ruling, that the UI must not depend on the subscription, is already
true: polling is independent of it.

**Which rows the panel acts on (4 Oct 2026).** The same trace showed one change
producing five deliveries — a fetch, three events (two older than the fetch, one
equal), and a poll — and each started a round trip for the summary's sections,
four of them inside 1.5 s. The activity row does not carry its section count, so
the only signal available *before* the fetch is the row's own version.
`lib/row-version.ts` gates each row on `updated_at`: act only if it is newer than
the newest already applied; an identical version is a `duplicate`, an older one
`stale` and is never applied, so a late burst can no longer put the screen
backwards either. Ordering is to the **microsecond** (`Date.parse` stops at the
millisecond and would merge two real writes into one), server timestamps only (the
browser's clock ran ~0.3 s behind), and a row with no readable version always
applies — never guess a row away. The gate is **seeded from the version the server
rendered the page from**, so the catch-up fetch of that same row no longer costs a
round trip for sections the page already carries (the trace shows exactly that
fetch at every load). Separately, only the newest summary fetch may write to the
screen: two in flight can finish out of order. Run over the thirteen real
deliveries in that trace it acts on seven and skips six. Tests are built from
those rows; every part was broken once. **Not yet seen live** — the next run with
the probe on should show `row-skipped` entries and a `loadSummary` only per new
version.

**The 14.4 s from click to `startSummary` returning is not explained yet.** What
is known: in the trace the claim landed 7.0 s after the click and the response
reached the browser 7.2 s after the claim; the function's own work after the claim
is a few database writes (the two writes it makes are 170 ms apart), so most of
that time is outside the function's own work. An earlier click on the same path
(first summary of a source, nothing to replace) took **2.4 s**, so it is not a
constant cost. The dev server's log has no per-request timing, and both clicks are
followed within milliseconds by Next's `::highlight` CSS warning, which is a
compile-time message — whether that means the server action triggered a dev
compile is **not established**. Needs the function's own log for that run
(Invocations: execution time; `Booted`; the `generate-summary start:` line) to
separate dev server from network from function.

### Two watchers on one source: one channel each (5 Oct 2026)

The source page crashed on load after quiz piece 2: "cannot add `postgres_changes`
callbacks for realtime:watch:activities:<id> after `subscribe()`". The channel topic
was `watch:<table>:<source id>`, and `@supabase/realtime-js` returns the EXISTING
channel for a topic that is already registered, on which `.on("postgres_changes")`
throws once it is joining. Before piece 2 a source page had one watcher; the quiz
panel made two on the same table and source, and the second was handed the first's
channel. **Reproduced against the real client with no network** (same topic: the same
object, and the exact error; a topic with a suffix: a distinct channel), which is why
no before-fix trace was taken.

- **The fix: the topic ends in a per-watcher instance id**
  (`watch:<table>:<id>:<instance>`), built in `lib/watch-channel.ts`
  (`openWatchChannel`), which the hook now calls and which no longer builds a topic
  itself (a test fails if it does). The probe logs `channel-open` with the topic before
  anything can throw, so a watcher that refused is the one with a `channel-open` and no
  `channel-status` after it.
- **The `removeChannel` race was the better half of the finding.** `removeChannel` is
  async and the topic stays registered until it finishes, so a watcher that
  re-subscribed fast enough — React's double-invoked effects, a changed dependency —
  could be handed back the channel that was being torn down. Nobody reproduced that on
  purpose. A unique topic removes it; the hot re-subscribe case is in the test.
- **The accepted cost, recorded so it is not a surprise: one subscription per watcher
  per open source, each hearing the other watchers' events and discarding them** (a
  Realtime filter takes one condition, so a watcher cannot ask for only its kind).
  With four activity kinds that is **four channels on one source page**. Fine now, and
  the kind of thing that becomes a limit without anyone noticing: **if a page ever
  mounts many watchers, one shared channel with a ref-counted fan-out becomes worth
  building.** It was not built now: it is more machinery with its own failure modes,
  to save a cost nobody has measured.
- **The general gap, not only the specific bug: every watcher test mounted exactly
  one.** This is the third watcher bug to reach a browser past a green suite (the latch
  that went deaf after a terminal row, the start-once guard that outlived its row, and
  this), and each time the suite only ever exercised a single watcher. `lib/watch-channel.test.mjs`
  opens two, then three, on the same source with the real client, the way the page does,
  closes one and checks the other survives, and re-subscribes hot. Any future piece that
  mounts a second watcher on a page is covered by it; any that adds a different kind of
  watcher should add its case here.
- **Proved red:** with the topic built without the instance (the original bug) six of
  seven fail, including the two-watcher and hot-re-subscribe cases; removing every
  channel on cleanup, dropping the `channel-open` line, and building a channel in the
  hook each turn it red.
- **Verified in a browser (5 Oct 2026, Sam's trace, `localStorage.setItem(
  "grasp-watch-debug", "1")`).** The page loads. Both watchers open on their own
  channels by name (`watch:activities:<id>:5` for the quiz, `…:6` for the summary), both
  reach `SUBSCRIBED`, and both get Realtime's "Subscribed to PostgreSQL … ok" (so
  `activities` is in the publication and the filter is usable). Each fetched its own row
  (the summary `partial`, the quiz `ready` 10/10), the summary's was skipped as a
  `duplicate` of the version the server rendered, and both paused polling on their
  terminal rows. **The hot re-subscribe case ran live, unprompted:** the trace opens
  instances 3 (quiz) and 4 (summary), unmounts and closes both before they subscribed
  (`CLOSED`) — React's development double-mount — and reopens as 5 and 6, which were not
  handed the dying channels. That is exactly the race the test covers, seen once outside it.

### Never assert a page is empty without evidence (27 Sep 2026)

Page 15 was reported as "had nothing to summarise" and it has real content.
That is the app asserting something false about the reader's document, which is
the whole class of bug this run of work existed to remove.

- **The model's word is not evidence for that claim.** The sweep prompt offers
  "return nothing" as a valid answer, and the model takes that exit readily.
  Tightening the prompt alone would have made it rarer, not wrong less often.
- **The page's own extracted text is the cross-check.** "Had nothing to
  summarise" is only said when the page carries at most
  `EMPTY_PAGE_MAX_CHARS` (200) of text — enough for a cover or title page and
  not much else. Deliberately conservative: under-claiming costs a weaker
  sentence, over-claiming tells someone their page is empty when they can see
  that it is not.
- **Three claims, in descending order of what we can support.** Nobody asked
  about the page → `incomplete_coverage`. Asked, and the page's own text is
  short → `pages_without_content`, no retry. Asked, and the page plainly has
  content → `pages_not_summarised`, which says "Page 15 couldn't be
  summarised" and offers a retry. The last one is a claim about us rather than
  about the document, which is why it needs no evidence.
- **The sweep logs what it sent**, before the call so it survives a failure:
  page number, chunk ids, character count and the first 200 characters. If the
  chunk lookup ever hands a page the wrong text, the model is answering a
  different question and that is where it shows.

### Two layout bugs in one element (27 Sep 2026)

The summary panel did not scroll. Below the fold was unreachable — roughly
three sections of however many there were.

- **Never give the summary aside a `display` breakpoint override.** Its closed
  state carried `xl:block`, which beat `flex` at `xl`, which killed
  `flex-col`, which made `flex-1` and `min-h-0` on the scroller inside it mean
  nothing. The scroller grew to its content (measured at 3194px) inside an
  `overflow-hidden` box of 638px. CLAUDE.md already recorded `min-h-0` as the
  prerequisite for pane scrolling; this is the other way to break the same
  thing, by removing the flex context those properties need.
- **`aria-hidden` was keyed off `sheet === "closed"`**, which is the normal
  desktop state — so the entire summary panel was hidden from screen readers
  on every desktop load. Visibility is `invisible` / `xl:visible` now:
  `visibility: hidden` takes it out of the accessibility tree below `xl`,
  leaves it in at `xl`, and still transitions, so the slide survives.

**The 5→3 section count was the clipping, not content being replaced.** Within
a run sections only ever grow — batches append, the sweep appends and re-sorts
by page. The overview is written *last* and renders *above* the sections, so
when it arrived it pushed the list down inside a clipped box and the visible
count fell. Sections can shrink in the database, but only on a user-initiated
retry: a regenerate deletes them and a resume prunes from the gap. Neither
happens while someone is reading.

### Per-file history is the panel's default view (28 Sep 2026)

Piece three of Phase 4, from "File history — panel" (5631:7524), "nothing yet"
(5631:7813) and "viewing a quiz" (5631:8102). It is **not a route** — it is
what the source page's right panel shows before you open anything.

- **History is the default; an activity is something you open from it.** The
  panel used to render the summary directly, which left no place to say what
  else had been made from the source or that making a new one replaces the old.
- **The way back lives in the header, not in each activity.** "From a viewed
  activity there is always a back button to the default history view" is a
  locked decision, so it is structural: opening an activity puts a `History`
  button in the panel header. An activity cannot forget to provide one.
- **The mobile pills stand in for the History list.** The desktop panel opens
  on History; the mobile frames put the pills in the top bar and tapping
  Summary raises the sheet with the summary already in it. One `SummaryPanel`
  serves both, so its view cannot be chosen by breakpoint — the pill announces
  what it wants through `SOURCE_ACTIVITY_EVENT`, the same shape as a page chip
  telling the sheet to drop.
- **Quiz and flashcards render disabled rather than hidden.** They are Phase 3.
  The row of three is what tells a reader what this source could become, and a
  disabled control that says why beats one that silently does nothing.
- Two lines of copy in the history row are mine and flagged in the file:
  "Being written now" and "Did not finish". The frame only draws the finished
  case, and a row that cannot say what state it is in is the silence this
  project keeps removing.
- Not built from these frames, none of it history: the panel's minimise
  control (no frame for the collapsed state), **Share** (share sheets wait),
  the main pane's **+ New source** button, and the quiz and flashcard views
  themselves.

### Deleting a source (28 Sep 2026)

Piece four of Phase 4, from "Confirm — delete a source" (5636:7376). The only
destructive thing in the product.

- **The confirm's list is composed, not quoted.** The frame writes the sentence
  out in full — "The quiz, the flashcards and the summary made from this file
  are deleted with it" — which is true of a source with all three and untrue of
  every source in the database today, because quiz and flashcards are Phase 3.
  Naming activities that were never made is the same class of false claim as
  telling a reader page 15 was empty, and a destructive confirm is the worst
  place to keep one. It is also the wrong way round practically: **a confirm
  that always says the same three things stops being read, and one that varies
  gets read. The specificity is the mechanism, not decoration.**

  The sentence shape is the frame's and only the list moves —
  `lib/source-delete.ts`, with tests. "The flashcards … are deleted" stays
  plural even alone: one activity, plural name.

- **When nothing has been made, both sentences change**, to "Nothing has been
  made from this file yet. It cannot be recovered afterwards." Two sentences
  opening with "Nothing" read badly, and "It" then points at the file, which is
  the only thing at stake in that case.

- **A transcript is not an activity.** `activities.kind` allows only summary,
  quiz and flashcards; `transcripts` is keyed to the source. So reading
  `activities` alone would have deleted a recording's transcript **without ever
  naming it** — the same untrue copy, by omission. The Library query carries a
  presence check (`transcripts(source_id)`, one embedded resource, no extra
  round trip) and `deletableKinds` takes it as an argument. Nothing writes
  transcripts yet, so this is latent; it is closed now because the day
  transcription ships is the day it would have started silently under-reporting
  what a delete destroys.

  **The Library row and the confirm share `deletableKinds`** so the two cannot
  disagree about what exists. A row with no Transcript chip beside a confirm
  promising to delete the transcript is two screens disagreeing about the
  reader's own data.

- **The row goes first, then the storage object**, and that order is a choice
  weighed by what the reader sees when half of it fails. Row gone and storage
  failing leaves an invisible orphan: a little storage, nobody notices, a sweep
  collects it. Storage gone and the row failing leaves a source still in the
  Library that opens to nothing — visible, and it reads as data loss even
  though deleting is what they asked for. A failed object delete is logged and
  moved past; reporting a delete that did happen as one that did not is worse.

- **`generation_runs` is the deliberate exception** to "deleting a source
  deletes everything made from it". Both its foreign keys are
  `on delete set null`, so the row survives the cascade. It holds counts,
  durations and error codes about *our* process, not the reader's work.

- **A delete that RLS refuses succeeds with zero rows.** `deleteSource` counts
  affected rows rather than trusting the absence of an error — returning ok on
  a delete that did not happen is the one outcome worse than failing.

- **The confirm is a native `<dialog>` opened with `showModal()`.** The focus
  trap, Escape, the inert background and the top layer come from the platform,
  which is what a hand-rolled modal gets subtly wrong — and this is the screen
  where subtly wrong means someone loses a document. **Focus opens on "Keep
  it"**: the key already under a reader's finger must land on the safe half.

- **The alert badge's disc is rebuilt from tokens.** Figma draws it on
  `state/error/lighter`, which inverts to full strength in dark and puts the
  `state/error/base` mark at **1.14:1 against its own background**. Trap three,
  exactly. It is `bg/weak-50` under the same mark — 3.35:1 light, 4.58:1 dark —
  which is the rule Notice and the Input error state already follow. The
  exported `alert-01.svg` keeps the two glyph shapes at their exact
  coordinates; only the viewBox is tightened.

- **What was proved, and what was not.** `supabase/diagnostics/prove-delete-cascade.sql`
  makes a test source with one of every child, deletes it, counts what
  survived, and rolls back. It was run against the ten migration files on a
  real Postgres and both halves pass — nine foreign keys with the right rules,
  and every child gone. **That proves the migrations, not the live database.**
  Run the file in the SQL Editor to prove the live one; there is no
  service-role key on the dev machine and the Postgres port is blocked on this
  network, so it could not be run from here.

  The script proves nothing about Storage, which no foreign key reaches, or
  about RLS, which the SQL Editor's role is not subject to.

### The primary action is orange/500 with dark ink (6 Oct 2026, REVERSES 5 Oct)

**Reversal, not drift.** Sam's brand orange wins over yesterday's orange/600. Everything
in the 5 Oct section below that says `fill/primary` is `#c83f04` in light, that its
label is `text/white-0`, or that the hover darkens, is superseded. The reasoning about
contrast stands; only the way it is met has changed.

- **`fill/primary` is `orange/500` (`#fa5d19`) in both themes**, and **the label and
  icon on it are the new `text/on-primary`, `#0e121b` in both themes** (declared once,
  not overridden in `.dark`; in dark it is the same ink `text/white-0` already was).
  Figma has both tokens (re-pulled on `380:17637` and `5590:13604`).
- **Measured, with the formula in the script that checked it:** `#0e121b` on `#fa5d19`
  is **5.93:1**; white on it was **3.16:1**. Dark rest `#ff8447` with the ink is
  **7.71:1**, unchanged.
- **NOTHING WHITE SITS ON ORANGE/500 AT BODY SIZE.** White on it is 3.16:1: that fails
  AA for normal text (4.5:1) and passes it for large text (3:1: at least 24px regular, or
  18.66px bold). Dark ink, or a different ground, for anything smaller. Any new surface
  on `fill/primary` or `orange/500` that carries body-size text or an icon takes
  `text/on-primary`. The call sites moved: `Button` primary, `AuthSubmit`, the Library
  CTA, the source page FAB and "New source", the quiz streak badge and answered circles,
  the selection menu's lead item, the landing CTA, the find-current highlight, and the
  auth panel's body copy. The selection menu's other items keep `text/white-0` because
  their ground is `bg/strong-950`, not orange; **the ink is now per item, not in the
  shared class** (two text utilities on one element resolve by stylesheet order). The
  mobile page chip's selected state (orange/500 with white text) is not built; when it is,
  its text is `text/on-primary`.
  **The auth panel was measured, not assumed (computed styles at 1024): the three
  headlines are 24px / weight 600, which is large text and compliant at 3.16:1, so they
  stay white and are not an exception; the three body paragraphs are 16px / 400, which
  is not, so they moved to `text/on-primary`.** This retires the 28 Sep "recorded
  exception" below for the body copy: "nothing is lost by not reading it" was a weak
  defence for the copy that explains what the product is, on the first screen anyone
  sees. The carousel's dots are a 3:1 UI component and unchanged.
- **Hover lightens, not darkens**, because the label is dark ink and a darker fill costs
  it contrast. Light hover is `orange/400` (`#fb7237`, from Figma) — **6.75:1** with the
  ink, where the old 12%-darker hover would have been **4.69:1**. **Dark hover is
  `color-mix`, kept by ruling, not ratified as a hex**: `color-mix(fill 85%, white)` = `#ff9663`, **8.74:1**, derived off the fill
  because dark has no orange/400 in the file. **`#e97135` (6.14:1), ratified earlier, is
  replaced, and Sam confirmed the derived value (6 Oct): it was ratified when the label
  was white and hover went downward; a value ratified under different assumptions is not
  binding, and with a dark label lightening is the consistent direction.** Rest-to-hover is 1.14:1 in light and 1.13:1 in dark: a small,
  deliberate step, visible as a change and not as a different colour.
  Error hover is unchanged and still darkens, because its label is white.

### Panel, tool screens and icons: rulings, not yet built (6 Oct 2026)

From `5590:13604` ("Document upload — file", the pre-source panel and the three-tab
source page), `380:13604` and `380:14966` (the Quiz start screen, with and without the
history card), `380:17895` (Flashcards start with the card) and the card itself,
`417:10104` (302 × 46).

- **REVERSAL: the activity pill now goes to the tool's own start screen** ("Generate
  Quiz AI" with Get Started), for Quiz and Flashcards, and no longer opens the setup form
  directly when nothing exists. This reverses two earlier rulings: the Quiz pill opening
  the form, and skipping the Flashcards "Get Started" step. Sam's design has the step.
  The empty-History frames (`5644:7297`, `5644:7583`) stay unbuilt: the card only appears
  when a previous set exists.
- **A per-tool history card, pinned to the bottom of the start screen:** the tool's icon
  in a rounded tile, "Quiz History" / "View your previously generated quizzes" (and the
  Flashcards and Summary equivalents), a chevron (arrow-left rotated, never hand-drawn).
  Only when a previous one exists. It opens the last one: its results if taken, the quiz
  if not (the History row's path).
- **Two doors, no third:** the History row (the panel's default view) and this card.
  Mobile has no History list, so there the card is the only way in.
- **Get Started and Generate are primary** (orange/500, dark ink), not the frames' dark
  fill. Get Started while an attempt is open shows the existing "You have a quiz in
  progress" screen.
- **The chip row is three chips: Quiz, Flashcards, Summary.** Search and Videos are
  removed, not disabled: they are not features. The chips are disabled
  until a source exists; after an upload they are live and the panel stays put until a
  tool is pressed.
- **SUPERSEDED 19 Nov 2026: there is no ask input at all** (see "The ask box is removed"). It was ruled here to have only a send
  button, disabled until a source existed; the box itself is now not planned.
- **"New source" always opens the three-tab page** (Document / Audio & video / Record),
  from wherever it is pressed. The two unbuilt tabs render **disabled with "Not available
  yet"**, as the home tiles do: hiding them hides the shape of the product, and showing
  them live would lie.
- **One icon per feature, used everywhere that feature is named.** Quiz, Flashcards and
  Summary icons are exported from `5590:13604` as `quiz`, `flashcards` and `summary`.
  Today `file-02` means Quiz, the document toggle, the empty state and source files, and
  `copy-link` means Flashcards and the page chip: an icon meaning two things is how a
  reader learns the wrong thing. What changes will be reported once they are in.

### The primary action is orange, by Sam's ruling (5 Oct 2026)

**New source, Generate Quiz and Next Question are all the primary button**: `bg-fill-primary`
with `text-white-0`, hover `hover-primary`. Not black. `bg/strong-950` / `bg/surface-800`
(the `surface` variant) stays the **strong secondary**; `orange/500` keeps its place for
non-text uses (chips, bars, icons, dots, the rail's circles, the tile). **The measured
reason:** `orange/500` `#fa5d19` under white text is **3.16:1**, which fails AA for normal
text; `orange/600` `#c83f04` — what `fill/primary` is in light — is **5.04:1**, which passes.

- **Until 5 Oct 2026 only New source was primary.** Generate Quiz and Next Question were the
  `surface` variant because the frames draw them near-black; both are `primary` now (one
  line in `QuizSetup` and one in `QuizTaking`, no new token).
- **The token already existed and the design file was stale — the reverse of the usual
  direction.** `--fill-primary` has been in the code since 28 Sep (see below); **Figma had no
  `fill/primary` at all, only `hover/primary`.** Sam created it on 5 Oct with the code's exact
  values (`#c83f04` light, `#ff8447` dark) and rebound 112 white-label surfaces across the
  Light Theme. So a screen drawn in Figma before then bound `orange/500` under white text and
  the code, correctly, did not follow it.
- **Dark hover was checked, because passing at rest and failing on hover is the thing nobody
  tests.** Figma's `hover/primary` resolves to `#e97135` in dark, which is 3.05:1 against
  WHITE — but the label on a primary button is `text/white-0`, which is `#0e121b` (dark ink)
  in dark, not white. Measured: dark rest `#ff8447` + ink **7.71:1**, dark hover `#e97135` +
  ink **6.14:1**; light rest `#c83f04` + white **5.04:1**, light hover (`fill/primary` darkened
  12%, `#b03704`) + white **6.19:1**. Nothing fails at rest or on hover in either theme. The
  3.05 figure would be true only for a white label in dark, which the design never uses.

### Filled controls carry their own contrast (28 Sep 2026)

`orange/500` and `state/error/base` cannot hold 14px `text/white-0` in light —
**3.16:1 and 3.66:1**, both under AA's 4.5. Dark was never the problem:
`text/white-0` inverts to `#0e121b` there, so the same fills measure 7.71:1 and
4.51:1.

- **`fill/primary` and `fill/error` are semantic, not ramp steps**, and that is
  the argument for the naming. The value has to differ by theme according to
  the *job*: darker in light, and back to the ramp in dark, where darkening
  would break what it fixed. A token called `orange/600` that equalled
  `orange/500` in dark would be lying about the ramp. Same reasoning that
  earned `state/error/text` its own name.
- **Both light hovers moved too, and had to.** The obvious darker hexes were
  already in the file: `#c83f04` *is* `--hover-primary` and `#d02533` *is*
  `--state-error-text`. Using them as grounds would have made primary's hover
  invisible and error's hover lighter than its resting state — and light
  destructive hover was **4.15:1**, failing AA in its own right before any of
  this. The new light hovers are `color-mix` off the fill, which is the
  documented way to carry a value Sam has not ratified. 6.17:1 and 6.43:1.
- **Decorative orange is untouched.** Progress fills and the activity dot carry
  no text; the brand hue is the point there. Four call sites outside `Button`
  did carry 14px white and moved: `AuthSubmit`, the Library empty-state CTA,
  the landing CTA, and the source page's `+` FAB.
- **SUPERSEDED 6 Oct 2026: the body copy below is no longer an exception; it is
  `text/on-primary`. The headline stays white (24px, large text). See "The primary
  action is orange/500".** **The auth panel's copy is 16px at full opacity, and its
  contrast was a recorded exception** (28 Sep 2026). White on `orange/500` is **3.16:1**,
  under AA's 4.5 — accepted deliberately on marketing copy, which is the one
  place in the product where nothing is lost by not reading it. It was
  white at 90%, which composited to **2.82:1** and was needlessly softer than
  the exception requires. The 24px headline clears AA Large at 3:1 on its own.

  It went to 24px for a day to pass AA Large. Sam preferred the original size,
  so the size reverted and the exception was written down instead. **The layout
  change from that day stays**, because it fixed a real bug: the artwork and the
  copy were both absolutely positioned, and since the artwork is `absolute` it
  painted *over* the static copy — at a larger size the text did not look
  wrong, it disappeared entirely. The panel is a flex column now and cannot
  collide at any copy length.

### The auth panel is a carousel (28 Sep 2026)

Three slides on a six-second cross-fade, illustration static above them.

- **Auto-advancing content is a WCAG 2.2.2 obligation, not polish.** Anything
  moving for more than five seconds must be pausable. It stops on hover, stops
  on keyboard focus, and under `prefers-reduced-motion` **never starts** — the
  dots still work there, so the content is all still reachable.
- **The dots are the keyboard's pause mechanism**, which is why they are real
  buttons with the slide's headline as their accessible name.
- **`aria-hidden` came off the aside, and had to.** It was right while this was
  a picture with a caption; a focusable button inside an `aria-hidden` subtree
  is a trap.

  **The cost is three tab stops of marketing *after* the form, not before it**
  — the `<aside>` already follows the form column in the DOM, and the panel is
  on the right. An earlier note here said "two tab stops before the form" and
  was wrong on both counts; driven with real Tab presses the order is email,
  password, show-password, Sign Up, then the three dots. Nothing needs
  reordering, and no `order-*` utility is wanted: the DOM order and the visual
  order already agree.
- **The slides share one grid cell** (`col-start-1 row-start-1`), so the cell
  takes the tallest and the panel cannot jump mid-cycle. Proved by making one
  slide taller at runtime and cycling: the cell tracked the tallest and stayed
  constant. Cross-fade by opacity, never a transform — sliding is motion nobody
  asked for and would cost the grid that does the reserving.
- **Nothing moves focus or the page on a slide change.** No `focus()`, no
  `scrollIntoView`, no layout change. A carousel that steals the caret out of a
  password field is worse than no carousel.
- **The artwork is anchored to the bottom of its box.** The column reserves
  room for the copy, so the illustration gets less height than the panel and
  122px has to fall outside it. Anchored top that was the Quiz card; anchored
  bottom it is the empty patterned sky above the artwork.
- **Three dots, not the frame's four.** There are three slides; a fourth dot
  would point at one that does not exist.
- **There is no carousel below `lg`.** Auth drops the orange panel entirely on
  mobile — a locked decision — so the panel, the slides and the dots are all
  absent at 390. Nothing to pause, nothing to reach.

### The Library row's ground, and the border that was not there (28 Sep 2026)

The corrected frame gives the row `bg/soft-200` and a `stroke/soft-200` border
at radius 10. The ground is built; **the border is not**.

It measures **1.04:1 against that ground in light and 1.18:1 in dark**, against
3:1 for a visible edge. That is not a subtle border, it is no border, rendered —
dead weight and one more thing to keep in step. The ground alone separates the
row from the page. The frame being wrong is not a reason to ship it.

### The reader spine (28 Sep 2026)

Piece one of the reader: which page is being read, and how to ask for another.
`scrollToSourcePage` was already the shared "go to page N" — chips use it, and
search and the index will. What was missing was the other direction.

- **The current page is the last one whose top has crossed the reading line**,
  not "whatever is visible". The line is where a page lands when something
  scrolls to it: the bottom of the sticky chrome plus the same 16px of air the
  pages use as `scroll-margin-top`. **One value, `readingTop`, feeds both** —
  they were 16px apart for one commit, which was enough to make a jump to page
  3 report page 2, because the previous page still had 16px inside the band.
- **It was an IntersectionObserver band first, and the band was the wrong
  shape.** A band from the chrome's bottom down a fixed percentage of the pane
  inverts to a negative height whenever the chrome is taller than that
  percentage — and then nothing intersects it, ever. The readout stayed blank
  until a scroll dragged a page through. Geometry with a silent failure mode,
  where a comparison would do.
- **Two ends the line alone gets wrong**, both now tested: at the very top
  nothing has crossed, and the answer is page 1 rather than nothing; at the
  very bottom the last page's top can never reach the line, because there is no
  content below it left to scroll. **Without that second case the final page of
  every document is unreachable** — the readout reports the second-to-last and
  stays there.
- **The readout is an input, not a label with a popover behind it.** The
  readout has to exist anyway, and a number you can type over is the whole
  control with no second surface to place and dismiss. It follows the scroll
  **only while it is not focused** — syncing a field someone is typing in is
  how a jump box eats the number being entered. The value is *derived*, not
  mirrored into state by an effect, so a chip or a search hit moving the reader
  shows up for free.
- **A typo is refused, an overshoot is clamped.** "12abc" is not page 12 and
  guessing would send someone where they did not ask; "99" in a 40-page
  document is a reader overshooting, and the last page is what they meant.
- **`useId`, because the style guide renders this twice.** A fixed id would be
  a duplicate, which silently breaks the label association.
- The gallery's source fixture claims three pages and renders three. It claimed
  18 and rendered one, which cannot demonstrate a page readout tracking a
  scroll — **a fixture that lies about its own data hides the bug it exists to
  catch.**

### Reader piece two: find in source (28 Sep 2026)

Client-side, over the text the server already ships — the same reasoning as
Library's search. A round trip per keystroke would buy nothing on mobile data.

- **Matching is whitespace-insensitive, and that is the whole difficulty.** A
  PDF text layer breaks lines where the page broke them, so "impact
  measurement" is stored as "impact\nmeasurement" about as often as not. A
  plain `indexOf` misses every phrase that straddles a line, and misses it
  **silently** — a search that quietly finds nothing looks exactly like a
  document that does not contain the phrase. `lib/search.ts` normalises before
  searching and maps the offsets back, so a match can be found *and* located.
- **Hyphenation is deliberately not joined.** PDFs break words as
  "measure-\nment", and joining would let "measurement" match — and would also
  turn "well-\nknown" into "wellknown" so "well-known" stopped matching.
  Guessing which hyphens are real is the same invention as guessing at
  headings. Asserted in a test so it cannot change by accident.
- **The highlight is a primitive, built for read-aloud as much as for search.**
  `lib/highlight.ts` handles a range split across elements from the start,
  because both need it: pdf.js puts each text item in its own span and is happy
  to split a single word across two.
- **Nothing mutates the DOM.** The CSS Custom Highlight API paints a `Range`
  without touching the tree. Wrapping matches in `<mark>` would fight pdf.js,
  which owns and rebuilds the text layer, and would be far too slow for
  read-aloud to move a highlight word by word. `paint()` returns false where
  the API is missing, so a caller can still scroll and say so.
- **Text nodes are concatenated with no separator, and the needle's spaces
  match zero or more whitespace.** A phrase split across two spans arrives as
  one word; a word pdf.js split mid-way arrives whole. Inserting a separator
  between nodes instead would fix the first and break the second.
- **A match is re-found on screen by its string, never by its offset.** Search
  matches against `source_pages.text`; what is rendered went through
  `parsePageText` in the Text view and pdf.js's own extraction in the Document
  view. Offsets from one are meaningless in the other.
- **Which occurrence on the page matters.** Painting `ranges[0]` as current
  marked the first hit on a page however many times Next was pressed — the
  count went up and the highlight never moved.
- **A hit on an unrendered page cannot be painted yet.** The PDF virtualises,
  so painting retries for a few frames while the page mounts and its text layer
  arrives, then gives up quietly.
- **Searching is a mode: the toolbar yields to it.** A field competing with the
  title, the page jump and the view toggle either overflowed the pane or
  collapsed to 11px — something you cannot type in. Opening search hides the
  rest; closing brings it back.
- **`arrow-down-double` is symmetrical** — a chevron up above a chevron down —
  so rotating it 180° produces an identical image and Previous and Next were
  indistinguishable. They use `arrow-left` turned 90°.
- **`SourceBody` takes `pages`, not rendered markup.** Search needs the raw
  text; passing a ReactNode *and* the strings would put every page across the
  slow link twice. Rendering costs one `parsePageText` per page on the client,
  which is nothing against 32.7KB of duplicate payload.

**Known, and a gallery artifact rather than a product one:** at 1280 the style
guide renders the source block in two columns *and* shows the `xl` summary
panel, leaving a 126px pane — narrower than the view toggle alone. The open
search field clips there. Every other width is clean, and the real source page
is not two columns.

### Three read-aloud bugs Sam found with real audio (29 Sep 2026)

Headless Chrome has `speechSynthesis` and no voices, so nothing is spoken and
neither `onend` nor `onboundary` ever fires. Every one of these lived in the
part that only exists once a voice does. **`lib/speech-web.test.mjs` is the
answer**: a stub engine, where chunks advance when told to and boundaries fire
where told. All three bugs were reproduced by reverting the fix and watching
the test go red.

- **Speed would not come back down, and the cause was the hit target.** They
  were real `<button>`s — the logic was a one-line `setRate` — but with
  `padding: 0` the hit box was the glyph. `1x` measured **13x20**, the smallest
  target on the screen; `1.5x` was 25 wide, nearly double. That is the whole
  asymmetry: going up was easy, coming down was not. All three together came to
  1060px², less than two icon buttons, and a click 4px left of `1x` hit the
  group `<div>` and did nothing. Now 32x24 minimum, 2520px², and the group is
  no longer pinned to the frame's 101px — **the pill is 449 wide**, up from
  423. (Drawn at 446 since the frame was corrected on 3 Oct 2026; see "Two
  frame corrections" below.)
- **The scrubber's seek worked; its progress lied.** `seek` re-chunked the
  document *from the seek point*, so the array was rebuilt and progress was
  measured against the remainder: seeking to the middle reported 0% and the
  thumb snapped back. **The half that would have gone unnoticed** is that every
  later position was wrong too — chunk 5 of the rebuilt array reported 25% when
  it was really 63% through. The document is chunked once now and a position is
  an index into it.
- **Mute applied one chunk late, which is broken.** `speakFrom` read
  `state.volume` when building the *next* utterance, so up to two seconds of
  audio ignored it. Web Speech fixes volume per utterance, so immediate means
  cancel and re-speak: `onboundary` records where the voice actually is and the
  restart resumes from that word. **`onboundary` is not universal** — Firefox
  has historically not fired it for every voice — so it falls back to the chunk
  start, repeating up to a sentence. Repeating a sentence beats a mute that
  does nothing.

**A token invalidates in-flight utterances.** `cancel()` fires `onend`, and
`onend` chains the next chunk, so anything that cancels in order to restart had
the dying utterance queue a chunk of its own *alongside* the intended one —
two voices. Worth recording how it was nearly missed: **the first test asserted
the reported chunk index, and stayed green**, because `start()` emits the right
index immediately afterwards and papers over it. The observable fault is the
extra handoff to the engine, and that is what the test asserts now.

**Rate still waits for the next chunk**, deliberately, until Sam has tried the
fixed targets. `restartHere` is there if that trade is ever worth revisiting.

### Read aloud, piece 4a (29 Sep 2026)

Whole-document speech with the control bar, from
"document - Read aloud & voice Volume" (`409:5567` / `5600:38696`). No
highlighting — that is 4b, and it reuses `rangesFor`.

- **Web Speech, behind a narrow interface.** `speak(text, from) / pause /
  resume / cancel / setRate / setVolume / seek`. Free, no key, no server. A
  cloud voice replaces `lib/speech-web.ts` and nothing above it changes, which
  is why the bar, the toolbar button and later the highlighter all talk to the
  interface and never to `speechSynthesis`.
- **The text is chunked at ~200 characters** because some engines silently
  truncate a long utterance. That is a workaround for an engine limit, not a
  reading decision, so the cuts are chosen to be inaudible: a sentence end
  where one is in range, a word boundary otherwise, **never inside a word**. A
  word longer than the limit goes out intact rather than becoming two
  non-words.
- **Chunks carry offsets, not just text.** 4a does not need them; 4b does, and
  deriving them later would mean chunking twice and trusting two passes to
  agree. A test asserts `text.slice(start, end) === chunk.text`, and another
  asserts every written word is a spoken word.
- **One chunk at a time, chained on `onend`.** `speechSynthesis` will queue,
  but pause and resume across a queue differ per engine, and a queue gives no
  reliable "which chunk are we on" — which is exactly what the scrubber shows
  and what 4b will highlight.
- **Four engine hazards, all handled and commented** in `lib/speech-web.ts`:
  Chrome stops after ~15s of continuous speech (a pause/resume ping resets it,
  guarded so it cannot resume a reader who paused); `cancel()` then `speak()`
  drops the utterance (two frames between); `getVoices()` is async; iOS needs a
  user gesture, which the button is.
- **`setRate` takes effect on the next chunk**, because an utterance's rate is
  fixed once speaking. At ~200 characters that is a second or two, and
  repeating a sentence to save it is the worse trade. **The active state moves
  on click regardless** — a button that looks dead for a second reads as
  broken.
- **Progress is chunk position over total**, not elapsed time, which no engine
  reports usefully, and not characters, which would make a line of dialogue
  look as long as a dense paragraph. Seeking snaps to a chunk start, asserted
  in a test: a seek landing mid-chunk restarts a sentence halfway through a
  word.
- **The bar replaces the left pill.** Reading is a mode. Index, zoom, Read
  Aloud and search all go; the right pill is untouched.

**Two frame corrections, both measured rather than assumed:**

- **The bar is 446 drawn and 449 built.** The frame drew 385 with `cancel-01`
  at x=380 inside a 369-wide row, so it overflowed its own container by 27px —
  a drawing slip, found by measurement. **Sam corrected it on 3 Oct 2026**:
  `409:5567` / `5600:38696` now draw the pill at 446 with the cancel inside it.
  Built is 449, 3px wider, and that gap is not chased — the speed targets'
  32x24 minimum hit boxes (see the three read-aloud bugs above) are the likely
  cause and the frame draws text-width labels. (The first build hugged the
  contents at 420, then 423 with the divider and border, then 449 once the
  speed targets grew.) **`5635:7234` / `5644:16479` still draw the old 385 bar
  and are stale; Sam is fixing them. Follow `409:5567` for the bar.**
- **Inactive speed labels are `text/sub-600`, not the drawn `text/soft-400`.**
  Soft-400 at 14px measures **2.63:1** on the bar's ground in light and
  **3.94:1** in dark, both under AA. Sub-600 is 7.13:1 and 6.74:1. The `|`
  separators stay soft-400 and are `aria-hidden`: they are decoration, and a
  screen reader announcing "vertical line" twice helps nobody.

**The mobile button stops what it starts.** The bar is desktop chrome — it
takes the left pill's place and the mobile bar has no pill to give — and
`5727:3891` draws no reading state at all. Rather than invent one, the button
that started the audio becomes Stop. **Starting audio with no way to stop it is
a trap, not a missing feature.**

**Verified with real audio** (29 Sep 2026, Sam's Mac): it speaks, pause and
resume work, stop works, the scrubber seeks and reports honestly, mute is
immediate, and a minute-long read confirmed **the Chrome ~15s keep-alive
holds** — the thing that was recorded here as untestable. Rate's next-chunk
delay was heard and accepted; it stays.

Headless Chrome still has `speechSynthesis` and zero voices, so CI exercises
the state machine through the stub engine in `lib/speech-web.test.mjs` rather
than through audio. That remains the only way this is covered automatically.

### Read aloud, piece 4b — highlighting as it speaks (30 Sep 2026)

From "Read aloud — reading, highlighted" (`5635:7543` / `5644:16744`) and
"Read aloud — select a passage" (`5635:7234` / `5644:16479`). The selection
menu in the second frame is 4c and is not built.

**The unit is the sentence, not the chunk.** A chunk is a workaround for an
engine that truncates a long utterance — 200 characters, cut wherever that
lands — and "chunk 7 of 46" is an engineering artifact leaking onto the
screen. The frame draws a band wider than a word and its status pill counts
"sentence 2 of 46". `lib/reading.ts` holds the sentence units; chunks stay
exactly as they were, for the engine.

- **A blank line ends a sentence even with no full stop before it.** Headings
  are rarely punctuated, so on terminators alone the first unit of a page is
  "Introduction" welded to the whole paragraph under it — a band over six
  lines where the frame draws one. It broke the word mark too: rendered text
  has no separator between two elements, so "Introduction" and "Impact" arrive
  as one word and the word counts stop agreeing. **Both were measured in a
  browser, not predicted.** A blank line is structure the extraction genuinely
  recovers — the same signal `parsePageText` splits paragraphs on. A single
  newline is deliberately *not* a break: telling a heading from a wrapped line
  needs the heading rule in `lib/document-text.ts`, and a second copy of it
  here is a second thing to disagree with.
- **Sentences are computed per page**, so one can never span two page
  elements that may not both be rendered.
- **The word is arithmetic inside the sentence, not a second search.**
  Locating a sentence means walking a page's text nodes, far too much to do
  per word. The sentence's rendered window is cached and each word is found
  inside it by aligning the two word lists. **If the word counts disagree the
  word mark is dropped and the band stands alone** — that is pdf.js having
  welded two words together, and from there every index would be off by one.
  Coarse and right beats precise and drifting.
- **Nothing interpolates from the rate.** Where `onboundary` never fires,
  `speakFrom` still sets the offset to the chunk's own start, so the band
  advances chunk by chunk and no word is marked at all.

**The position does not go in `SpeechState`.** It moves about three times a
second, and everything reading the state through `useSyncExternalStore` — the
control bar, the toolbar button — would re-render at that rate for a number it
does not use. `onboundary` notifies subscribers **without replacing the state
object**, so `Object.is` bails those components out, and `ReadingHighlight`
reads `getOffset()` imperatively and renders nothing at all. A test asserts
the state object is unchanged across a boundary; reverting it to `emit({})`
turns that test red.

`charLength` is deliberately unread: engines disagree about it and Safari
returns 0. The word's extent comes from the text we already have.

**Four registries, two owners, explicit priorities.** `grasp-find-current` (3)
> `grasp-read-word` (2) > `grasp-read` (1) > `grasp-find` (0), set through
`Highlight.priority`. The registry is a map and `set` moves a name to the end
of it, so a mark repainted every word would climb above everything else within
a second. `clearFind()` and `clearReading()` replaced `clearHighlights()` so
neither owner can take the other's marks off the page.

**Search moved off orange; reading keeps it.** They were the same colour —
1.07:1 apart in light — and on a phone both can be on the page at once,
because the search field stays in the toolbar while the reading runs. Search
now takes the neutral tint the selection frames draw (`text/soft-400` at 22%
light / 26% dark) and the orange belongs to the treatment with a frame.
Honest caveat: grey and orange tints sit at nearly the same lightness, so they
separate by hue rather than value; what separates reliably is the strong marks
— solid `fill/primary` for the search hit you are on, 55% orange for the word
being spoken.

- **`mix-blend-multiply` is not reproduced and does not need to be.**
  `::highlight()` takes colour and background only. Measured in Chrome: orange
  at 22% multiplied over white and orange at 22% composited normally render
  the same pixel, both `#fedbcc`. The dark frames use plain alpha already.
- **The alpha is a custom property, not a second rule.** `color-mix` resolves
  `var(--read-band-alpha)` against whichever theme the highlighted text is
  actually in — proved in Chrome before it was relied on, since a highlight
  pseudo-element inheriting custom properties is not something to assume.
- **The word mark's 55% is pending**, derived with `color-mix` off
  `--orange-500` rather than a guessed hex. It steps clear of the band at
  1.49:1 light and 1.75:1 dark.
- **Ink is `text/strong-950` in both marks.** `text/sub-600` on the dark band
  measures 3.88:1 and fails AA.
- **`grasp-find-current` took `text/white-0` in place of a hardcoded
  `#ffffff`.** White on the dark fill measures **2.43:1** — a contrast bug
  shipped with piece two. The pair `fill/primary` + `text/white-0` is 5.04
  light and 7.71 dark, which is what that token was named for.

**The frame dims the unread document and the build does not.** It recedes
everything but the block being read to `text/soft-400`, which measures
**2.63:1 light and 3.94:1 dark** — the whole document under AA for as long as
read aloud is running, and read aloud's users are disproportionately people
who find reading hard. Sam ruled the recede at `text/sub-600` and is fixing
the frame. Body copy is already sub-600, so **nothing is dimmed**: the block
being read is promoted to `strong-950` and the relationship the frame draws
arrives from the other direction, with the recede measuring 7.13 and 6.74.
The rule is unlayered in `globals.css` because it has to beat the
`text-text-sub-600` utility, and it is Text view only — the Document view's
text layer is transparent glyphs over a canvas.

**Follow mode switches off on intent, not on scroll position.** Watching
scroll cannot tell our own smooth scroll from the reader's and would switch
itself off every sentence. A wheel, a touch drag, a paging key or a grab of
the scrollbar is unambiguous. It comes back only when the reader asks to be
taken somewhere — pressing Read Aloud, or dragging the scrubber — announced
through `READ_FOLLOW_EVENT`, the same shape as a page chip telling the sheet
to drop. Resuming from a pause does **not** re-enable it: they may have paused
in order to read ahead.

**A page with nothing to paint on clears rather than strands.** The PDF
virtualises, so the page being spoken may exist as an empty box; a mark left
on page 3 while page 14 is read is a lie about where the voice is. While
following, the page is scrolled into view — which mounts it — and the locate
is retried for a few frames while its text layer arrives. A `Highlight` over
detached nodes does not throw, checked in Chrome; it simply paints nothing.

**The reading status pill (3 Oct 2026)**, from `5636:7372` in the redrawn
frames (`5635:7543` / `5644:16744`): `bg/weak-50` ground, `text/strong-950` ink,
a 7px `orange/500` dot, padding 8/14/8/12, gap 8, full radius. The first draw
failed AA (`orange/50` ground, trap 1); the redraw is on tokens that invert
correctly — 19.03:1 ink on pill in dark, and the pill is 1.07:1 against the
card there, the same ground-on-ground step the frame draws.

- **Strings.** "Reading · sentence N of M" for the whole document;
  "Reading from your selection · sentence N of M" when the read was started
  from a place the reader chose. `statusLabel` in `lib/reading.ts`.
- **Type is `onest-medium-xs-1` (12/16).** The frame draws 12.5/17, which is not
  a ramp step; 12 is half a pixel away and 14/20 is a pixel and a half. No step
  was added. The pill measures 32 tall against the drawn 33.
- **"From a selection" is `SpeechState.fromSelection`**, set by whether `speak`
  was given a `from` at all — not by its value, so "Read from here" on the very
  first sentence still says it. A mute restart keeps it; a scrubber seek, a
  stop and a whole-document read clear it, because from there the read is no
  longer from the reader's selection. Five tests, each proved red.
- **N and M count sentences**, the same unit as the band (`readingUnits`), not
  chunks.
- **Pinned top-left of the reading pane, under the sticky chrome — Sam's
  ruling (3 Oct 2026).** It is status, not an annotation, and a pill that moves
  with the sentence or goes when the sentence scrolls away is not glanceable. So
  it is always visible while anything is read, in the same place, and does not
  know where the sentence is at all: it is told the position by the speaker
  alone (`unitAtOffset`), which means it cannot vanish for want of a sentence on
  screen. The PDF virtualises, so there often is not one.
- **`sticky` in the pane, not `fixed` over the page.** A zero-height sticky
  wrapper as the first thing after the header: it takes no room from the
  document, scrolls with the pane's own box, needs no measuring, and a
  transformed ancestor (the style guide's frames have one) cannot shift it. From
  `lg` it sits at `--source-header-h` (the chrome plus 16px); below `lg` the
  chrome is outside the pane, so it is 16px from the pane's top. Same pill on
  mobile. Measured: it stays at the same offset from the pane at the top, the
  middle and the bottom of the scroll, at desktop and at 390, with no page
  overflow (`check:overflow` clean).
- **It floats over text scrolling under it**, like the toolbar pills at the
  bottom of the pane do. What it never covers is the sentence being followed:
  follow mode keeps that `STATUS_PILL_ROOM` (44px) below the chrome — 16px of
  air, 32px of pill, 12px more. That clearance is a property of follow mode in
  its own right and stays whatever the pill does.
- **Seen in dark, not only computed.** The pill is `#101010` on a `#18181b`
  card, 1.07:1 ground on ground. Rendered, it reads as a darker capsule with its
  edge faint but perceptible; the ink (19.03:1) and the orange dot carry it, and
  nothing depends on telling the ground apart.
- **The first placement was wrong and was replaced.** It rode 12px above the
  sentence and followed it, hidden when there was no room, and it covered the
  line above whenever the paragraph spacing was under 44px — most of the time.
  That version also needed a position event from the highlighter and a
  measure-and-correct step for `position: fixed`; both are gone.
- **Not a live region.** A sentence boundary arrives every few seconds for as
  long as the reading runs, over a voice already reading the document.
- **Not drawn for mobile, built for it anyway** — it is anchored to the text, not
  to the bar, and a phone has the same reading state. Never opened on a handset.

**How it is verified.** `lib/reading.test.mjs` covers the pure half. The DOM
half is driven in a real browser against a stub `speechSynthesis` installed
before the bundle loads, so everything under test is the shipped code: the
band lands on the sentence, the word on the reported word, the block
promotion on the paragraph, following scrolls and then stops on a wheel,
search's marks survive reading's repaints, an emptied page clears rather than
strands, and stopping puts everything back. **That harness caught the heading
bug** — it is not a rubber stamp.

**One behaviour worth knowing: starting read aloud on desktop clears an active
search.** The bar replaces the left pill, which unmounts the search field,
whose effect clears find marks when it has no current match. That is right —
leaving hits marked with no way to step through or dismiss them would be
worse — but it means the two-registry coexistence only actually happens on
mobile, where the search field stays in the bar.

**Verified with real audio** (3 Oct 2026, Sam): the band follows the voice,
the word mark holds at 2x, and follow mode behaves. Until then 4b was driven
and measured against a stub engine and never heard.

### Read aloud, piece 4c — start from a selection (3 Oct 2026)

From "Read aloud — select a passage" (`5635:7234` / `5644:16479`) and the
"Selection menu" (`5636:7362` / `5644:16734`). Three items: **Read from here**,
**Read selection**, **Copy**.

Rulings, Sam's:

- **"Ask about this" is dropped from the menu**, not disabled, and (19 Nov 2026) it does not return with Phase 3: asking is
  not being built. `SelectionMenu` carries a test that it is absent.
- **The menu appears on any selection, whether or not a read is running.** The
  bar stays because reading has not stopped, and choosing either read item
  restarts from the new point. Both states are real, not a drawing shortcut.
- **"Read selection" stops at the end of the selection.** `Speaker.speak` now
  takes `(text, from, to)`. A seek by the scrubber clears the bound (the
  scrubber measures the whole document, and dragging it is asking to read on);
  a mute or any other restart keeps it.
- **Lead item is `fill/primary`**, not the frame's `orange/500` — 3.16:1 white
  on it in light, 5.04:1 on the token.
- **Type is `onest-medium-xs` (14/20)**, not the frame's 13/18, which is not a
  step in the ramp. Confirmed against `TYPE-RAMP.md` first. Items are 34 tall
  rather than the drawn 32 and the menu is wider; Sam accepted that.

**The menu inverts against the page, and that is intended.** Ground is
`bg/strong-950` with `text/white-0` ink: dark in light, **light in dark**.
Sam's ruling (3 Oct 2026) — keep the inversion; **it is not a bug to be fixed
later.** A contextual menu that inverts against the page matches the toast and
passes contrast in both themes. Measured in the browser: light is `#242424`
ground with white ink; dark is `rgb(249, 248, 246)` ground with `#0e121b` ink
at 18.7:1 and `fill/primary` as `#ff8447` carrying `#0e121b` at 7.71:1.

How it was got wrong first, because the mistake is worth keeping: the frames
grounded the menu on `text/strong-950` — **ink used as a surface**, which is
wrong whatever it resolves to — and the fix, `bg/strong-950`, was assumed to
give a dark menu in dark without anyone resolving its dark value. It resolves
to `#f9f8f6`. The token change stands; the assumption about what it produced
did not. If a dark menu in dark is ever wanted, it needs a token that does not
invert, not a hex.

**Placing a selection in the document is the whole difficulty**, and it follows
the one rule everything here follows: **never carry an offset across from the
rendered text; re-find by words.** `lib/selection.ts`:

- The speaker takes offsets into `spokenText(pages)`. A selection has nodes. The
  rendered text went through `parsePageText` (Text view) or pdf.js (Document
  view), so an offset into it means nothing in the stored text.
- **Only the two ends are looked for** — up to eight words at each, then four,
  then two. A long needle is the one most likely to hit a bullet or label that
  is on screen and not stored.
- **Never a lone word unless a lone word is all there is.** "the" is inside
  "other"; a one-word needle finds something wherever it is looked for, which is
  a wrong place reported as a right one. Proved by a test that goes red when the
  size-1 needle is restored.
- **Which copy of the words** is chosen by how many copies came before the
  selection on screen, applied to the raw text and clamped — the same count
  `locate` makes in `ReadingHighlight`.
- **Both ends snap outward to a word boundary**, so a selection that starts in
  "measurement" reads "measurement", and one that ends on "produce" reads the
  full stop attached to it. A voice that says "ment" is not reading the
  selection.
- **Up to three words may be dropped from the outer edge**, for a selection that
  begins on a glyph that is on screen and not stored.
- **A page's label is clamped out, not searched for.** "Page 3" is welded to the
  page's first word with no separator ("Page 3Outputs,"), so skipping words
  would have taken the heading's first word with it. The label carries
  `data-page-label` and the menu clamps a selection's ends out of it.
- **It returns null rather than guess**, and the menu then hides both read
  items and keeps Copy. A selection that is only a page label, or cannot be
  found, gets Copy alone. Starting to read from "somewhere near" is the same
  failure as a wrong page number.

**The speaker changes**, all with tests that go red when reverted
(`lib/speech-web.test.mjs`):

- **`speak(text, from)` starts exactly at `from`.** It used to start at the top
  of the 200-character chunk `from` falls in — up to a sentence early — because
  only a mute restart passed the exact offset. A read from a selection began
  before the selection.
- **The position is set the moment a read starts**, not two frames later when
  the first utterance is built. Anything watching the offset — the highlighter,
  following the reader — would otherwise spend those frames on wherever the
  voice used to be, and a read begun from a new selection would scroll back
  toward the old one before correcting.
- **An empty or backwards range is refused without interrupting a read already
  running.** The alternative was reading from `from` to the end of the document.
- **There is no stop check in `onend`.** One was written and removed: it was
  unreachable, because the clipped final chunk is followed by an empty one and
  `speakFrom` already ends on empty text. A guard that cannot be shown to
  matter is a place for the next bug.

**How the menu behaves** (`components/SelectionMenu.tsx`):

- **It is shown after the gesture, not during it** — `mouseup`, `touchend`, or a
  Shift+arrow / Ctrl+A keyup, a tick later, because a click inside a selection
  collapses it after the event. Only a *collapse* on `selectionchange` is acted
  on; a selection being dragged out would put a menu under the pointer before
  the reader had finished.
- **It sits above the first line of the selection, left-aligned with it, 8px
  clear**, and drops below when there is no room above. Measured in the browser
  at exactly 8px. It follows the selection on scroll and hides when the first
  line leaves the pane.
- **The selection is placed once per selection, not per scroll frame.** Scrolling
  only moves the menu; the text is searched at the gesture and again at the
  click, so the menu acts on what is selected *now*.
- **`mousedown` is prevented on the menu**, because a button takes focus on
  mousedown and focus leaving the document collapses the selection before the
  click lands.
- **Choosing a read item clears the selection and asks to be followed**
  (`READ_FOLLOW_EVENT`): the grey tint would compete with the band, and
  following may have been switched off by scrolling away.
- **Rendered inside the reading pane after the pages, not portalled.** Tab
  begins from the selection, and a menu at the end of `<body>` is a long way
  from there. Escape closes it.
- **Placement asks where the menu landed and corrects by the difference.**
  `position: fixed` is relative to the viewport only until an ancestor has a
  transform, filter or containment. The style guide's frames have one (an
  identity `transform`), which put the menu at the pane's corner plus the
  coordinates — found by measuring, not predicted. A future animation on the
  real page could do the same.
- **The selection takes the neutral tint**, not the browser's blue: `[data-reader]
  ::selection` is `text/soft-400` at `--find-tint-alpha`, which is what the
  frames draw. **Background only, never colour** — the PDF text layer's glyphs
  are transparent over a canvas, and an ink here would make them appear over
  the page image. A second selector, `[data-reader] .textLayer ::selection`,
  out-ranks pdf.js's own.
- **Copy says "Copied"** in the existing `Toast` (Sam's ruling: silence is
  wrong). Bottom-centre of the viewport, two seconds, in an always-present
  `role="status"` region so it is announced. **Where it sits and how long it
  stays are the build's choice, not drawn.** It is shown only when the copy
  actually happened — the clipboard write resolved, or `execCommand` returned
  true — because "Copied" over a failed copy is a claim about the reader's
  clipboard with nothing behind it. The toast outlives the menu, which closes
  on copy. In the style guide the frames' `transform` offsets it, as it does
  the menu; on the page it is at the viewport's bottom.
- **Read from here / Read selection are disabled with "This browser has no
  speech engine"** when there is none — the string Read Aloud already uses.

**What was proved, and what was not.** `lib/selection.test.mjs` (10 tests, each
way the rendered text disagrees with the stored text, six mutations proved red),
`lib/speech-web.test.mjs` (eight new, five mutations proved red) and
`components/SelectionMenu.test.mjs` (five, three mutations proved red) cover
the pure halves. The DOM half was driven in the style guide's source block, in
both themes, against a stub engine: Read from here begins exactly at the
selection; Read selection says exactly the selection and stops, and the band
and every highlight clear; both items restart a read already in progress; a
selection across two pages carries the right base and leaves the label out; a
label-only selection gets Copy alone; a selection in the sticky title gets no
menu; Escape closes it; Copy copies. **Not proved:**

- **Never heard.** It was driven against a stub engine. Whether "Read selection"
  *sounds* right where it stops, and whether a restart from a new selection
  feels instant, wants Sam's ears, as 4a and 4b had.
- **Never tried on a real source page.** Only the gallery's source block, which
  has no PDF and three short pages. The Document view's text layer — the
  `::selection` override, the label-less hosts — is untested against a real PDF.
- **Never tried on a handset.** `touchend` triggers it, but a phone's own
  selection handles and OS callout compete with a menu drawn here, and nothing
  in the mobile work has been opened on a device.

**Known and open:** selecting a phrase that repeats on a page is placed by
counting copies, and a count that disagrees between the rendered and stored
text lands on the neighbouring copy — clamped, never off the page. Status pill
still held: its string is "Reading from your selection" and Sam has a redrawn
pill coming.

### The PDF text layer was the wrong size (3 Oct 2026)

Sam: in Document view the selection read the right text and looked wrong — it
stopped inside "signup", covered one run of a line and not its neighbour, and
the patches varied in height and width. Diagnosed before it was fixed, and the
diagnosis was not the first three guesses.

**The cause: `--total-scale-factor` was never defined.** pdf.js sizes every text
span as `calc(var(--text-scale-factor) * var(--font-height))`, and
`--text-scale-factor` is built from `--total-scale-factor`. The viewer defines
that on `.pdfViewer .page`; `scripts/extract-pdf-text-layer-css.mjs` copies only
`.textLayer` and `.textLayerImages`, so the definition stayed behind, and
`PdfPageView` never set it. Undefined, the whole `font-size` declaration is
invalid at computed-value time and every span falls back to the inherited body
size — **16px** — whatever the font. Each box is then the wrong size by a
different ratio. Measured on a generated PDF and on a Chrome-printed one with
embedded fonts:

- At scale 1.07 the 24pt heading box was 175px wide against 279px of ink, and a
  body line 583px against 428 — running to the page edge.
- At 1.5x zoom body-text boxes covered 81% of their text, the heading 44%.
- **Zoom did not scale the boxes at all**: identical widths at 1x and 2x while
  the glyphs doubled, so errors flipped from too wide to too narrow.
- Defining one variable brought every box to within 0–3px of the ink at 1x and
  within 5px at 2x.

**What it was not, each ruled out by measurement:**

- **Our `::selection` tint.** pdf.js's default blue draws the same wrong boxes.
- **Zoom.** It is the symptom changing, not a cause (see above).
- **`scaleX`.** The theory was that the browser paints selection on the span's
  untransformed box. Forcing `--scale-x: 0.7` on a span left its layout width at
  541px and its rendered width at 379px, and the highlight painted at 379.
  Chrome paints selection in the transformed space. The real `scaleX` values on
  a Chrome-printed PDF are 1.00–1.08.
- **The Custom Highlight API as a fix.** A painter that made native selection
  transparent and drew the ranges through `CSS.highlights` was built as a
  throwaway and drew the *same* wrong boxes. It was killed by building it. Double-click,
  Shift+arrow and a two-page selection all worked with it, so those would have
  been preservable — it simply did not fix anything.

**The fix** is `lib/pdf-text-layer.ts`: `setTextLayerScale` sets
`--total-scale-factor` to `viewport.scale` plus `--scale-round-x/y` at 1px, called
in `PdfPageView` before the text is laid out. The extraction script carries a
note that the extracted rules depend on variables they do not define, and what to
check after a pdfjs upgrade. `lib/pdf-text-layer.test.mjs` reads `PdfDocument`
and fails if the call goes missing or moves after the layout — the failure was
silent and nothing errored.

**What was also wrong, measured not inferred.** Search hits and the reading band
paint on the same span boxes, so in Document view they were wrong too. Measured
with a canvas-ink ground truth (word boxes from the bitmap, counts checked
against the text layer's own strings), band and search against the true word
edges:

| | 100% before | 200% before | 100% after | 200% after |
|---|---|---|---|---|
| reading band, right edge | −25, −27, −5px | −660, −718, −178px | ≤ 1.3px | ≤ 2.2px |
| search hit, left edge | −23 to −27px | −564 to −679px | ≤ 2.9px | ≤ 6.2px |

**So 4b's band has been wrong in Document view since it shipped**, and "4b is
verified" meant Text view. It was nearly right at 100% by coincidence — the
fallback 16px is close to 11pt at that pane width — which is why nobody saw it,
and badly wrong the moment the pane or the zoom changed. Fixed and re-measured.
What remains after the fix is intra-span glyph drift: a highlight that starts
mid-span is placed by the fallback font's advances, scaled uniformly to the span,
and can be a few pixels out (up to about 0.15em at 200%). That is how pdf.js's
text layer works, not a bug here.

**Not folded in, reported separately:**

- **The word mark is absent in Document view for any sentence that wraps.**
  pdf.js ends each line with a `<br role="presentation">`, which is not a text
  node, so `collectText` welds "number," and "and" into "number,and". The
  sentence's raw text has 42 words and its rendered text 40, `alignedWordSpans`
  sees the disagreement and — correctly, by design — drops the word mark and
  leaves the band alone. Most sentences wrap, so in Document view the word
  mark is mostly missing. Verified to work on a single-line sentence (the
  heading). **Fixed 3 Oct 2026.** `collectText` additionally returns `breaks`,
  the text offsets of each `<br>`; `text`, `nodes` and `lengths` are untouched,
  so search, the index and `SelectionMenu` are unchanged by construction.
  `wordSpans` and `alignedWordSpans` take optional `breaks` and split a run with
  one strictly inside it (a break at a run's edge, or beside real whitespace,
  changes nothing); `ReadingHighlight` passes them, shifted to the sentence's
  window. Measured on a Chrome-printed two-page PDF with mixed fonts and
  justified text: the word mark was 0 of 29 words without the fix and 29 of 29
  with it, every marked word's text matching, within 3.3px of canvas-ink word
  edges at 100% and 7.2px at 200% (intra-span glyph drift, as above). Search
  hits within 3.3px and the index's landings were identical with and without the
  change. Pure tests cover each rule and were proved red by reverting each.
  **A heading-refinement landing measured straight after a hot reload can read
  the page-top fallback** (scrollTop 16 instead of 155.5) because the page's text
  layer had not mounted yet; with a longer settle both builds agree. Not a
  regression.
- **A React warning from `ReadAloudBar`'s scrubber**: "Updating a style property
  during rerender when a conflicting property is set" for `background` against
  `backgroundPosition/Repeat/Size`, because it mixes the shorthand with
  non-shorthand properties. It appears in dev once read aloud is running and the
  progress updates; it predates this work.

**`.endOfContent` / `.selecting` is not applied in Chromium 148+ or Firefox,
and that was measured.** pdf.js's viewer adds an empty `.endOfContent` to each
layer and, while selecting, stretches it over the layer, so a drag through the
gaps between absolutely-positioned spans has something to land on. In Chrome 152
that made a drag from a word into the blank part of the page select **nothing**,
where the same drag selected 654 characters with the stretch disabled and 648
with the guard off. It is therefore ported as pdf.js has it and **only used on
engines that need it**; Chromium 148+ and Firefox get nothing. The port for
everything else — Safari, older Chromium — is **untested**: there is no such
engine on the machine this was built on. If it misbehaves there, return early
for that engine too rather than debugging the port. The instant drag the test
harness can make is not a real mouse path, so this is evidence about a
gesture, not proof about all of them.

**Untested, noted rather than blocked on:** forced-colors mode (the text layer
sets `forced-color-adjust: none`); and copy from the PDF text layer, which Sam
will confirm by pasting into a text field — this pane's synthetic Cmd+C does not
fire the native copy event, with or without our changes.

**Testing PDF text from the desktop app's pane has two traps.** A *hidden* pane
does not run `requestAnimationFrame`, which pdf.js's text layer and read aloud's
`afterCancel` both wait on — spans never appear and nothing is spoken, and
`document.hidden` says so. A tab created in the foreground (`tabs_create` with
`foreground: true`) and driven straight away renders; the pane hides again
between turns. And the scrub: `left_click_drag` is an instant jump with no
intermediate mouse positions, so it cannot reproduce a real selection path.

### Phase 3 rulings: the quiz (3 Oct 2026)

Frames and order are in `PHASE-3.md` (Downloads). Sam's rulings, before piece 1.

- **Streak is the CURRENT run, hidden below 2 (Sam, 5 Oct 2026; this replaces the
  3 Oct ruling, which kept the best run and did not reset on a miss).** A badge
  reading "3X Streak" on a broken run is praise that was true of the past and is
  false of the present — the thing this project keeps removing. The corrected
  correct-answer frame still shows 3X because its rail reads ✓✓✓.
- **Question types are multiple choice and true/false.** "Mixed" means both, at
  **2 multiple choice to 1 true/false**, assigned per slot in code
  (the build's choice, not drawn): true/false is guessable at 50%, so it earns
  the smaller share. No short answer — it needs grading.
- **Level is in the generation prompt and recorded on the quiz.** "Mixed" is
  assigned per question in code, so it is verifiably mixed.
- **Counts are 5, 10, 15, 20.** Topics scope *within this source*: "Whole
  document" by default, plus the index's sections where an outline or headings
  exist. No cross-source quizzes — a quiz is an activity of one source.
- **Copy is "Title", "Question type", "Question level"**, not the frame's
  "Titles", "Questions Type", "Questions Level". Sam is correcting the frames.
- **A new quiz replaces the old one after a warning, and swaps on success.**
  Everything a quiz is hangs off a `quizzes` row keyed by run; the activity's
  `live_run_id` says which run is readable. A new run is written beside the live
  one and becomes live only when finished. A failed run's `quizzes` row is
  deleted and the cascade takes it; the old quiz was never touched. The function
  refuses to replace a ready quiz unless `replace: true` is sent.
  `activities.status` still describes the newest attempt, so a failed
  replacement can say so while the old quiz exists.
- **Every question carries verbatim `evidence`**, checked against the chunk it
  cites. A question the chunk does not support has nothing to point at. (Since 5 Oct
  2026 it is a list of one to three sentences — see the quiz generator section.)
- **Coverage is by slot.** The chunk list is cut into N equal slices, one
  question each, assigned in code; delivered-versus-requested is the honest
  coverage claim, and a short quiz is `partial`. Never "the document has nothing
  to ask about".
- **Flashcard Manage (piece 7), decided now:** Source is read-only. Question,
  answer and explanation are editable. Edits are lost on regenerate, and the
  replace warning must say so.
- **Shared model plumbing is `_shared/generation.ts`** (`callClaude`,
  `GenerationError`, error classification, `parseJsonObject`, `MODEL`), lifted
  verbatim from `generate-summary`. The halving loop, handover and sweep stayed
  where they were.

### The reader chrome, second pass (29 Sep 2026)

Seven changes, all re-pulled from `380:15215`, `409:5831` and `5727:3802`
before anything was written.

- **The `Document | Text` toggle is gone**, desktop and mobile. The view pair
  in the right pill carries that state now: `text-lines` for the extracted
  text, `file-02` for the document, active in `orange/500`. That freed 140px of
  the left pill, **which is how Read Aloud got its label back** — the two
  changes are the same change.
- **`grid-view` is deleted.** The page-thumbnail grid is not a feature and
  never was; the icon is gone from `public/icons` and from `IconName`.
- **Text is the default view.** The cookie falls through to `text`. The
  argument for the cookie was always that the server must know before it
  renders so the PDF is never fetched; that now pays off on the first visit
  rather than the second.
- **Zoom means "make this bigger", in both views.** 100–200 in five steps: CSS
  `zoom` on the text column, and a multiplier on `PdfDocument`'s fit-to-width
  scale. `zoom` rather than a transform because it reflows — the column
  re-wraps at the larger size instead of overflowing sideways. A control that
  greys out in half the views is more surprising than one that does the
  sensible thing in each.
- **A source with no document has no right pill at all** — no pair, no
  indicator, nothing. A transcript is not paginated, so a page indicator there
  would be a number with nothing behind it. The left pill stays: read aloud and
  search both work on a transcript.
- **The index lands on the section, not the page it starts on.** It called
  `goToPage`, which stops at the top of page 14 when the heading is halfway
  down it — an index that behaves like a list of page numbers wearing a
  section's name. `scrollToSourceHeading` **reuses `rangesFor`**, the search
  highlighter's matcher, which already finds a phrase split across spans or
  broken by a line, in either view. Proven: heading at 695 before, at 87 after
  — exactly the reading line — with the page's own top at −91.

  **When the heading cannot be found it stays at the page top.** A real
  outline's bookmark titles are often abbreviated and may appear nowhere in the
  text. A wrong landing is worse than a coarse one, because the reader believes
  it.
- **The index no longer falls back to a page list.** Real outline and inferred
  headings stay, labelled; with neither, it says "No sections found in this
  document." and lists nothing. The right pill already navigates pages, and a
  page list labelled "index" claims a structure the document does not have.

**`file-02` is one glyph under one name.** The frame's stroked 24×24 replaced a
filled 15.4×17.9 that shipped under the same name, changing Library rows, the
Home source cards, ActivityPills and SourceHistory. Two pictures under one
identifier is the drift that made the row menu unfindable, and the filled one
beside the stroked `text-lines` in the view pair would have read as a mistake.

**A fixture that cannot fail a test is not a fixture.** The gallery's source
pages put every heading at the top of its page, so "scroll to the heading" and
"scroll to the page" landed identically and the index's whole fix was
untestable. Page 3 buries its heading now, with enough text below it that the
scroll can actually reach the reading line rather than clamping at the
container's end.

### The reader chrome, rebuilt from the frame (28 Sep 2026)

The first pass at the reader's chrome was built from a written description
instead of `380:15215`, and got the shape of the screen wrong: page navigation
and search in a top toolbar, the wrong icon for the index, and a crowded title.
This is the rebuild, measured off the frame.

**Every value below was checked against the frame, not against a description of
it — including the description that commissioned the rebuild.** Six of its
values were wrong or missing when checked, which is the same failure one level
up.

- **The header is the title, New source and Share. Nothing else.** Title is
  `Cal Sans/SM` 16/20 and **does** truncate with an ellipsis; the reason it is
  not crowded is that the controls left, not that it is untruncatable.
- **Two floating pills over the document**, `justify-between` — *not* a fixed
  gap. The 38px between them at 680 is what space-between leaves, so they pin
  to the edges of the pane rather than sitting a constant distance apart.
  Left 429x46 radius 12, padding 8/12, inner gap 14, drop shadow `0 0 15` at
  black 16%. Right 213x44, padding 6/12, inner gap 12, shadow `0 4 20` spread
  9 at black 10%. Dividers 22px.
- **The index icon is `menu-02`** — three lines of decreasing length — and the
  panel **opens upward**, because the bar floats near the bottom of the reading
  pane and a downward panel would open off the screen. The first build used the
  library glyph and dropped downward; that was the specific thing to fix.
- **The page control is a select, not a text field.** `1 ▾ of 192`; the word
  "Page" was removed from the frame and is not to be restored. The free-text
  jump and `parsePageInput` went with it rather than staying as dead code. It
  hugs rather than sitting at the drawn 52px — 52 fits one digit and a
  192-page document needs three.
- **Mobile keeps its own bar** (5727:3802): view toggle, Read Aloud *with* its
  label, search, and a plain `1 / 192` readout. No index, no zoom, no grid. The
  two-pill chrome does not come down.
- **Drawn and disabled, each its own piece:** zoom, the grid-of-pages view,
  Read Aloud (icon-only on desktop, so it carries a tooltip and an accessible
  name) and Share. A control that silently does nothing is worse than one that
  says why.

**Radius 8 joined the scale** — the View Toggle's segments and the page select
are two designed controls that sit on it, so the scale was missing a value
rather than the frame being off it. It is **not** retrofitted to the two older
places the frames draw 8: `PageChip` renders at 6 and the sidebar's nav items
at 10, both mapped by role when the scale was ratified. Moving those is a
visual change across the app and a separate decision.

**Two places the frame lost to something already ratified:**

- **New source uses `fill/primary`, not the frame's `orange/500`.** The frame
  puts 14px `text/white-0` on `#fa5d19`, which measures 3.16:1 and fails AA —
  exactly the case the contrast fix exists for. On `fill/primary` it is 5.04:1.
  The frame's white-16%-to-transparent gradient overlay is not built either; it
  only lightens the top edge, which is the wrong direction.
- **`add-circle` ships as the plus alone.** It is drawn two-tone — an
  `orange/500` disc with a white plus — and the disc is the same orange as the
  button, so on screen it is a white plus and nothing else. A CSS mask cannot
  carry two tones anyway, and keeping the disc would have made it appear the
  moment the ground moved off `orange/500`, which the contrast fix already did.

### SegmentedControl: the border never worked (28 Sep 2026)

Its shape now comes from the reader's View Toggle: `bg/weak-50` track at radius
10 with 3px padding, segments at radius 8, active on `bg/white-0`.

- **The border is gone and its stated reason did not survive measurement.** It
  was added because "ground alone would not read" — true, `bg/white-0` on
  `bg/weak-50` is 1.09:1 light and 1.07:1 dark. But `stroke/soft-200` on
  `bg/weak-50` is **1.03:1** in light. The border was not reading either. It
  solved nothing it was added for.
- **What separates the states is the label colour**, which is what the frame
  uses. That also fixed a real failure: inactive segments were `text/soft-400`,
  **2.41:1** on the track in light, failing AA for 12px text. `text/sub-600` is
  6.54:1. This affected the theme switch and the Library tabs too.

### `::highlight()` warns at build time and is fine (28 Sep 2026)

Turbopack's CSS parser does not recognise the CSS Custom Highlight API's
pseudo-element and emits "Parsing CSS source code failed" for each rule.
**The rules reach the production bundle intact** — checked in
`.next-prod/static`, where they appear with a `color-mix` fallback pair. It is
a parser that predates the selector, not a broken feature. Do not chase it, and
do not delete the rules to silence it.

### Reader piece three: the index, and which kind it is (28 Sep 2026)

Three sources, in descending order of how much they are the *document's* own
structure: the PDF's bookmarks, headings inferred from the text, the page list.

- **The outline is read at extraction time, into `sources.outline`.** It can
  only be read from the PDF, and the Text view never loads the PDF — that is
  the whole point of the Text view. Reading it in the browser would give a real
  index in Document view and a guessed one in Text view, **for the same
  document**. Extracting once at upload makes the index identical in both.
- **The column is `jsonb`, nullable**, holding a flat depth-first array of
  `{title, page, level}`. **`null` and `[]` are different facts**: null means
  nobody has looked (a source extracted before the column existed), `[]` means
  we looked and the PDF has no outline. The index reads the same either way,
  but only one of them is a statement about the document.
- **An entry whose destination will not resolve is dropped, not guessed at.** A
  contents line that jumps to the wrong page is worse than a missing one: the
  reader trusts it, lands somewhere else, and cannot tell which entries are
  trustworthy. Same rule as a citation whose chunk id we do not recognise.
- **A malformed outline is not a failed extraction.** The pages are already
  written; it falls back to headings, which is where a document with no outline
  ends up anyway.
- **A real outline and an inferred one must not look the same, and the label is
  how.** "Contents" carries no caveat. "Headings" says *Found in the text. Some
  headings may be missing.* "Pages" says *This document has no headings to
  list.* The heading rule is tight on purpose — it misses single-word headings
  like "Introduction" rather than risk promoting a sentence — so an inferred
  index **has holes by design**, and a reader who cannot find a section has to
  be able to tell whether the document lacks it or whether Grasp did. The style
  guide puts all three side by side, and the inferred one is visibly missing
  "Introduction" next to the outline that has it.
- **Nothing new for navigation.** Entries call `scrollToSourcePage`, the same
  call a page chip and a search hit make, so the index works in whichever view
  is being read without knowing which one that is. The active entry comes from
  piece one's current page.
- **Opening the index never moves the document.** Scrolling the active entry
  into view uses `block: "nearest"` on the list, which cannot scroll the page.
- On mobile it is behind the `⋮` in the reader toolbar, per the locked
  decision; at `lg` and up the same panel hangs off a labelled control in the
  header.

**Deploy order matters here.** The route selects `sources.outline`, and a
missing column is a PostgREST `42703`, which makes `source` null, which makes
every source page 404. **The migration has to be applied before this code
runs.** Verified against the real migration set on Postgres: it applies, it is
idempotent, and a nested entry round-trips.

### The `⋮` was a drag handle nobody recognised (28 Sep 2026)

Sam could not find the delete on `/library`. The control was there, rendered,
visible and correctly wired — it just did not read as a menu.

- **The glyph was `more-01`, a 3x3 dot grid.** A dot grid is a drag handle
  everywhere else on the web, so the control promised a reorder. **There has
  never been any drag wiring on that element** — no `draggable`, no `onDrag`,
  no dnd — and there never should be: Library is sorted newest first and
  grouped by date, so reordering it is meaningless. The frames now use
  `more-vertical`, the vertical three-dot, which is the glyph that reads as a
  menu. `more-01.svg` is deleted; nothing else referenced it.
- **It also sat at the *start* of the row**, left of the file icon, which is
  where a drag handle lives. It is now at the **end, after the date** — 24px in
  a `gap-3` (12px) row, flush to the right edge, per the corrected
  `Library — history list` (light `5631:7118`, dark `5644:14866`, 48 rows
  across both themes).
- **The menu is positioned `fixed`, from the trigger's rect.** The rows live in
  an `overflow-y-auto` container and an absolutely-positioned menu inside one is
  clipped the moment it opens near the bottom — which is where a long library
  puts most of its rows. Fixed escapes that; the price is going stale on scroll,
  so it closes on scroll rather than chasing the trigger. It right-aligns to the
  trigger and flips above when a menu's height will not fit below, measured
  against **the scroller**, falling back to the window when the list does not
  overflow — running out of list happens long before running out of screen.
- **It still overlays the row below, and that is accepted.** A 42px menu under a
  42px row cannot not. Right-aligning under the `⋮` is what makes it
  unambiguous which row it belongs to; the old below-left placement from a
  left-hand trigger is what made it look like it belonged to the next one.
- **`focus({ preventScroll: true })` is load-bearing, not tidiness.**
  `autoFocus` on a fixed element that is still a DOM *descendant* of the
  scroller makes the browser scroll the list to reveal it, which fires the
  close-on-scroll listener, which shuts the menu it just opened. It only bit
  rows near the bottom — exactly where the flip matters — so it read as "the
  flip is broken".
- **The trigger is 44x44 below `md` and the drawn 24x24 above it.** 24px is far
  under a finger. The box grows rather than the hit area being faked with a
  pseudo-element: an invisible 44px target would overlap the row link and
  swallow taps meant for the row. The frame is desktop-only, so there is
  nothing to contradict this.
- The accessible name is **"More options for &lt;title&gt;"**. Note `sources.title`
  has its extension stripped at upload, so it reads "…session 2" where the
  frame's row label shows "…session 2.mp3" — it matches the name actually
  rendered in the row, which is the one that matters.

**The lesson worth keeping: a control can be present, visible, wired and still
invisible.** Every automated and manual check said the trigger was there. None
of them could say it looked like something else.

### A component that ships is a component under test (28 Sep 2026)

`components/LibraryRow.test.mjs` renders the row the way `/library` renders it —
through `LibraryList`, which is a Client Component and therefore always supplies
`onDelete`, with no `fixture` flag — and asserts the trigger is in the output
with its accessible name. Proved by removing the control: 5 of its 7 assertions
go red, and green again when it is restored.

- **It exists because the row had no coverage at all.** The style guide passes
  props the route does not, and `check:overflow` loads that gallery but only
  measures clipping — it would pass with the control missing entirely. Every
  check on this row until now was somebody driving a browser by hand.
- **`scripts/tsx-loader.mjs`** lets `node --test` import `.tsx`: Node strips
  types but does not transform JSX and knows nothing about `@/*`. It transpiles
  through the `typescript` already in devDependencies — **no new dependency** —
  and stubs `next/link` with a plain anchor, because what a component test
  checks is that component's own markup, not Next's router.
- **It is deliberately not a behaviour test.** Opening, placing and closing the
  menu need a DOM and a layout engine. This needs to fail when the control
  disappears from the route, which is the bug that shipped.
- If a test ever needs more than that loader gives it, treat it as a signal to
  ask whether the thing under test should be a pure function instead.

### The style guide must not be able to destroy anything (28 Sep 2026)

`LibraryList` takes a `fixture` flag and the gallery passes it. Without it the
gallery's made-up rows wired their Delete to the real server action, harmless
only because RLS would have refused an id that does not exist. A gallery should
not be able to reach a destructive action at all.

The same pass found two fixtures claiming `activities: [{ kind: "transcript" }]`,
which the schema forbids — a fixture that lies about the shape of the data is
a fixture that hides a bug rather than showing one.

### Tests run because they are found, not because they are listed (28 Sep 2026)

`npm test` is one `node --test` over a glob. It was three named files, and
`library`, `page-range` and `source-format` had been written with 40 tests
between them and never run once by `verify`. Naming files is how that happens;
a glob picks up the next one by existing.

`eslint .` was separately linting 11,215 problems inside `.next-prod` — a build
directory `NEXT_DIST_DIR` produces so a build can run beside the dev server,
where only `.next/**` was ignored. It ignores the family now.

### Tracked divergences

Things the code does differently from the frames, on purpose, with an owner.

- **Sign-out hangs off the account row.** The account menu (5635:8258) arrives
  in Phase 4 with the sidebar's real treatment. Until then the row is the only
  way out of the app and is labelled for it.

- **On mobile a disabled source tile says so in its file-types line.** A 108px
  tile cannot hold the chip without wrapping to three lines, so below 640px
  "Not available yet" replaces the formats — one line, the same space. Dimmed
  ink alone was rejected as too quiet. The formats it replaces belong to a tile
  that does not work, so nothing usable is lost.
- **The mobile top bar's avatar is not a control.** The frame puts one top
  right and the account menu under it is Phase 4, so it renders as a presence
  rather than a button that goes nowhere. Sign-out stays on the drawer's
  account row.
- **The mobile link field keeps the chip, not the frame's submit button.** The
  field is inert until Phase 7 either way, and this is the same divergence the
  desktop field already carries rather than a new one.
- **SUPERSEDED 19 Nov 2026: the sheet now has three states and a drag (see "The phone sheet has three states"). The bullet below is history.**
- **The summary sheet's two heights are tap-driven; the frames drag between
  them.** The mobile frames move the sheet between full and half by dragging,
  and dragging it down closes it. The build uses a grab handle that is a
  button, a ✕ that closes, and a page chip that drops it to half. A drag
  gesture is touch behaviour — momentum, velocity thresholds, what a
  half-completed drag settles to — and none of the mobile work has been opened
  on a handset, so it would have been written blind and unverifiable. Worth
  building once a device is in the loop; not worth guessing at before then.
- **The theme switch is not drawn.** Light / Dark / System sits above the
  account row. It was built because the design system has two themes and the
  app had no way to reach the second, which left half of it unverifiable and
  every review so far done in light only. Phase 4's account menu will probably
  absorb it.
- **The Document/Text toggle and the source header are not drawn.** The
  document screens have no toggle in them, so the header that carries it —
  title, page count, and the toggle, sticky so it is still reachable forty
  pages down — is a build-time treatment. `SegmentedControl` is likewise a
  build-time component, shared by this and the theme switch so two copies of
  the same class strings cannot drift.
- **The Register full-name field uses the envelope icon** and **the OTP focused
  box keeps a weak ground rather than the orange/50 tint**. Both are design
  bugs Sam is fixing in Figma; the implementations stay as they are.
- **The sidebar Search item is not built.** The copy pass renamed it from
  "Search Chats" to "Search", which settles the vocabulary clash but not the
  lock on Home and Library.
- **Library is a real route** as of 28 Sep 2026 (`/library`). It was an inert
  row until then rather than a link that 404s. Home's "Show More..." points at
  it too.
- **The sidebar's Recent section has no designed empty state.** When a user has
  no sources the section is absent. The frames draw a document there even on
  first run, which is the bug that shipped once.
- **The dashboard's Library snippet is the route to a source** (piece one of
  Phase 4, 27 Sep 2026). Three cards, newest first, each opening its source.
  Absent on a first run rather than showing an empty frame, which is the call
  the sidebar's Recent section already makes.

  **"Show More..." is inert** until the Library page exists, on the same
  reasoning as the sidebar's Library row — a link that 404s is worse than one
  that waits.

  The dashboard's second section, "Recent" with "View All", was left unbuilt
  because it would have been the same three cards under a different heading.
  Sam has since removed it from the frames for that reason, so the build and
  the design agree: one Library block, no Recent beside it. See the locked
  decision above.

  `lib/source-format.ts` holds the size and date formatting, both pure and both
  taking the reference time as an argument so they can be tested. Sizes count
  in 1024s because `MAX_UPLOAD_BYTES` does: counting in thousands would show a
  file the uploader rejected at 50MB as "52.4 MB" and the two screens would
  disagree about one file. The weekday band stops at six days, because at seven
  "Monday" could mean either of two Mondays.

- **Library is a list, not a grid** (piece two of Phase 4, 28 Sep 2026). Both
  variants are drawn — grid `409:6868`, list `5631:7118` — and the list is
  built. It is the frame whose own subtitle reads "Everything you have worked
  on, newest first"; it shows roughly two and a half times as many sources per
  screen, which is what a screen for *finding* one file among forty needs; and
  the activity chips read inline, answering "what have I already made from
  this" without opening anything.

  **The dashboard uses cards and the Library uses rows, and that difference is
  deliberate.** A snippet is a glance; a library is a search. Different jobs
  earn different density, so Show More changing the visual language is the
  point rather than an inconsistency. The grid variant stays unbuilt.

- **Three things the Library frame draws are permanently out:**
  - **The storage meter** ("Storage Used: 425.8 MB of 5 GB", 70%). There is no
    storage quota in the product and pricing is in the do-not-invent list.
    Rendering "of 5 GB" would assert a limit that does not exist — the same
    class of false claim as telling a reader page 15 was empty. **Do not
    restore it from the frame.** If a quota is ever real, this comes back with
    it and not before.
  - **The Filter button.** No frame exists for what its menu contains.
  - **The grid/list toggle.** Only one variant is built, so it would switch to
    nothing.
  - The row's `⋮` menu arrived in piece four carrying Delete, its one entry.
    Escape, a click outside and a scroll all close it. See the note on the
    glyph below — it was `more-01` and nobody found it.

- **The Library row keeps its chips on a phone, and pays for them in height**
  (28 Sep 2026). Below `md` the row is two lines: the file name on the first,
  the chips and the date on the second. Taller rows and lower density,
  deliberately.

  "What have I already made from this?" is the question Library answers.
  Hiding the chips on a phone would send the reader into each source to find
  out, which is the slow path the list exists to replace — so the chips are the
  thing that stays and **file size is the thing that goes**: browsing your own
  library, it is the least useful item on the row. The kind is carried by the
  icon, so there is no type label either; that lives on the card, not the row.

  Written down because **piece three reuses this row**, and the density
  trade-off should read as a decision rather than as something to tidy up.

- **Search and filtering run in the browser**, over a list the server already
  sent, capped at 500 rows. A round trip per keystroke is the wrong shape for a
  reader on mobile data and a library is tens of rows. The cap is where that
  reasoning stops holding and it becomes a server query.

- **Recent rows are the only route to a source.** They were `<span>`s until 25
  Sep 2026, and with Library unbuilt and the dashboard carrying no card list,
  that left exactly one way to reach a source page: being redirected to it
  straight after an upload. Open an existing source and there was no route at
  all — which is how the desktop source page stayed unverified for a whole
  restructure without anyone noticing it was unreachable rather than broken.
  They are links now. When Phase 4 builds Library this stops being load-bearing.

  Worth keeping in mind as a class of bug: a screen can be unreachable rather
  than broken, and "it doesn't work" looks identical from the outside. The
  first question is whether a route to it exists at all.
- **Supabase config the design depends on**: the Confirm signup template must
  use `{{ .Token }}` (default is a magic link) and OTP expiry must be 600
  seconds (default is an hour) or the OTP screen's copy is untrue.

- **Disabled is `bg/weak-50` with `text/soft-400` ink**, in every variant,
  following that token's own documented role.

### A fourth trap, and a fifth

The three traps above are not the whole set.

- **Ink used as a surface.** The toast ground in the file is `text/strong-950`,
  which inverts to `#ffffff` in dark — a black toast becomes a white one. Any
  ink token used as a surface has this problem.
- **The foundations board is a summary, not the full system.** The screens use
  radii (8, 15, 16, 24, 30), a font weight (Onest Light 300) and a colour
  (`purple/200`) that the board does not list. The quarantined type step
  (18/26) turned out to be real — it is `Onest/*/MD`, and the board was the
  incomplete thing. See **The type ramp** below.

---

## The design is the specification

Figma file key: `wPNvQdnmloIjURczoFkr4r`

Pages: Style Guide, Light Theme (`50:4301`), Dark Mode (`417:9637`).
Sections on both themes: Authentication, Document & Text, Flash Card, Record,
Video & Audio, Settings, Interactions, and New screens.

Before building any screen, open the matching frame. Do not build from a
description of a screen when the screen itself is sitting in the file. Copy is
final — use the exact strings from the design, do not paraphrase them, and do not
write new microcopy without asking.

### Design token traps

These are real and they were found the hard way. All three will look correct in
light mode and break in dark.

- **`orange/50` does not invert.** It stays a light tint (`#fff1eb`) in dark mode.
  Anything using it as a background with `text/strong-950` on top becomes white on
  near-white. Use `bg/weak-50` with a 3px orange left border for notices instead.
- **`bg/white-0` was pure `#000000` in dark mode**, which put a card *below*
  its own page — `bg/weak-50` is `#101010` — and a surface darker than what it
  sits on reads as a hole, not a card. **Settled 25 Sep 2026 at `#18181b`** in
  both the code and the Figma variable, which puts the order back the right way
  up: page `#101010`, card `#18181b`, raised `#202427`.

  It was changed to `#0b0b0c` on 22 Sep first, and that did not fix it —
  `#0b0b0c` is still darker than `#101010`, so the inversion survived and only
  the measurement moved. The contrast ratio was checked at the time and the
  *direction* was not, which is how a fix that changed nothing was recorded as
  a fix. Anything built before 25 Sep assumed one of the two older values.
- **`state/*/lighter` tokens invert to full-strength colours** in dark mode. A
  gentle tint in light becomes a saturated block in dark.

Never hardcode a hex. If a value is not in the token set, that is a question, not
a licence to invent one.

---

## Conventions

- **Server Components by default.** `"use client"` only where there is genuine
  interactivity, and put it as low in the tree as possible.
- **No secrets in client code.** Transcription and generation keys live in server
  routes and Edge Functions only.
- **Every table gets RLS**, written in the same migration that creates the table.
- **Migrations are files**, committed. No clicking around in the Supabase dashboard
  and hoping to remember.
- **Long jobs do not run in request handlers.** Transcription and generation are
  background work with status the UI can poll.
- Components in `components/`, one per file, named after what the design calls it.
- Keep the vocabulary the design uses: *source*, *activity*, *history*, *summary*,
  *quiz*, *flashcards*, *transcript*. Not "document", not "artifact", not "note".

---

## Working agreement

- **Never `git checkout` or `git restore` a file while uncommitted work exists in
  the tree.** Both throw away every uncommitted edit to that file, not just the
  one being undone. To revert a mutation, an experiment or a probe, copy the file
  aside first and restore from the copy. This was nearly broken on 3 Oct 2026:
  a mutation-test script ended with `git checkout` on a file that held a day's
  uncommitted work, and only the permission prompt stopped it. That was luck, not
  a system, so it is a rule. The same goes for `git stash`, `git reset --hard`
  and `git clean`.

- **Never infer intent from the absence of structure (6 Oct 2026, Sam).** A missing
  key, a wrong type and a deliberate null are three different events. Collapsing them
  into "the model refused" invents a motive for what may be a parser failure. **Only an
  explicit, unambiguous signal counts as intent; everything else is a shape problem and is
  named as one** (`bad_shape`), with what was actually seen kept where it can be read. It
  is a class of mistake, not a one-off: `resolveQuestions` and `resolveCards` both called
  any non-object `declined`, and a whole ledger of "model declined" figures, and a long
  piece of reasoning about why, rested on it. **A number we no longer trust is marked
  unreliable where it sits**, so a wrong figure is not cited six weeks later. It is the
  same family as a spinner that lies and a button that does nothing: the system telling a
  confident story about something it does not actually know.
- **Do not make a parser lenient before the evidence says what to be lenient about
  (Sam, 6 Oct 2026).** Accepting a malformed shape "because it is obviously a card"
  guesses at a shape nobody has seen, and stops us finding out what the model is
  actually doing.

- **EDGE FUNCTIONS ARE DEPLOYED BY HAND, so the repo and production can drift, and once did for two months (STANDING RULE, Sam, 2 Dec 2026).** `extract-document` carried the outline code from 28 Sep, every test passed, and the live function never had it: the Index said "No sections found" on every PDF until the function was redeployed on 1 Dec. Everyone believed a feature was built that was not running. **So: ANY report (a final message, a PR description, a hand-off) that changed a file under `supabase/functions/` (an `index.ts`, or anything in `_shared/` that a function imports) must say so AT THE TOP, in plain words, BEFORE anything else, naming each function that now needs deploying and giving Sam the command for each:** `npx supabase functions deploy <name> --project-ref <ref>`. Changing `_shared/` can change SEVERAL functions at once: name every function that imports what changed (`grep` the import), not just the one edited. A report that changed no function says nothing about it. **Tests passing says nothing about production for a function:** the glue harness proves the repo's code, never what is deployed, and a report must not say "the Index will list them" about a thing that depends on a deploy without saying it depends on one. Every function now logs a line that names what it did, so a stale one is recognisable in the dashboard's logs (`extract-document` prints `extract-document: ready (N pages with text of M, outline: ...)`: a version without the outline code prints no such line). Migrations are the same kind of hand-applied thing and the existing rule (the SQL block, the `schema_migrations` row) stands.
- **A MIGRATION GOES FIRST (STANDING RULE, Sam, 2 Dec 2026).** App code that depends on a new column must not be pushed before the migration is applied, because **a push to `phase-1-foundation` deploys itself to Vercel.** The `source_pages.headings` column was pushed first and briefly broke every source page on the live site (the page selects the column, and a column that does not exist is a PostgREST `42703` that 404s the route). **So: a report whose work needs a migration must say so at the TOP, give Sam the SQL block (the migration and its `schema_migrations` row), and state plainly that the SQL comes BEFORE the push reaches production.** If the work is not yet pushed, hold the push until Sam says the SQL is applied; if the push has to happen first, say so and say what breaks until the SQL is run.
- **SAY WHAT ORDER THINGS HAPPEN IN (STANDING RULE, Sam, 2 Dec 2026).** Where a change needs a migration AND an Edge Function deploy AND a push, **the report leads with the order, numbered, before anything else** (for example: 1. the SQL, 2. the function deploy, 3. the push). It was right last time only by accident, because Sam read the whole report first. This sits with the two rules above: the Edge Function notice and the migration notice are items in that numbered list, not separate paragraphs further down.
- **Dates come from the clock, never from memory (Sam, 26 Oct 2026).** Run `date` before writing any date. Take a
  ruling's date from the clock or from the git log of the commit that records it, never from the session's date
  line, memory or the previous entry. If they disagree, `date` wins. Migration versions come from
  `date -u +%Y%m%d%H%M%S`. (On 10 Oct work was dated 11 and 12 Oct from the session's date line and from counting
  forward; the date pass of 26 Oct corrected it.)
- **Run it before saying it works.** Start the dev server, open the page, check the
  console. "Should work" is not a status.
- **Small commits with real messages.** A commit per working piece, not per session.
- **When you hit a product question, stop and ask.** Sam designed all of this on
  purpose; guessing at intent throws that away. A blocked question is cheaper than
  a wrong feature.
- **A later stage repairs the damage and hides it, so assert the repair did not run (27 Oct 2026; the same family as the next trap).**
  Symptom: a mutant survives because something DOWNSTREAM covers for it. A resume that wiped the first batch passed every outcome check
  because the coverage sweep re-covered the lost pages (at the cost of extra model calls). Assert that the repair did not run (no sweep
  call), not only that the end state is right.
- **A guard behind a guard is untested by construction (27 Oct 2026, from the glue mutation pass).** Symptom: a mutant
  survives because an earlier check short-circuits the one being mutated: the second guard is unreachable in the fixture,
  not in production. Three of the first seven surviving glue mutants were this (a late reply to a cancelled run was stopped by the
  foreign key behind the deleted row before the liveness check was ever asked). The suite goes green because the code never gets
  there. The fix is a fixture that reaches the second guard (a run whose rows are NOT deleted, such as a cancelled resume), not a
  louder assertion on the first.
- **Do not add dependencies casually.** Each one is a thing that breaks later.
- When a decision gets made in conversation, add it to this file in the same
  session. This file is how the next session knows what today's session learned.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

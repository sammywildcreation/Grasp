# The landing page

Built 7 Dec 2026 on the `landing-page` branch. **It now follows the Figma frame "Grasp — One-page landing v4"**
(file `wPNvQdnmloIjURczoFkr4r`, page "Landing Page — for review", node `6451:3935`): Sam's own edit of v3, which was v2 with two
reviewers' proposals applied. It was first built from v2 (`6421:3839`); see "v4" below for what changed.
**Built; seen in a real Chrome at eleven widths from 360 to 1440. The page is LIGHT ONLY (below). Never opened on a handset,
never in Safari or Firefox, never deployed. The walkthrough is recorded and switched on (see "The walkthrough").**

This file is the record for the landing page so that `CLAUDE.md` did not have to change on a side branch.

## Where it lives

- **`/` is the landing page for anyone without a session (Sam, 7 Dec 2026).** A signed-in visitor still goes straight to Home.
  `rootDestination(false)` is `null` ("render the page"), `app/page.tsx` is the page, and a deployment with no auth configured
  shows it too. This is the same change the parked branch made on 1 Dec; `lib/route-gate.test.mjs` moved with it on purpose.
- **There is no `/welcome`.** The page was built there first, while the root was undecided, and moved. A test fails if the proxy
  grows a second public address for it.
- The page is static. It reads no session and no data.
- **`CLAUDE.md` still says the root has no screen** (the proxy and scope sections). This file is the newer record; `CLAUDE.md`
  was left alone on this branch to keep it from conflicting with the main line, and should be brought up to date when this merges.

## Files

- `app/page.tsx`, `app/landing.css`
- `components/LandingSections.tsx` (the sections), `LandingMocks.tsx` (pictures of the product, in markup),
  `LandingDemos.tsx` (the quiz question, the flashcard and the FAQ rows: the only client components besides the next one),
  `LandingMotion.tsx` (scroll reveals and the nav hiding on scroll), `LandingWalkthrough.tsx` (the player and its chapters)
- `lib/landing-walkthrough.ts` (the recording's switch, paths and chapters) and its test
- `public/landing/*.jpg`: six photographs. **They were generated with Figma's image tool; the people in them are not real.**
  (The hand-held phone and the lecturer went with the sections that used them.)
- `public/landing/cards/*.svg`: the seven drawings in the hero cards, **exported from the v4 frame as Sam drew them**. They are
  files with their own colours, which is right for a page that has one theme.

## v4: what changed from the first build (7 Dec 2026)

- **Order:** hero, showcase, audience, **How it works**, Features, phones, Trust, FAQ, closing. The menu is How it works,
  Features, FAQ. "On your phone" is a section and no longer a menu item.
- **The hero cards** say what each thing is: a drawing, the name, one line (12/18). Link, Video, Audio, PDF (centre), Read aloud,
  Record, Paste. Each card is placed by its centre, from the frame's own positions and tilts (14, 9, 4 and 0 degrees). Below
  1100px the two outer cards go; below 760px the notes are the short ones (a phone has about 90px of clear text per card).
- **How it works** is a dark section with the walkthrough and six chapters. It replaced the three written steps.
  Its poster is a frame of the real app, not the drawn mock.
- **Features** is the four tiles (summary, quiz, flashcards, record) under "Try a question and a card", then four smaller
  ones ("Also in Grasp") and a Get started button. The mock video player is gone: the walkthrough is the page's one player.
- **Trust** is dark, three numbered columns on hairlines; the third is now "Keeps going if you close the tab".
- **The FAQ** has five questions on hairlines. "Is there an app?" is new; three that repeated sections above are gone.
- **Every Cal Sans heading on the page is weight 600.** Figma has one cut of Cal Sans and it is heavier than this font file's
  400: the frame's headline is 865px wide, the file gives 849 at 500 and 876 at 600. The product's screens keep 400.
- **Fixed on the way:** the hidden nav left a sliver showing (it now leaves by its own height plus 40px); the card hover still
  animated under reduced motion; a page chip stretched to the width of its column; the quiz, the flashcard and the FAQ rows had
  no pointer.

## The walkthrough

**Recorded 7 Dec 2026 and switched on** (`WALKTHROUGH_READY` is `true`). Six chapters, narrated, with captions, in **two cuts**:
- **desktop**, 1 minute 56 seconds, 1728 by 1080: `walkthrough.webm` (7.0 MB), `walkthrough.mp4` (8.5 MB),
  `walkthrough-poster.jpg`, `walkthrough.vtt`;
- **phone**, 2 minutes, 780 by 1688, recorded on the app's phone layout at 390 wide: `walkthrough-phone.webm`
  (6.0 MB), `walkthrough-phone.mp4` (7.0 MB), `walkthrough-phone-poster.jpg`, `walkthrough-phone.vtt`.

A screen narrower than 640px plays the phone cut in an upright box (74 per cent of the screen's height at most); anything wider
plays the desktop cut. Both have the same six chapters and the same narration; each has its own chapter times
(`WALKTHROUGH.desktop.starts`, `WALKTHROUGH.phone.starts`). Nothing but the still and the small captions file is fetched before
someone presses play.

**What is real.** It was recorded on the live app (`graspapp.vercel.app`) signed in as a demo account made for it
(`balosammy+graspdemo@gmail.com`, shown name Samuel Balogun), on the shipped sample PDF. Every result on screen is the product's
own: a real upload, a real summary with its page numbers, a real quiz and deck, a real search, and a real recording that the app
transcribed and divided into chapters.

**What was helped along, so nobody is misled about how it was made:**
- **The pointer is drawn.** The recording browser has no visible pointer, so one is drawn on the page and follows the real mouse.
- **The account's email is replaced on screen** with `samuel@example.com`. Nothing else on screen is altered.
- **Waits are fast-forwarded** (the upload, the summary, quiz and deck being written, the recording itself, transcription), and
  some stretches run 5 to 50 per cent fast. Nothing is reordered within a chapter.
- **The zoom** is a camera move added at recording time.
- **Read aloud:** the recording browser has no speech voices, so the app's read-aloud was fed the word timings a voice would
  send. The highlighting is the app's own; no reading voice is heard in the film.
- **The microphone** was fed a 29-second two-voice "planning meeting" generated for this, which the app really transcribed.
- **The narration is Sam's own voice** (7 Dec 2026). He sent two takes of the 20-line script. Take 2 is the base (a quieter
  room and a steadier pace); two lines come from take 1 because take 2 stumbled on them ("…the page behind the right one"
  and "…divides it into chapters"). Where he said a line twice, the later take is used. The recordings were cleaned (rumble
  and steady background noise down, level evened), each line was cut out by its words, pauses longer than half a second
  inside a line were shortened, and every line was brought to the same loudness. Both films were then re-timed to his pace:
  where his line outlasts the picture, a fast-forwarded wait runs longer or the chapter's last frame is held (3 seconds at
  most). The finished voice track was transcribed back and compared with the script: 187 of 187 words. **Two captions follow
  what he says and not the script:** "a six-page guide to measure social impact" and "it saves to your library".
  **The takes in the films are the ones Sam ran through a speech enhancer himself** (he sent "clean" versions of both the same
  evening): the background is gone and the sharp range is tamed, so nothing here denoises or equalises them any more. They are
  cut the same way, at 48 kHz, and levelled once for the whole track (about -16.6 LUFS, peaks at -1 dB).
  **Checked by transcription, level and peaks, not by ear: Sam is the one who listens.**

**The player** never starts by itself (it has a voice), shows the browser's own controls once started, and the chapter list
follows the film and jumps on a press. Seen working in Chrome at 1440 and 390: it plays, the captions load (20 cues), a chapter
press lands on its time, a 360 or 390 screen gets the phone cut and 768 or 1440 the desktop one. **Not seen:** Safari or
Firefox, a real phone, a slow connection.

**The gate was changed for it.** `proxy.ts` now leaves `landing/` alone. Before, a signed-out visitor was redirected to `/login`
for the `.webm`, the `.mp4` and the `.vtt` (only image extensions were let through), so the film would never have loaded for
the people the page is for. A test holds it, and checks pages are still gated. **This is the one change outside the landing
page's own files; mind it when merging.**

**A bug this found, and its rule:** the scroll reveal watches the elements that exist when the page starts. The player is swapped
for the phone cut after that, so with `data-reveal` on the player's own box a phone's player stayed invisible for ever. The
reveal is on a wrapper outside the swapped part now, and a test pins that there is one `data-reveal` and it comes first.

**Not built:** starting by itself when the section comes into view, and stills per chapter. To cut one again: its `starts` and
`length` in `lib/landing-walkthrough.ts` have to follow the new film, and its captions file with them.

To change a line of the narration: Sam records that line again, it replaces the line's file, and both films are cut and
encoded again from the same takes (the pictures do not need recording again).

## Where the build departs from the frame, and why

Each one follows a rule this repo already has. The frame should catch up, or Sam should rule otherwise.

- **The examples are the sample document's ("Measuring Social Impact") and other professional subjects.** v4's Features
  tiles were pasted back from v2 and still show a biology chapter ("Cell Biology, Chapter 4"), "A quiz written from your file"
  and an economics flashcard; the build keeps the sample document, "source", and the two tiles a visitor can press. The section's
  own line says "Both come from the sample document". **Sam to say if the frame's text was meant.**
- **The closing "Get started" is white too.** v4 has it dark while the other three are white; one button differing reads as
  an oversight, so all four match.
- **The recorder tile's status line** is "We can hear you clearly" on the neutral ground, as the product says it. v4 draws
  "Recording · we can hear you clearly" on a green ground.
- **A link is "a link", read as a web page.** Nothing says YouTube. The FAQ says a video page usually has too little text.
- **Nothing offers to answer questions about a source** (the ask box is ruled out), **and nothing says a transcript can be
  edited** (`MediaReader`: "Nothing is editable").
- **The file line is the product's own: "PDF, DOCX or TXT, up to 20MB."** The frame says 50MB.
- **The product mockups are markup, not screenshots of the Figma frames.** The frames still draw the ask box, "Analyze for
  insights" and a Search item in the sidebar, none of which exist.
- **The footer has no Privacy or Terms link.** There are no such pages, and a link that opens nothing is not shipped.
- **One floating nav bar** holds the logo, the section links and the two actions. The frame draws the links in their own pill.

## Ruled by Sam, 7 Dec 2026

1. **`/` shows this page to signed-out visitors.** Built (above).
2. **The sizes off the scales stay for now**: the hero line up to 104px (the ramp stops at 72) and the 32 and 24 radii (the scale
   stops at 18). Both are declared once, at the top of `landing.css`.
3. **The copy says "source", not "file"**, wherever it means the thing Grasp works on. "File" stays where it means a file
   (the file types, "upload the file").
4. **This page replaces the parked attempt of 1 Dec.** The `landing-page` branch now holds this work; the parked commit
   (`7a24ebb`) is kept on `landing-page-parked` so nothing is lost.

5. **"Get started" is white on orange on this page** (v4, 7 Dec: Sam changed it back from the dark ink v3 had). It is 3.16:1,
   below the 4.5:1 the product holds its text to. It is this page's ruling only: the product's buttons keep `text/on-primary`.

6. **The landing page is light only** (7 Dec). Its root carries `light`, the scope that holds the light tokens, so a visitor who
   chose dark inside the product still gets the page as drawn. The product's own theme is untouched. Seen with a stored dark
   theme: the page, the hero, a card and the FAQ all compute to their light colours.
7. **"Sign in" is in the header on a phone too** (7 Dec). At 360 the bar holds the logo, Sign in and Get started with room to
   spare; at 320, below the product's floor, Get started runs 13px past the bar's edge.

## Still open

- **The narration has not been listened to** (above). Sam to play both films once.
- **The demo account** (`balosammy+graspdemo@gmail.com`) is still on the live project with the sample PDF and one recording in it.
- There is no v4 frame at phone width: the phone layout is the build's own.
- Pricing, a privacy statement and proof from real users are not on the page. Nothing was invented for them.
- "Grasp runs in your phone's browser" is said on the page.
- Inside the showcase and phone mocks, the frame still draws the older app screens (Search, Projects, the ask box). The build's mocks do not.

## Motion

CSS and one small script (`LandingMotion`), no library. **Nothing is hidden unless the script is running, and none of it runs
under `prefers-reduced-motion`** (measured: 0 running animations, 0 hidden elements, and the clocks stand still).

On load, in the hero: the two headline lines rise, then the paragraph, the buttons and the file line; the source cards fan out
from a stack, centre first, and then float a few pixels each; the orange light breathes.

On scroll, by asset:

- **Headings** rise 24px. **Cards** (the four tools, the three trust cards) rise in order. **FAQ rows** arrive one after another.
- **The device** rises; the two photographs slide out from behind it and, where the browser supports scroll-tied animation,
  drift against the scroll. **The summary inside it writes itself**, point by point.
- **Photographs** settle from 107%; the product card on each arrives 200ms later.
- **A recording** (twice on the page): the red dot pulses, the level moves, and the clock counts up.
- **The three phones** rise left to right; the summary sheet then comes up over the document on the second, and the bar on the third.
- **The walkthrough** rises with its section. Nothing in it plays by itself.
- **The nav** hides while scrolling down and returns on the way up. Buttons change colour on hover and move 1px when pressed.
- By hand: a quiz answer is marked right or wrong, the flashcard turns, an FAQ answer opens by height.

**A trap found while measuring, and its rule:** an element that starts hidden INSIDE a clipping parent (the phone's sheet, below
its frame) never reports that it has come into view, so it must not be watched itself. It follows its parent's reveal
(`data-follow`), and a test in the browser counted it: before the fix both sheets stayed down for ever.

## Proved, and not

- `npm test` (1,737 pass), `tsc --noEmit`, `eslint .` (one warning, in `DocumentUpload.tsx`, not this work) and `next build` are
  clean. `/` prerenders as static.
- No sideways overflow at 360, 390, 480, 640, 768, 820, 900, 1024, 1100, 1280 or 1440. No console errors.
- Measured against v4 at 1440: the seven cards sit within 2px of the frame's positions; "How it works" is 904px tall (frame 904),
  Features 1714 (1727), Trust 485 (476), the FAQ 661 (659). The quiz, the flashcard and an FAQ row were pressed and answered.
  Under reduced motion nothing animates and nothing is hidden.
- **Not proved:** the redirect to Home for a signed-in visitor at `/` (no session here; it is the proxy's unchanged branch and is pinned by the test); a handset; Safari and Firefox (`inert`, `animation-timeline`); the reveals under a real
  slow connection; a deployed build; a screen reader. There are no tests of the landing components themselves.

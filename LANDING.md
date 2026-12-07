# The landing page

Built 7 Dec 2026 on the `landing-page` branch, from the Figma frame "Grasp — One-page landing v2"
(file `wPNvQdnmloIjURczoFkr4r`, page "Landing Page — for review", node `6421:3839`).
**Built; seen in a real Chrome at 360, 390, 768, 1024, 1280 and 1440 in light, and at 1440 in dark. Never opened on a handset,
never in Safari or Firefox, never deployed.**

This file is the record for the landing page so that `CLAUDE.md` did not have to change on a side branch.

## Where it lives

- **`/welcome`, not `/`.** The root keeps its rule (a signed-in visitor goes to Home, anyone else to sign-in,
  `lib/route-gate.ts`). **Whether `/` should show this page to a signed-out visitor is Sam's decision and is not made here.**
- `/welcome` was added to `PUBLIC_PATHS` in `lib/supabase/proxy.ts`. That one word is the only change to an existing file.
- The page is static. It reads no session and no data.

## Files

- `app/welcome/page.tsx`, `app/welcome/landing.css`
- `components/LandingSections.tsx` (the sections), `LandingMocks.tsx` (pictures of the product, in markup),
  `LandingDemos.tsx` (the quiz question, the flashcard and the FAQ rows: the only client components besides the next one),
  `LandingMotion.tsx` (scroll reveals and the nav hiding on scroll)
- `public/landing/*.jpg`: eight photographs, 56 to 128 KB each, 750 KB in all. **They were generated with Figma's image tool;
  the people in them are not real.**

## Where the build departs from the frame, and why

Each one follows a rule this repo already has. The frame should catch up, or Sam should rule otherwise.

- **"Get started" is `fill/primary` with dark ink (`text/on-primary`).** The frame draws white on orange (3.16:1).
- **The examples are the sample document's ("Measuring Social Impact") and other professional subjects.** The frame still
  shows a biology chapter in places; demo content is never school science.
- **A link is "a link", read as a web page.** Nothing says YouTube. The FAQ says a video page usually has too little text.
- **Nothing offers to answer questions about a source** (the ask box is ruled out), **and nothing says a transcript can be
  edited** (`MediaReader`: "Nothing is editable").
- **The file line is the product's own: "PDF, DOCX or TXT, up to 20MB."** The frame says 50MB.
- **The product mockups are markup, not screenshots of the Figma frames.** The frames still draw the ask box, "Analyze for
  insights" and a Search item in the sidebar, none of which exist.
- **The footer has no Privacy or Terms link.** There are no such pages, and a link that opens nothing is not shipped.
- **One floating nav bar** holds the logo, the section links and the two actions. The frame draws the links in their own pill.

## For Sam to rule on

1. Should `/` show this page to signed-out visitors?
2. **Sizes off the scales.** The hero line runs to 104px (the ramp stops at 72) and the big surfaces use radii of 32 and 24
   (the scale stops at 18). Both are declared once, at the top of `landing.css`.
3. The orange "Get started" button. In the app, New source is the one orange button; the landing page is outside the app.
4. The marketing copy says "file" where the product says "source".
5. Pricing, a privacy statement and proof from real users are not on the page. Nothing was invented for them.
6. "Grasp runs in your phone's browser" is said on the page.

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
- **The player**: the progress line travels and the chapter being played is marked, in step, every nine seconds.
- **The hand-held phone**: its summary scrolls slowly up and back.
- **The three phones** rise left to right; the summary sheet then comes up over the document on the second, and the bar on the third.
- **Hairlines** (the steps, "Also in Grasp") draw from the left, and the text under each follows.
- **The nav** hides while scrolling down and returns on the way up. Buttons change colour on hover and move 1px when pressed.
- By hand: a quiz answer is marked right or wrong, the flashcard turns, an FAQ answer opens by height.

**A trap found while measuring, and its rule:** an element that starts hidden INSIDE a clipping parent (the phone's sheet, below
its frame) never reports that it has come into view, so it must not be watched itself. It follows its parent's reveal
(`data-follow`), and a test in the browser counted it: before the fix both sheets stayed down for ever.

## Proved, and not

- `npm test` (1,732 pass), `tsc --noEmit`, `eslint` on the new files and `next build` are clean. `/welcome` prerenders as static.
- No sideways overflow at 360, 390, 768, 1024, 1280 or 1440. No console errors.
- **Not proved:** a handset; Safari and Firefox (container units on the hand-held phone mock, `inert`); the reveals under a real
  slow connection; a deployed build; a screen reader. There are no tests of the landing components themselves.

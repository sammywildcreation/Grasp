# Mobile audit

Read-only audit, 19 Nov 2026. Nothing in the app was changed; this file is the only change.

## Summary

**Not everything could be measured, and that is the headline.** Every screen behind a sign-in (Home, Library, New source, and the source page in all six kinds) needs a session and this machine has no credentials, so those screens were **not rendered**. What was rendered: the six public routes, and all 57 blocks of the style guide, which hold the real components of those hidden screens (the mobile chrome, the panel, the pills, the quiz, flashcards, the audio and video players, the link row, the recorder, the drawer). Each was measured at 390x844 and 360x800, light and dark, 252 measurements in all.

| | count |
|---|---|
| holds | 42 (39 component blocks + 3 public routes) |
| degraded but usable | 21 (18 component blocks + 3 public routes) |
| broken | 0 |
| not rendered (needs a session) | 9 (Home, Library, New source, source page x 6 kinds) |

**No screen scrolls sideways at either width, in either theme**, and no control was found unreachable. That is a real result, and the repo's own `check:overflow` already asserts the same for the public routes.

### The three worst problems

1. **Nine real screens were never rendered.** Home, Library, New source and the source page (document, audio, video, pasted text, link, recording) are where people spend their time on a phone, and none of them has been seen at phone width by this audit. The component blocks say they should hold. They have not been shown to. This is a gap in the measurement, not a defect found.
2. **Citation chips are 20px tall.** The `Page N` chip (74 to 88px wide, 20px tall) is the control that lets a reader check where a claim came from, and it appears in the summary, the quiz result card and the flashcard review. It is under half the 44px touch guideline and below the 24px WCAG 2.2 minimum. Time-range chips for audio and video were not measured separately.
3. **At 360 the third chip (Summary) is cut off at the right edge** in the real mobile top bar, and nothing indicates the row scrolls: its scrollbar is hidden. It fits at 390. A reader on a narrow Android sees "Summa" and may not know to swipe. Next on the list: 18px-tall inline links on sign-in and register ("Forgot Password?", "Sign Up", "Sign In"), 20px "Resend code" and "Try again", 16px-tall audio and video scrubbers, a 24px hamburger, and the pinned audio player taking about 25% of the screen (the video player about 30%).

### Method, and what it cannot see

- Chrome through playwright-core, touch and mobile emulation on, device scale factor 1.5 to 2, the repo's own dev server on its own port (port 3000 on this machine is a different app). Public routes were loaded with the theme set in `localStorage` as the app does; the style guide shows light and dark side by side, so both were measured from one load per width.
- **The style guide pads its gallery 32px a side**, which would make every block look narrower than a phone gutter. The padding was overridden in the browser to 16px for measurement only; no file changed.
- Automated checks, per element: horizontal overflow of the page, text clipped by `overflow: hidden`, ellipsis truncation, controls past the screen edge, controls under 24px (too small) and under 44px (small), fixed and sticky elements and whether any two overlap. **Light and dark gave identical results on every screen** (the geometry does not change with the theme); colour contrast was not part of this audit.
- Eight screenshots were looked at by eye (login at 360 light, register at 360 dark, the mobile chrome, the link row, the drawer block, the panel in dark, the video block and the toolbar block, all at 360). **Every other verdict rests on the automated checks only.** Overlapping text that is not clipped would not be caught by them.
- The automated rules gave false positives, found by looking and excluded: screen-reader-only spans (1px by design), the logo tile's oversized image, the hidden file input, the dev-only Next badge, and the bare `<input>` inside a 48px field box (20px inner element: whether a tap on the field's padding focuses it was not tested).
- Fixed and sticky elements: only the pinned audio and video players were found. They did not overlap any other fixed element in any fixture. The right-hand panel below 1280px becomes a sheet over the document (per the code and CLAUDE.md); **the sheet was not opened in this audit**, so how it behaves at 360 is not shown here.
- Interactive checks done: the navigation drawer was opened by touch at both widths. Nothing else was driven.

## Public routes (rendered)

### `/` — holds

- Widths 390 and 360, light and dark: horizontal overflow **no**.
- Redirects to /login. Same as /login below.
- Fixed elements: none. Right panel: not applicable.

### `/login` — degraded but usable

- Widths 390 and 360, light and dark: horizontal overflow **no**.
- Layout holds: nothing overflows and no text is clipped. The inline links "Forgot Password?" (119x18), "Sign Up" (52x18) are 18px tall. The Sign In button is 42px tall (just under 44). The Google button stacks full width as designed. The one flagged "clipped" span is the logo tile's oversized image.
- Fixed elements: none. Right panel: not applicable.

### `/register` — degraded but usable

- Widths 390 and 360, light and dark: horizontal overflow **no**.
- Layout holds. The "Sign In" link is 46x18. The form is taller than the screen at 360x800 and scrolls inside its own column (764px of content in a 736px box), so the last line ("Already have an account? Sign In") sits at the very bottom edge until scrolled to. Create account is 42px tall.
- Fixed elements: none. Right panel: not applicable.

### `/verify?email=sam@gmail.com` — degraded but usable

- Widths 390 and 360, light and dark: horizontal overflow **no**.
- Layout holds. "Resend code" is an 85x20 text button; "Back to login" is a 24px-tall link; Verify is 42px.
- Fixed elements: none. Right panel: not applicable.

### `/forgot-password` — holds

- Widths 390 and 360, light and dark: horizontal overflow **no**.
- No overflow or clipping. "Back to login" is 24px tall (small); Continue is 42px. The two later steps (the code, the new password) need an email and were not rendered; the style-guide block "Password reset by code" covers them (below).
- Fixed elements: none. Right panel: not applicable.

### `/reset-password` — holds

- Widths 390 and 360, light and dark: horizontal overflow **no**.
- Redirects to /forgot-password. Same as that route.
- Fixed elements: none. Right panel: not applicable.

## Screens behind a sign-in (not rendered)

None of these could be rendered here. Their verdict is **not rendered**; what is known comes from their components in the blocks below, and from the code.

### `/home` — not rendered

- The mobile top bar and drawer are block 51 (holds). The source tiles, the link row (block 49, degraded: short URL window) and the Library snippet cards (block 13, holds) fit at both widths.

### `/library` — not rendered

- The row (block 16/17-19) holds at both widths; its row menu trigger is 44px below md per the code. Not seen as a whole page.

### `/upload` — not rendered

- The tab bar fits four tabs at both widths (labels untruncated, icons hidden below 420px, per the repo's own measurements). The audio tab is block 48 (holds); the link tab is block 49.

### `/sources/[id], document` — not rendered

- The mobile chrome is block 36 (degraded: the Summary chip is cut off at 360). The sheet over the document was not opened.

### `/sources/[id], audio` — not rendered

- Blocks 37, 41, 42, 45-47: degraded (16px scrubber, pinned player about 25% of the screen).

### `/sources/[id], video` — not rendered

- Block 43: degraded (16px scrubber; pinned player about 30% of the screen).

### `/sources/[id], pasted text` — not rendered

- Block 35: degraded for the same cut-off chip at 360.

### `/sources/[id], link` — not rendered

- Reads as a pasted text (parts); same as above.

### `/sources/[id], recording` — not rendered

- Reads as audio once transcribed (blocks 37-47); the recorder itself is blocks 38-40 (hold).

## Component blocks (style guide), rendered at 390x844 and 360x800, light and dark

Blocks are numbered from 0 in the order they appear on the style guide page; "block 36" elsewhere in this file means this numbering.

### Block 0. Colour — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 1. Type ramp — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 2. Radius — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 3. Buttons — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Primary action" 127x40; button "Secondary" 104x40; button "Delete everything" 150x40
- 360px: 24-43px: button "Primary action" 127x40; button "Secondary" 104x40; button "Delete everything" 150x40

### Block 4. Input — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 5. Chips and tags — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 6. Card — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 7. Toast — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "View" 65x40
- 360px: 24-43px: button "View" 65x40

### Block 8. Notice — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 9. Password reset by code — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: button "Resend code" 85x20 | 24-43px: button "Verify" 358x42; button "Submit" 358x42
- 360px: under 24px: button "Resend code" 85x20 | 24-43px: button "Verify" 328x42; button "Submit" 328x42
- Finding: "Resend code" is a 20px-tall text button.

### Block 10. Ways in — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 11. Extracted document text — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 12. Citation — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: button "Page 1" 74x20; button "Page 42" 84x20; button "Page 192" 88x20
- 360px: under 24px: button "Page 1" 74x20; button "Page 42" 84x20; button "Page 192" 88x20
- Finding: Every page chip is 20px tall (74-88px wide). The chip is how a reader checks a citation, so this is the control that matters most to the product.

### Block 13. Source cards — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: a "Open" 137x36; button "Open" 137x40
- 360px: 24-43px: a "Open" 122x36; button "Open" 122x40

### Block 14. Empty state — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Add your first source" 171x40
- 360px: 24-43px: button "Add your first source" 171x40

### Block 15. Loading state — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 16. Library — history list — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "All" 31x40; button "Documents" 82x40; button "Audio & video" 69x40
- 360px: 24-43px: button "All" 31x56

### Block 17. Today — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 18. Earlier this week — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 19. August 2026 — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 20. Library — nothing in it yet — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: a "Add your first source" 171x42
- 360px: 24-43px: a "Add your first source" 171x42

### Block 21. Quiz setup form — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: button "Try again" 60x20 | 24-43px: button "Generate Quiz" 316x40
- 360px: under 24px: button "Try again" 60x20 | 24-43px: button "Generate Quiz" 286x40
- Finding: "Try again" is a 20px-tall text button on the failed state.

### Block 22. Quiz — generating, stalled and failed — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Try again" 93x40
- 360px: 24-43px: button "Try again" 93x40

### Block 23. Flashcards — deck home and the waiting moment — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Make my first cards" 162x40; button "Start review" 113x40; button "Review early" 117x40
- 360px: 24-43px: button "Make my first cards" 162x40; button "Start review" 113x40; button "Review early" 117x40

### Block 24. Flashcards — review, session done and all cards — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: button "Page 1" 74x20 | 24-43px: button "Show answer" 316x40; button "Hide Explanation" 147x37; button "Show question" 132x42
- 360px: under 24px: button "Page 1" 74x20 | 24-43px: button "Show answer" 286x40; button "Hide Explanation" 147x37; button "Show question" 132x42
- Finding: The page chip on the review card is 20px tall.

### Block 25. Flashcards — setup form — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: button "Try again" 60x20 | 24-43px: button "Generate Flashcards" 316x40
- 360px: under 24px: button "Try again" 60x20 | 24-43px: button "Generate Flashcards" 286x40
- Finding: "Try again" is a 20px-tall text button on the failed state.

### Block 26. Flashcards — generating at zero, stalled and failed — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Try again" 93x40
- 360px: 24-43px: button "Try again" 93x40

### Block 27. Quiz — taking it — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: button "Page 3" 77x20 | 24-43px: button "Next Question" 316x40; button "Take it again" 154x40; button "New quiz" 154x40
- 360px: under 24px: button "Page 3" 77x20 | 24-43px: button "Next Question" 286x40; button "Take it again" 139x40; button "New quiz" 139x40
- Finding: The page chip on the result card is 20px tall. (The 12 "clipped" spans the script reported are the rail's screen-reader-only labels, 1px by design: not a defect.)

### Block 28. Panel — welcome, tool homes and file history — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Quiz" 83x38; button "Flashcards" 125x38; button "Summary" 116x38
- 360px: past the edge: button "Summary" (262..378 of 360) | 24-43px: button "Quiz" 83x38; button "Flashcards" 125x38; button "Summary" 116x38
- Finding: At 360 the Summary chip in the three-chip row runs 16px past the right edge (262-378 of 360). The row scrolls sideways with its scrollbar hidden and nothing hints that it does. At 390 all three fit.

### Block 29. Partial summary notice — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Try again" 93x40
- 360px: 24-43px: button "Try again" 93x40

### Block 30. Delete a source — the confirm — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "All three" 89x42; button "Summary only" 128x42; button "Transcript and flashcards" 202x42
- 360px: 24-43px: button "All three" 89x42; button "Summary only" 128x42; button "Transcript and flashcards" 202x42

### Block 31. Activity pills — made, not made, open — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Quiz" 83x38; button "Flashcards" 125x38; button "Summary" 116x38
- 360px: past the edge: button "Summary" (258..374 of 360) | 24-43px: button "Quiz" 83x38; button "Flashcards" 125x38; button "Summary" 116x38
- Finding: At 360 the Summary chip is cut off (258-374 of 360) and the made-state variants reach 388 and 416. At 390 the plain chip fits and one variant reaches 416 of 390. The row scrolls sideways with no visible cue.

### Block 32. Selection menu — over a selection — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Read from here" 123x34; button "Read selection" 119x34; button "Copy" 57x34
- 360px: 24-43px: button "Read from here" 123x34; button "Read selection" 119x34; button "Copy" 57x34

### Block 33. Reader toolbar — the two floating bars — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged
- Note: Renders no toolbar below lg by design (the fixture says so); the phone has its own bar, which is block 36. Nothing to measure here.

### Block 34. Index — a real outline, an inferred one, and none — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Introduction" 310x32; button "Outputs, outcomes and impact" 310x32; button "1.2 The counterfactual" 310x32
- 360px: 24-43px: button "Introduction" 310x32; button "Outputs, outcomes and impact" 310x32; button "1.2 The counterfactual" 310x32

### Block 35. Paste text — the Document tab's second pill, and a pasted text's reader — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Add text" 358x42; a "Back" 24x24; a "New source" 32x32
- 360px: 24-43px: button "Add text" 328x42; a "Back" 24x24; a "New source" 32x32
- Finding: At 360 the Summary (already made) chip runs to 388 of 360, cut off. Reachable by swiping the row only.

### Block 36. Source — mobile chrome and the summary sheet — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: a "Back" 24x24; a "New source" 32x32; button "Quiz" 83x38
- 360px: 24-43px: a "Back" 24x24; a "New source" 32x32; button "Quiz" 83x38
- Finding: This is the real mobile chrome. At 360 the Summary chip is cut off at the right edge (258-388 of 360): the visible part reads "Summa" in the screenshot. It fits at 390. Tapping the visible part works; nothing tells a reader the row scrolls.

### Block 37. Audio source — player, Chapters and Transcripts — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the audio" 284x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- 360px: under 24px: input "Position in the audio" 254x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- Finding: The scrubber is a 16px-tall range input (254-300px wide). The pinned player block is 198px tall: about 25% of an 800px screen.
- Fixed/sticky: 2 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 38. Record — the real recorder (asks for your microphone; nothing is uploaded here) — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Try again" 95x42
- 360px: 24-43px: button "Try again" 95x42

### Block 39. Record — Stop hands the recording to a saving screen (the leave guard must stay silent) — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Try again" 95x42
- 360px: 24-43px: button "Try again" 95x42

### Block 40. Record — after Stop: transcribing, transcription didn't finish, couldn't save — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Leave it running" 139x40; button "Try transcribing again" 176x40; button "Try saving again" 140x40
- 360px: 24-43px: button "Leave it running" 139x40; button "Try transcribing again" 176x40; button "Try saving again" 140x40

### Block 41. Chapters tab, empty — three reasons, three sentences — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the video" 300x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- 360px: under 24px: input "Position in the video" 270x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- Finding: The scrubber is a 16px-tall range input. Pinned player block 198px tall.
- Fixed/sticky: 3 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 42. Audio source — a listening copy that arrives after the page is open — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the audio" 284x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- 360px: under 24px: input "Position in the audio" 254x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- Finding: The scrubber is a 16px-tall range input. Pinned player block 198px tall.
- Fixed/sticky: 1 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 43. Video source — the player pins, its controls on the picture, the thumbnail on a later visit — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the video" 300x16 | 24-43px: button "Choose the file again" 171x40; button "Chapters" 93x36; button "Transcripts" 106x36
- 360px: under 24px: input "Position in the video" 270x16 | 24-43px: button "Choose the file again" 171x40; button "Chapters" 93x36; button "Transcripts" 106x36
- Finding: The video scrubber is a 16px-tall range input. The pinned video player is 237px (360) or 254px (390) tall: roughly 30% of the screen. The video's controls sit over the picture and were not covered by anything.
- Fixed/sticky: 4 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 44. Audio source — the scope picker follows the range — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Generate Quiz" 358x40; button "Generate Flashcards" 358x40
- 360px: 24-43px: button "Generate Quiz" 328x40; button "Generate Flashcards" 328x40

### Block 45. Audio source — the menu, and choosing a range — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the audio" 284x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- 360px: under 24px: input "Position in the audio" 254x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- Finding: The scrubber is a 16px-tall range input. Pinned player block 198px tall.
- Fixed/sticky: 2 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 46. Audio source — pinned player over a long list — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the audio" 300x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- 360px: under 24px: input "Position in the audio" 270x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- Finding: The scrubber is a 16px-tall range input. Pinned player block 198px tall: about a quarter of the screen.
- Fixed/sticky: 1 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 47. Audio source — still being made, and playback not ready — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: under 24px: input "Position in the audio" 284x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- 360px: under 24px: input "Position in the audio" 254x16 | 24-43px: button "Back 5 seconds" 48x40; button "Forward 5 seconds" 48x40; button "Chapters" 93x36
- Finding: The scrubber is a 16px-tall range input. Pinned player block 198px tall.
- Fixed/sticky: 2 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 48. New source — the audio tab — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Upload file" 102x36; button "Paste text" 99x36
- 360px: 24-43px: button "Upload file" 102x36; button "Paste text" 99x36

### Block 49. Links — the row in every state (Home and the fourth New source tab) — degraded but usable

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Check this link" 32x32; button "Add as source" 126x40; button "Clear this link" 32x32
- 360px: 24-43px: button "Check this link" 32x32; button "Add as source" 126x40; button "Clear this link" 32x32
- Finding: The URL field shows only the first 24-26 characters of an address and scrolls inside itself; the result card's meta line is cut with an ellipsis ("en.wikipedia.org · 1,240 words · we…"). Readable and usable; just short.

### Block 50. New source — the whole screen: pane header, underline tabs, and the disabled panel (from 1280px) — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged
- Note: A fixture drawn for 1280px and up. It fits in the box (no overflow) but is not a phone screen: on a phone this screen is the upload page with the mobile top bar.

### Block 51. Mobile navigation — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: button "Open navigation" 24x24
- 360px: 24-43px: button "Open navigation" 24x24
- Note: Tapping the hamburger opened the 296px drawer in a real touch emulation, in both widths. Home, Library, the recent source, Light/Dark/System and the sign-out row are all inside it and the sign-out row ends at 627 of 844 (595 of 800): reachable. The hamburger itself is a 24x24 hit box; the theme buttons are 87x24; both are under the usual 44px guideline. Reported as holds because the exit is reachable; the sizes are a real, small defect.
- Fixed/sticky: 1 pinned player block(s), 198-254px tall; overlaps with other fixed elements: none.

### Block 52. Sidebar — no sources yet — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: a "Home" 236x42; a "Library" 236x42; button "Light" 77x24
- 360px: 24-43px: a "Home" 236x42; a "Library" 236x42; button "Light" 77x24
- Note: The "clipped" span is the logo tile's oversized image, clipped by design.

### Block 53. Sidebar — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: 24-43px: a "Home" 236x42; a "Library" 236x42; a "Measuring Social Impact: A Practical Gui" 236x36
- 360px: 24-43px: a "Home" 236x42; a "Library" 236x42; a "Measuring Social Impact: A Practical Gui" 236x36
- Note: The "clipped" span is the logo tile's oversized image, clipped by design.

### Block 54. Three-panel layout — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged
- Note: A desktop three-panel fixture. No overflow; not a phone screen.

### Block 55. Dark-mode traps — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged

### Block 56. Icons — holds

- Horizontal overflow: **no**. Light and dark: same result.
- 390px: nothing flagged
- 360px: nothing flagged


# SCREENS.md — every screen in the Figma file, against the running app

Written 11 Nov 2026 from Sam's Figma file (`wPNvQdnmloIjURczoFkr4r`, **Light Theme** page as the reference; Dark Mode mirrors it and is not listed twice) and from the code on `phase-1-foundation`. Nothing was fixed while writing this; everything found is recorded.

**How to read the states.**
- **built, verified by Sam** — CLAUDE.md or a message records that he used it and said so.
- **built, unverified** — a person can reach it in the app; nobody has recorded using it.
- **partial** — some of it works; the note says what does not.
- **not built** — no route or component a person can reach.
- **superseded** — a ruling replaced it; the note names the ruling.

"Built" means reachable in the running app. A component that exists and nothing routes to is **not built**. Where I could not tell from the code and the record, the row says so in the note rather than guessing.

**Method and its limit.** Screen names come from the top-level frames of each Figma section. I read the code and CLAUDE.md; I did **not** click through the app signed in (this machine has no credentials), so "built, unverified" rows have been checked against the code, not driven. The Figma **📱 Mobile** page (12 frames: Home, Source, Auth, New source, each with a 360 check) is built to those frames and has never been opened on a handset; it is covered in one block at the end, not row by row. The **Landing Page — for review** page is one marketing page: `/` is still a Phase 0 stub, so it is **not built**.

---

## Authentication

| Section | Screen | State | Note |
|---|---|---|---|
| Authentication | Login | built, unverified | `/login`. Email and password work (recorded as verified against the live project on 22 Sep, but not by whom). "Forgot Password?" is a real link. Every password field has a visible Show / Hide control whose icon changes with it (a plain eye, then an eye struck through; 12 Nov). **The Google button is live (12 Nov, built; reaches Google's own sign-in page, a real sign-in not yet done by anyone).** The Apple button is **removed** (Sam, 11 Nov). |
| Authentication | Register | built, unverified | `/register`, with the OTP step. Same 22 Sep record. **The Google button is live (12 Nov); a person who signs up with Google skips the code step, because Google has verified the address.** |
| Authentication | Forgot password | built, verified by Sam | `/forgot-password`. The 11 Nov link version was tested by Sam (identical answers for a real and an unknown address, email arrived, password changed). **It is a code now (12 Nov): the new flow is built, unverified.** Needs the Reset Password email template to carry `{{ .Token }}` (supabase/README.md item 7). |
| Authentication | Create new password | built, unverified | The third step of `/forgot-password`, after the six-digit code (12 Nov; it was a page reached from an emailed link). Sets the password, ends every other session, lands signed in on Home. Show / Hide on both fields. |
| 🚧 New screens | OTP — enter code | built, unverified | `/verify` for signup, and the same component is the reset code screen. **"Resend code" on signup never worked** (it sent no address) and is fixed 12 Nov; not yet seen working. |
| 🚧 New screens | OTP — resend countdown | partial | "Resend code" exists; whether the countdown drawn is built was not checked in the code. |
| 🚧 New screens | OTP — wrong code | built, unverified | "That code isn't right." |
| 🚧 New screens | OTP — code expired | partial | Copy and screen exist but are **unreachable**: GoTrue cannot tell an expired code from a wrong one, so every failure shows "wrong" (CLAUDE.md, Phase 1). |
| 🚧 New screens | OTP — verified | built, unverified | Verifying lands on the dashboard; whether a separate "verified" moment is drawn in the app was not checked. |
| 🚧 New screens | Reset link expired | superseded | Sam, 12 Nov: reset is by code, not link. The frame became the **wrong-or-expired CODE** state on the code screen ("That code isn't right, or it has expired.", with Resend code); the design should be updated to match. |
| 🚧 New screens | Google sign-in failed | built, unverified (copy is mine) | No frame. If the round trip breaks, the person is back on the screen they started from with one line under the Google button: "Google sign-in didn't finish. Try again, or use your email." **Cancelling at Google's screen is not a failure and shows nothing.** |
| 🚧 New screens | Session expired | not built | No screen; an expired session redirects to login through the proxy. |

## Home and navigation

| Section | Screen | State | Note |
|---|---|---|---|
| Interactions | Home dashboard | partial | `/home`. As of 11 Nov all three boxes work: **Documents** opens New source, **Audio & video** opens it on the Audio & video tab, **Record** on the Record tab; the Documents box says "PDF" and only that. **Still partial:** the "Paste a link" row is dimmed and honestly labelled "Not available yet" (links are not built). The Library snippet (three newest, "Show More...") works. |
| Interactions | Home dashboard link detected | built, unverified (14 Nov) | The link row on Home is live: paste an address, Grasp fetches the page on the server and shows the preview row (thumbnail where the page declares one, title, `host · N words · kind`), and **Add as source** (the dark primary button: the frame draws it orange, and New source is the one orange button) reads it as a source with PARTS. A page with too little text is refused at the preview. Not seen in a signed-in session; the row and every state are on the style guide at 360 and 390, light and dark. |
| 🚧 New screens | First run — dashboard | partial | The "First time here? Open a sample document…" notice is **removed** (there is no sample; 11 Nov). A first-run user now sees the three boxes and the link row only; the frame still draws the notice, so the design wants updating or a real sample later. |
| 🚧 New screens | First run — sample document | not built | See above. |
| 🚧 New screens | Dashboard — library reworked | built, unverified | The Library snippet on Home (one Library block, no Recent beside it; the ruling of 27 Sep). |
| 🚧 New screens | Account menu — open | not built | The sidebar account row is the only way out (sign-out, theme switch). No menu. |
| 🚧 New screens | Offline — dashboard banner | not built | No offline detection anywhere. |
| 🚧 New screens | Share sheet | superseded | Sam, 11 Nov: he does not yet know what would be shared. The Share button is **removed** from the source header; it returns when sharing is designed. |
| 🚧 New screens | Toasts — specimen | partial | The `Toast` component exists and is used ("Copied"); the specimen's other toasts have nothing that raises them. |
| 🚧 New screens | Focus states and keyboard order | not built | A design reference, not a screen; focus is handled per component and not audited as a whole. |
| 🚧 New screens | Where every entry point goes | not built | A routing reference, not a screen. This audit is the nearest thing. |

## New source (upload)

| Section | Screen | State | Note |
|---|---|---|---|
| Document & Text | Document upload — file | built, verified by Sam | `/upload`, Document tab. **PDF, DOCX or TXT (13 Nov): the box says "PDF, DOCX or TXT. Up to 20MB, or 5MB for text." (14 Nov: the text guard dropped to 5MB, measured at about 100MB of memory against 247MB at 20MB). The PDF is as verified (allowed up to 50MB); a Word or text file is read as numbered PARTS (cited "Part N", like pasted text), capped at about a million characters, with Word's real limit being a memory guard on its internals.** The Word and text paths are built, unverified: no signed-in session here, no file written by Microsoft Word itself, and the Supabase edge runtime loading the Word reader is untested. Six refusals, all flagged in CLAUDE.md: too long, too short, no words, not a text file, not a Word file, an older or password-protected Word file, and a Word file with no text. **14 Nov (Sam's rulings on NEW-SOURCE-DIFF.md), all five New source frames:** the tab bar is now the frame's underline bar with icons (active orange/600 `#c83f04`, 5.04:1, where the frame's `#fb7237` is 2.78:1; no chevrons); the pane header is built (`Untitled`, the orange New source, no Share); the right-hand panel is built with Quiz, Flashcards and Summary disabled and the line "Add a source first, then pick a tool."; the desktop Document heading is 28/32 and the supporting lines 16/26; `Add text` is the dark button; every supporting line moved from `text/soft-400` (2.63:1) to `text/sub-600` (7.13:1). Built, not seen in a signed-in session. Audio and Video headings and lines stay as built (the frames say "Drag and drop your document" and "high-accuracy transcriptions"; Sam will fix the frames). |
| Document & Text | Document upload — processing | built, verified by Sam | The processing state; recorded as verified through use. |
| Document & Text | Document upload — paste text | built, unverified (13 Nov) | The Document tab's second pill is live: a large box (on `bg/weak-50` with no border, **a recorded divergence: the frame draws it white with a `stroke/sub-300` border; the 7 Oct field ruling is newer, Sam will update the frame**), Sam's placeholder verbatim, and the frame's orange "Add text", disabled until the text can be added (200 characters or fewer is refused; the cap is 100,000 and says to upload a PDF). Added text becomes a document whose places are numbered PARTS: the reader labels them "Part N" and the chips say "Part N", scroll there and mark the passage for three seconds. Not seen in a signed-in session (no credentials here); the screen is on the style guide in both themes at 360 and 390. **14 Nov: `Add text` is the dark primary button (was orange).** |
| Video & Audio | Video - upload | built, unverified | Audio & video tab, **Upload Video** pill. Sam used the first build; the second pass (pills) was not re-confirmed. **14 Nov (Sam's rulings on NEW-SOURCE-DIFF.md), all five New source frames:** the tab bar is now the frame's underline bar with icons (active orange/600 `#c83f04`, 5.04:1, where the frame's `#fb7237` is 2.78:1; no chevrons); the pane header is built (`Untitled`, the orange New source, no Share); the right-hand panel is built with Quiz, Flashcards and Summary disabled and the line "Add a source first, then pick a tool."; the desktop Document heading is 28/32 and the supporting lines 16/26; `Add text` is the dark button; every supporting line moved from `text/soft-400` (2.63:1) to `text/sub-600` (7.13:1). Built, not seen in a signed-in session. Audio and Video headings and lines stay as built (the frames say "Drag and drop your document" and "high-accuracy transcriptions"; Sam will fix the frames). |
| Video & Audio | Audio - upload | built, verified by Sam | Audio & video tab, **Upload Audio** pill. Any size, up to two hours, squeezed in the browser. **14 Nov (Sam's rulings on NEW-SOURCE-DIFF.md), all five New source frames:** the tab bar is now the frame's underline bar with icons (active orange/600 `#c83f04`, 5.04:1, where the frame's `#fb7237` is 2.78:1; no chevrons); the pane header is built (`Untitled`, the orange New source, no Share); the right-hand panel is built with Quiz, Flashcards and Summary disabled and the line "Add a source first, then pick a tool."; the desktop Document heading is 28/32 and the supporting lines 16/26; `Add text` is the dark button; every supporting line moved from `text/soft-400` (2.63:1) to `text/sub-600` (7.13:1). Built, not seen in a signed-in session. Audio and Video headings and lines stay as built (the frames say "Drag and drop your document" and "high-accuracy transcriptions"; Sam will fix the frames). |
| Video & Audio | Video - Uploading | built, unverified | |
| Video & Audio | Audio - Uploading | built, verified by Sam | |
| Record | Record — before you start | built, verified by Sam | Record tab (mic check, optional subject field). **14 Nov (Sam's rulings on NEW-SOURCE-DIFF.md), all five New source frames:** the tab bar is now the frame's underline bar with icons (active orange/600 `#c83f04`, 5.04:1, where the frame's `#fb7237` is 2.78:1; no chevrons); the pane header is built (`Untitled`, the orange New source, no Share); the right-hand panel is built with Quiz, Flashcards and Summary disabled and the line "Add a source first, then pick a tool."; the desktop Document heading is 28/32 and the supporting lines 16/26; `Add text` is the dark button; every supporting line moved from `text/soft-400` (2.63:1) to `text/sub-600` (7.13:1). Built, not seen in a signed-in session. Audio and Video headings and lines stay as built (the frames say "Drag and drop your document" and "high-accuracy transcriptions"; Sam will fix the frames). |
| 🚧 New screens | Upload failed — retry | partial | A failed source shows "Grasp couldn't read this document." with Try again; the design's separate retry screen and its wording per cause were not built beyond that. |
| 🚧 New screens | Upload rejected — too large | partial | A document over 50MB is refused; whether the drawn screen's wording is what shows was not checked. Audio and video have no size limit (length instead, "longer than two hours"). |
| 🚧 New screens | Link failed — cannot fetch | built, unverified (14 Nov) | "Couldn't reach this link" is Sam's, verbatim; his second sentence is written for a video and Grasp has no video logic, so the body reads "The page may be private or removed, or it may not let Grasp in. Check the address and try again." (flagged). Four more reasons have their own words (not public, unreadable, too little, not a web address) plus one for a failed check; all mine, all flagged in CLAUDE.md. `Try again` is the dark primary button (the frame draws it orange); the red body is `state/error/text`, not the frame's `#fb3748` (3.35:1). |
| — | **New source screen and its three tabs** | partial | The three tabs exist and work, and Home's boxes now open the right one (`/upload?tab=audio`, `?tab=record`). Paste text is built (13 Nov), and DOCX and TXT are accepted again (13 Nov). Still missing: the paste-a-link field from the frame is **not on this screen at all**. |

## Document and Text (the source page)

| Section | Screen | State | Note |
|---|---|---|---|
| Document & Text | Document uploaded | built, verified by Sam | Source page, Document and Text views, page chips jump the document. |
| Document & Text | Document - View history | built, verified by Sam | The panel's History view. |
| Document & Text | document - Quiz Form- empty / Document - Quiz form - empty | built, verified by Sam | Quiz setup (two frames of the same screen). |
| Document & Text | Document - Quiz form - generating.. | built, verified by Sam | Including Cancel. |
| Document & Text | Document - quiz clicked | built, verified by Sam | Opening the quiz from History or the chip. |
| Document & Text | Document - Quiz form - questions | built, verified by Sam | |
| Document & Text | Document - Quiz form - answer reveal | built, verified by Sam | |
| Document & Text | Document - Quiz form - correct answer | built, verified by Sam | |
| Document & Text | Document - Quiz form - results | built, verified by Sam | Score 3 of 5 / 60%, review, retake. |
| Document & Text | Document - congratulation popup | superseded | Ruled out entirely (Sam, 5 Oct): "10 of 10 correct" is the congratulation. |
| Document & Text | File history — panel | built, verified by Sam | History as the panel's default view. |
| Document & Text | File history — nothing yet | built, unverified | |
| Interactions | document - Read aloud & voice Volume | built, verified by Sam | Heard with real audio (29 Sep, 3 Oct). |
| Interactions | document Index menu | built, unverified | The reader's index (outline, headings). No full reader pass recorded. |
| Interactions | File search modal | partial | In-source find is built (Sam found the selection defect in Document view); the modal as drawn is a search field in the toolbar, not a modal. Whether it matches was not compared. |
| 🚧 New screens | Document — half loaded | not built | CLAUDE.md records that a page chip pressed before the PDF loads does nothing. There is no half-loaded state. |
| 🚧 New screens | File search — no results | built, unverified | The search field reads "No matches". |
| 🚧 New screens | Read aloud — select a passage | built, unverified | The selection menu (Read from here, Read selection, Copy): **never heard, never tried on a real PDF**. |
| 🚧 New screens | Read aloud — reading, highlighted | built, verified by Sam | Band and word marks heard (3 Oct). |
| 🚧 New screens | File history — viewing a quiz | built, verified by Sam | The quiz view reached from History. |
| 🚧 New screens | Confirm — delete a source | built, unverified | Delete dialog from the Library row and the audio/video menu. Cascade proved against the migrations, not the live database. |

## Library

| Section | Screen | State | Note |
|---|---|---|---|
| Interactions | Library — history list | built, unverified | `/library` (also in New screens, twice). Search and tabs run in the browser. |
| Interactions | Library - Grid View | superseded | The list was built instead (28 Sep ruling); the grid is not built. |
| 🚧 New screens | Library — history list | built, unverified | Same screen as above. |
| 🚧 New screens | Library — empty | built, unverified | An EmptyState when there are no sources. |
| 🚧 New screens | Library — no results | built, unverified | "No sources match “…”" with a clear action. |

## Audio

| Section | Screen | State | Note |
|---|---|---|---|
| Video & Audio | Audio - Chapter | built, verified by Sam | The Chapters tab. Chapters failed on a real 37-minute file four times and were fixed in turn; the model no longer writes timestamps. |
| Video & Audio | Audio Transcripts | built, verified by Sam | |
| Video & Audio | Audio Edit | built, unverified | The player's menu (Select Part, Delete). |
| Video & Audio | Audio Trim Audio | built, unverified | Select Part: the range and its From/To row. A range now scopes summary, quiz and flashcards (10 Nov); not driven in a real session. |
| Video & Audio | Audio - Generating summary | built, verified by Sam | |
| Video & Audio | Audio - summary | built, verified by Sam | Time chips seek the player. |
| Video & Audio | Audio - generate Quiz | built, unverified | Built 6 Nov part two; not recorded as used. |
| Video & Audio | Audio - generate flash cards | built, unverified | Built 7 Nov; not recorded as used. |
| Video & Audio | Audio - View history | built, unverified | |

## Video

| Section | Screen | State | Note |
|---|---|---|---|
| Video & Audio | Video - Uploaded chapter | built, unverified | |
| Video & Audio | Video - transcripts | built, unverified | The frame draws chapter headings inside the list; the build follows the audio rule (none). |
| Video & Audio | Video - Edit | built, unverified | |
| Video & Audio | Video - Trim video | built, unverified | Same Select Part as audio. |
| Video & Audio | Video - Summary generating | built, unverified | |
| Video & Audio | Video - Summary | built, unverified | |
| Video & Audio | Video - generate Quiz | built, unverified | |
| Video & Audio | Video - generate flash cards | built, unverified | |
| Video & Audio | Video - View history | built, unverified | |

**Video, what is different by design.** The video file is never uploaded: it plays from the reader's own disk, and a later visit shows the thumbnail with "Choose the file again". The picture inside quiz, flashcard and summary citation cards (a miniature of the source) is **not built**; citations are a time chip that seeks the player.

## Record

| Section | Screen | State | Note |
|---|---|---|---|
| Record | Record — before you start | built, verified by Sam | See New source. |
| Record | Record — in progress | built, verified by Sam | Recording, pause and resume worked in his real test. |
| Record | Record — barely hearing you | partial | The warning **did not fire** when Sam covered the mic. The rule was rebuilt on 11 Nov (flat-signal detection) and is proved on synthetic signals in Chrome only. **Not yet seen working by a person.** |
| Record | Record — transcribing | built, verified by Sam | His real recording was saved, transcribed and played back. The frame's chapter-by-chapter list is **not built** (Grasp writes chapters after the whole transcript exists, so none is ever in progress). |
| Record | Record — transcription failed | built, unverified | Failure screen with Try again; never seen. |
| Record | Record — transcript, low confidence | not built | **Record part two: designed, not built.** Groq reports confidence per segment, so the build marks lines, not words (ruling 28 Oct). Segment confidence is stored and nothing reads it. |
| Record | Record - options | built, unverified | The player's menu for a recording (same as audio's). |
| Record | Record - select part of recording | built, unverified | Select Part. |
| Record | Record - Generating summary | built, unverified | |
| Record | Record - summary | built, unverified | |

Not in the design, but part of the Record build: the "We couldn't save your recording" screen, the lost-microphone notes, and the leave-guard prompts (see the last section).

## Summary (the tool)

| Section | Screen | State | Note |
|---|---|---|---|
| Summary | 01 · Source ready — pick a tool | built, unverified | The panel's welcome level (three chips). |
| Summary | 02 · Summary — first time | built, unverified | Get Started generates at once. |
| Summary | 03 · Writing the summary | built, verified by Sam | Chapter-by-chapter reveal; a 152-page PDF ran through (27 Oct). |
| Summary | 04 · Summary ready | built, verified by Sam | |
| Summary | 05 · Summary — after a question | removed | Not built and not planned (Sam, 19 Nov 2026). The frame draws the ask box and its thread, and "Analyze for insights" under 04; all stale. |
| Summary | 06 · Summary home — returning user has history | built, unverified | |
| Summary | 07 · File history — panel | built, unverified | |
| Summary | 08 · File history — nothing yet | built, unverified | |
| 🚧 New screens | Generation failed — summary | built, unverified | The failure and partial notices exist (several named causes); the full failure screen has not been seen. |
| 🚧 New screens | Generation failed — quiz | built, unverified | **The first-quiz failure screen is still unseen**; a failed replacement restores the old quiz and was verified by forcing a failure. |

## Flashcards (the tool)

| Section | Screen | State | Note |
|---|---|---|---|
| Flashcards — how it should work | 01 · Source ready — pick a tool | built, unverified | |
| Flashcards — how it should work | 02 · Flashcards — first time | built, verified by Sam | |
| Flashcards — how it should work | 03 · Make your cards — setup | built, verified by Sam | |
| Flashcards — how it should work | 04 · Writing your cards | built, verified by Sam | |
| Flashcards — how it should work | 05 · Deck ready — first run | built, verified by Sam | |
| Flashcards — how it should work | 06 · Card front — recall | built, verified by Sam | The flip. |
| Flashcards — how it should work | 07 · Card back — grade and continue | built, verified by Sam | |
| Flashcards — how it should work | 08 · Card comes back | built, verified by Sam | |
| Flashcards — how it should work | 08b · Waiting on the last card | built, verified by Sam | |
| Flashcards — how it should work | 09 · Session done | built, verified by Sam | |
| Flashcards — how it should work | 09b · Session done — later than tomorrow | built, unverified | |
| Flashcards — how it should work | 10 · Deck home — cards due | built, verified by Sam | |
| Flashcards — how it should work | 11 · Deck home — all caught up | built, verified by Sam | Review early verified. |
| Flashcards — how it should work | 11b · All caught up — nothing back for a while | built, unverified | |
| Flashcards — how it should work | 12 · All cards in full | built, unverified | Sam's session did not record All cards before the later redraw; "Show answer" reveal and badges unseen. |

## Settings

| Section | Screen | State | Note |
|---|---|---|---|
| Settings | Settings profile settings | not built | **No settings route exists.** |
| Settings | Desktop - 149 | not built | Untitled frame in the section. |
| Settings | Desktop - 150 | not built | Untitled frame. |
| Settings | Desktop - 151 | not built | Untitled frame. |
| Settings | Settings- Privacy & security | not built | |
| Settings | Change Password | not built | |
| Settings | Settings- Change Password - error | not built | |
| Settings | Settings - Upgrade (Pricing) | not built | Pricing tiers and numbers are explicitly undecided. |

---

## Every error state, across sections

| Where | State |
|---|---|
| Sign up / log in | Inline error line (built, unverified). Wrong OTP built; expired OTP unreachable. |
| Document upload | "Grasp couldn't read this document." + Try again (built). PDF with no text layer fails as such (built, copy says Grasp does not read images). |
| Audio/video upload | Unreadable file, no sound, too long, unsupported browser: all with copy (built, partly Sam's, partly mine). |
| Link | Built 14 Nov. The failure copy was proposed (Sam's title kept) and is flagged, not invented silently; see CLAUDE.md "Links". The fourth New source tab is Link (no frame draws it). |
| Summary / quiz / flashcards | Failure, partial, stalled, "already running" attach, cancel (built; the first-quiz failure screen and the mobile sheet states unseen). |
| Transcription | Failed, paused for the daily limit ("Transcription is paused"), no speech found (built, unverified; real Groq 429 never seen). |
| Recording | Mic blocked / missing / busy / unsupported; couldn't save; mic lost mid-recording (built, unverified). |
| Playback | "can't play yet" notice for audio; chosen-file mismatch for video (built, unverified). |
| Account | Session expired: **not built**. Google sign-in failed: built (one line, copy is mine). A wrong, expired or used reset code is built (one state). |
| Network | Offline banner: **not built**. A failed mid-quiz save is silent by design; a failed Cancel says nothing (known gap). |

## Every empty state, across sections

| Where | State |
|---|---|
| Library empty / no results | Built, unverified. |
| Home first run | Built: the sample-document notice is removed; the three boxes and the link row remain. |
| Sidebar Recent with no sources | Section is absent; no designed empty state. |
| File history nothing yet (all three tools) | Built, unverified. |
| Quiz / flashcards with nothing yet | Not built **by ruling** (the pill opens the tool's start screen instead). |
| Chapters tab | Three reasons, three sentences (built). |
| Search no results | Built. |
| Settings, subscription | Not built. |

---

## Built but not in the design

Things a person can reach that Sam's Figma does not draw. Several are rulings; some are gaps in the design.

- **Theme switch** (Light / Dark / System) in the sidebar account row — build-time, not drawn.
- **Sign-out on the account row** — stands in for the undrawn account menu.
- **Quiz open-attempt screen** ("You have a quiz in progress", Continue / Discard) and **quiz "opening" state** with Try again.
- **Quiz save-failed screen** ("Couldn't save your results.").
- **"That didn't work. Your previous quiz is still here."** notice.
- **Flashcards waiting screen copy**, Finish for now, and the "couldn't save your last answer" notice.
- **Stalled-run notes** on all three tools.
- **Transcription paused screen** (Sam's copy, but not a frame).
- **Original/listening-copy notices** ("Playback is still being prepared", "can't be played yet", "Choose the file again").
- **Video later-visit screen** (thumbnail plus "Your video stays on your device…").
- **Select Part's From/To row and handles** beyond what the frame shows, and **Delete** in the player menu.
- **Record screens the frames lack**: "We couldn't save your recording", lost-microphone notes, leave-guard prompts, the two-hour stop line.
- **Time-range chips** on summary, quiz and flashcards for audio, video and recordings.
- **The Document / Text view pair** and **the reader's scrub/page controls**, built from frames but with build-time additions.
- **A `/styleguide` route** (a development page, reachable by anyone who knows the address).

## Half-wired from earlier blocks

- ~~Home tiles~~, ~~Paste text dead label~~, ~~sample-document promise~~, ~~DOCX/TXT format line~~: fixed 11 Nov (the dead-promises pass); DOCX and TXT themselves are accepted from 13 Nov and the format line is true again.
- ~~"Forgot Password?"~~ fixed 11 Nov, and by code since 12 Nov. The Google button went live 12 Nov; Apple removed.
- **Expired-OTP screen**: built and unreachable.
- **Record part two**: segment confidence is stored and unused.
- **Low-input warning**: rebuilt 11 Nov, unproven with a real hand on a real mic.
- **Chapters outcome** for a too-short recording and "nothing to divide" are now told apart; the model's real chapter quality on long files is still unmeasured.
- **Fairness cap on transcription is a launch blocker** (ruling 6, 28 Oct): one long recording can spend every user's daily Groq allowance.
- **Storage**: the Supabase global file limit applies to the audio listening copy and to a raw recording; large files can fail to upload and say they cannot be played.
- **Read-aloud selection menu** and the **All cards** screen: built, never used.
- **Mobile**: nothing opened on a handset; the drawer is the only sign-out route on a phone.
- **Delete cascade**: proved against the migrations, not the live database.
- **Two concurrency gaps** (two readers grading one card) are unproved.

## Mobile page (one block)

Home, Source (document, summary sheet, page check), New source and the Auth trio are built to their frames at 390 with a 360 floor and checked in a resized desktop browser only. No mobile frames exist for quiz, flashcards, audio, video or record; those reuse the sheet pattern and are **unverified on a handset**.

---

## What I would do first, and why

Ordered by what stops a person using Grasp end to end, not by effort. This is my read; Sam and you rule.

1. ~~Light up Audio & video and Record on Home~~ (done 11 Nov; the link row is honestly labelled). Two of the three boxes a new user sees are dimmed while both features work. It is the first screen after signup and it tells every new user the product is smaller than it is. Small change, largest first-impression gain. (The link field stays dimmed until links exist; fix the DOCX/TXT format line at the same time.)
2. ~~Forgot password~~ built; by code since 12 Nov (unverified; the dashboard template must carry the code first, and the code's real lifetime is unproven). Today a person who forgets a password has no way back in at all. That is a hard stop for any returning user, and it is the only gap here that locks someone out of their own documents.
3. **Settings and the account menu (profile, change password, sign-out).** No account page exists, sign-out lives in the sidebar row, and on a phone the drawer is the only route. A person cannot change their name or password. Needed before anyone but Sam uses it.
4. **The transcription fairness cap.** Not a screen, but it blocks letting a second person in: one long recording can spend everyone's day of speech-to-text. Ruled a launch blocker already.
5. ~~**Paste text.**~~ Built 13 Nov (see its row). The only way to bring in material that is not a file; also the cheapest new source type (no extraction, no transcription). Closes the Documents tab.
6. **Links (Phase 7), with the failure states designed first.** "Bring your link" is the product's headline and nothing is behind it. It cannot be built honestly until Sam draws paywall, login-wall and blocked-site failures.
7. **Record part two and verifying the low-input warning.** Part two is designed and unbuilt; the warning needs a person's hand over a real mic before it can be called working.
8. **A real-session verification pass on the "built, unverified" rows**, starting with Library, History, the audio/video quiz and flashcards, All cards, and the Read-aloud selection menu. Many rows are green in tests and have never been used; Sam has found real defects every time he did.
9. **Offline banner, session expired, share sheet, Library grid** — real but not blocking.
10. ~~Remove the sample-document promise~~ done 11 Nov.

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
| Authentication | Login | built, unverified | `/login`. Email and password work (recorded as verified against the live project on 22 Sep, but not by whom). The "Forgot Password?" text is **not a link**. Google and Apple buttons are inert. |
| Authentication | Register | built, unverified | `/register`, with the OTP step. Same 22 Sep record. Social buttons inert. |
| Authentication | Forgot password | not built | The "Forgot Password?" text on Login goes nowhere; no route. |
| Authentication | Create new password | not built | No route. Needs Forgot password first. |
| 🚧 New screens | OTP — enter code | built, unverified | `/verify`. |
| 🚧 New screens | OTP — resend countdown | partial | "Resend code" exists; whether the countdown drawn is built was not checked in the code. |
| 🚧 New screens | OTP — wrong code | built, unverified | "That code isn't right." |
| 🚧 New screens | OTP — code expired | partial | Copy and screen exist but are **unreachable**: GoTrue cannot tell an expired code from a wrong one, so every failure shows "wrong" (CLAUDE.md, Phase 1). |
| 🚧 New screens | OTP — verified | built, unverified | Verifying lands on the dashboard; whether a separate "verified" moment is drawn in the app was not checked. |
| 🚧 New screens | Reset link expired | not built | Needs the reset flow. |
| 🚧 New screens | Google sign-in failed | not built | There is no Google sign-in to fail; the button is inert. |
| 🚧 New screens | Session expired | not built | No screen; an expired session redirects to login through the proxy. |

## Home and navigation

| Section | Screen | State | Note |
|---|---|---|---|
| Interactions | Home dashboard | partial | `/home`. **Sam is right that it is not active for most of what it shows.** The **Documents** box works (goes to `/upload`). The **Audio & video** and **Record** boxes are **dimmed and labelled "Not available yet"** even though both work end to end on `/upload` (tabs). The link/composer row ("Paste a link") is dimmed and inert. Formats on the Documents box read "PDF, DOCX, TXT"; only PDF is accepted. The Library snippet (three newest, "Show More...") works. |
| Interactions | Home dashboard link detected | not built | The link field is inert; links are Phase 7. |
| 🚧 New screens | First run — dashboard | partial | The notice reads "First time here? Open a sample document and watch Grasp turn it into a quiz." **There is no sample document**, so the sentence promises something that does not exist. |
| 🚧 New screens | First run — sample document | not built | See above. |
| 🚧 New screens | Dashboard — library reworked | built, unverified | The Library snippet on Home (one Library block, no Recent beside it; the ruling of 27 Sep). |
| 🚧 New screens | Account menu — open | not built | The sidebar account row is the only way out (sign-out, theme switch). No menu. |
| 🚧 New screens | Offline — dashboard banner | not built | No offline detection anywhere. |
| 🚧 New screens | Share sheet | not built | The Share control is drawn and disabled. |
| 🚧 New screens | Toasts — specimen | partial | The `Toast` component exists and is used ("Copied"); the specimen's other toasts have nothing that raises them. |
| 🚧 New screens | Focus states and keyboard order | not built | A design reference, not a screen; focus is handled per component and not audited as a whole. |
| 🚧 New screens | Where every entry point goes | not built | A routing reference, not a screen. This audit is the nearest thing. |

## New source (upload)

| Section | Screen | State | Note |
|---|---|---|---|
| Document & Text | Document upload — file | built, verified by Sam | `/upload`, Document tab. PDF, up to 50MB. |
| Document & Text | Document upload — processing | built, verified by Sam | The processing state; recorded as verified through use. |
| Document & Text | Document upload — paste text | not built | **Sam is right.** The "Paste text" toggle on the Document tab is a dead label. No screen, no route, no way to turn typed text into a source. |
| Video & Audio | Video - upload | built, unverified | Audio & video tab, **Upload Video** pill. Sam used the first build; the second pass (pills) was not re-confirmed. |
| Video & Audio | Audio - upload | built, verified by Sam | Audio & video tab, **Upload Audio** pill. Any size, up to two hours, squeezed in the browser. |
| Video & Audio | Video - Uploading | built, unverified | |
| Video & Audio | Audio - Uploading | built, verified by Sam | |
| Record | Record — before you start | built, verified by Sam | Record tab (mic check, optional subject field). |
| 🚧 New screens | Upload failed — retry | partial | A failed source shows "Grasp couldn't read this document." with Try again; the design's separate retry screen and its wording per cause were not built beyond that. |
| 🚧 New screens | Upload rejected — too large | partial | A document over 50MB is refused; whether the drawn screen's wording is what shows was not checked. Audio and video have no size limit (length instead, "longer than two hours"). |
| 🚧 New screens | Link failed — cannot fetch | not built | Links are Phase 7. **No copy exists for paywalls, login walls, blocked sites or PDFs that will not fetch. Do not invent it (CLAUDE.md, open design item).** |
| — | **New source screen and its three tabs** | partial | **Sam is right, in a specific way.** The three tabs exist and work (Document, Audio & video, Record) but: Document has no Paste text; Audio & video and Record are **disabled on Home** while live here; the paste-a-link field from the frame is **not on this screen at all**; DOCX and TXT are drawn and not accepted. |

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
| Summary | 05 · Summary — after a question | not built | The ask box and its answer thread are not built (planned, its own piece). |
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
| Link | **not built, no copy; do not invent.** |
| Summary / quiz / flashcards | Failure, partial, stalled, "already running" attach, cancel (built; the first-quiz failure screen and the mobile sheet states unseen). |
| Transcription | Failed, paused for the daily limit ("Transcription is paused"), no speech found (built, unverified; real Groq 429 never seen). |
| Recording | Mic blocked / missing / busy / unsupported; couldn't save; mic lost mid-recording (built, unverified). |
| Playback | "can't play yet" notice for audio; chosen-file mismatch for video (built, unverified). |
| Account | Session expired, Google sign-in failed, reset link expired: **not built**. |
| Network | Offline banner: **not built**. A failed mid-quiz save is silent by design; a failed Cancel says nothing (known gap). |

## Every empty state, across sections

| Where | State |
|---|---|
| Library empty / no results | Built, unverified. |
| Home first run | Partial (promises a sample document that does not exist). |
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

- **Home tiles**: Audio & video and Record dimmed on Home while live on `/upload`. The most visible gap.
- **Paste text** toggle: a dead label.
- **"Forgot Password?"**: text, not a link. Google and Apple sign-in buttons: inert.
- **Expired-OTP screen**: built and unreachable.
- **First-run notice** promises a sample document that is not there.
- **Home formats line** says "PDF, DOCX, TXT".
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

1. **Light up Audio & video and Record on Home, and make the paste-a-link row honest.** Two of the three boxes a new user sees are dimmed while both features work. It is the first screen after signup and it tells every new user the product is smaller than it is. Small change, largest first-impression gain. (The link field stays dimmed until links exist; fix the DOCX/TXT format line at the same time.)
2. **Forgot password, create new password, and reset link expired.** Today a person who forgets a password has no way back in at all. That is a hard stop for any returning user, and it is the only gap here that locks someone out of their own documents.
3. **Settings and the account menu (profile, change password, sign-out).** No account page exists, sign-out lives in the sidebar row, and on a phone the drawer is the only route. A person cannot change their name or password. Needed before anyone but Sam uses it.
4. **The transcription fairness cap.** Not a screen, but it blocks letting a second person in: one long recording can spend everyone's day of speech-to-text. Ruled a launch blocker already.
5. **Paste text.** The only way to bring in material that is not a file; also the cheapest new source type (no extraction, no transcription). Closes the Documents tab.
6. **Links (Phase 7), with the failure states designed first.** "Bring your link" is the product's headline and nothing is behind it. It cannot be built honestly until Sam draws paywall, login-wall and blocked-site failures.
7. **Record part two and verifying the low-input warning.** Part two is designed and unbuilt; the warning needs a person's hand over a real mic before it can be called working.
8. **A real-session verification pass on the "built, unverified" rows**, starting with Library, History, the audio/video quiz and flashcards, All cards, and the Read-aloud selection menu. Many rows are green in tests and have never been used; Sam has found real defects every time he did.
9. **Offline banner, session expired, share sheet, Library grid** — real but not blocking.
10. **Remove or fix the "sample document" promise** on first run, either by building a sample or changing the sentence. It is a false statement on the first screen after signup.

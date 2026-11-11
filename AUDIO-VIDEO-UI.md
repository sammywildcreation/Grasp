# Audio & Video — how it should work

Written from the **Video & Audio** section in Sam's Figma file. Companion to `QUIZ-UI.md` and `FLASHCARDS-UI.md`. Build detail and provider facts live in `AUDIO-VIDEO-PLAN.md`.

---

## 1. It is one flow, not two

The design draws a video row and an audio row, twenty-two frames in all. They are not two features. On **Video - upload** the user is inside the `Audio & video` tab and picks between two pills: `Upload Video` / `Upload Audio`. Everything after that is the same flow with one difference — a video has a picture and an audio file does not.

So the build is **one flow with a media-type switch**, not two code paths.

| # | Step | Video frame | Audio frame |
|---|---|---|---|
| 1 | Pick a file | `Video - upload` | `Audio - upload` |
| 2 | It is going up, then being heard | `Video - Uploading` | `Audio - Uploading` |
| 3 | Player + chapters | `Video - Uploaded chapter` | `Audio - Chapter` |
| 4 | Player + transcript | `Video - transcripts` | `Audio Transcripts` |
| 5 | The menu | `Video - Edit` | `Audio Edit` |
| 6 | Choose a range | `Video - Trim video` | `Audio Trim Audio` |
| — | Summary, quiz, flashcards | already built — see §4 | already built — see §4 |

Out of version one: `Video - View history` / `Audio - View history`, and transcript editing.

**Six screens are new. Nothing after step 6 is.** Summary, quiz and flashcards are finished, tested features. They are not rebuilt for audio and video, and the frames drawn for them in this section are not the specification — the built panels are.

---

## 2. The screens

### 1 — Upload

The middle pane holds the three source tabs (`Document` / `Audio & video` / `Record`) with `Audio & video` active, then the two pills, then the drop zone with a heading, one line of supporting copy, and a `Browse files` button in orange.

The right panel is the welcome panel: the glow mark, *"Good to see you. What should we work on?"*, *"Pick a tool to generate from this source."*, and the three chips `Quiz` / `Flashcards` / `Summary`. The chips are inert until a source exists.

### 2 — Uploading, then listening

Middle pane clears to a centred block: a heading, a status line, and a progress bar.

**One frame, two states.** Uploading a 40-minute lecture takes seconds; transcribing it takes minutes. A single screen reading *"Uploading…"* for four minutes looks frozen, so the copy changes when the upload finishes:

While the file is going up:

> **Uploading**
> Getting your file across. This part is quick.

Once it is up and transcription has started:

> **Listening to your audio**
> Grasp is writing down every word. A long recording takes a few minutes.

*Listening to your video* for video. The word *processing* is not used anywhere in the product — it is what products say when they do not want to say what they are doing. The document flow follows the same rule: **Reading your document** / *Grasp is going through it page by page.*

The short beat after the transcript lands, while chapters are worked out, stays under **Listening**. A third state for a few seconds would read as flicker.

### 2a — What the source is called

**Nothing is numbered.** No `Video 1`, no `Audio 1`, no `Recording 1`. Grasp names the source from what is in it, the way a chat takes its title from the conversation.

| When | The title is |
|---|---|
| File picked, upload and transcription running | the file name as uploaded |
| Transcript lands | a short title Grasp writes from what was actually said |
| Nothing to go on (silence, music, unusable audio) | the file name stays |

Six words or fewer, no trailing full stop, enforced in code rather than trusted to the prompt. One field — it fills the header, the sidebar under Recent, and the Library row.

The title visibly changes once, when the transcript finishes. That is intended: it reads as Grasp having understood the file. Proved in practice — a file called `c1552bfd…mp3` became *"Tommy Robinson's Rise in America"*.

Parked until the UI step: letting the user click the title to rename it.

### 3 — Player with chapters

The source title sits above the player. Below the player, two tabs: `Chapters` (default) and `Transcripts`.

Chapters are a timestamp chip, a bold chapter heading, and a paragraph of what that stretch covers. Tapping a timestamp seeks the player to it.

The player bar: back-5, play/pause, forward-5, scrubber, current time under the left of the scrubber, total duration at the right, and a vertical menu control at the far right.

**The audio version is the same screen with the picture removed.** No waveform is drawn — the scrubber is the same control as the video one.

### 4 — Player with transcript

Same screen, `Transcripts` tab active. The list changes shape entirely: a timestamp chip, then the words that were said, then the next chip, then the next words. Finer-grained than chapters — one chip per segment.

**No chapter headings in this tab** (29 Oct). The two tabs divide cleanly:

| Tab | Shows |
|---|---|
| Chapters | headings Grasp writes, each with a description of that stretch |
| Transcripts | the words as spoken, each line carrying its own time |

Tapping a timestamp seeks the player. That is the point of the view, not decoration. Nothing here is editable in version one.

Note: `Video - transcripts` still draws chapter headings inside its transcript list, so the video and audio frames disagree. To be aligned once Sam picks one.

### 5 — The menu

Tapping the vertical menu in the player bar opens a small menu over the player with exactly two items:

- **Select Part** — opens screen 6
- **Delete** — in red, with the trash icon

Both items stay (27 Oct). Delete here does what Delete in Library does — removes the source and everything generated from it, behind the same confirm dialog. It is not a second, lighter delete.

### 6 — Choose a range

The scrubber grows two orange handles and the selected stretch is drawn in solid dark between them. A row appears under the player:

`From*` [00:20] `To*` [00:20] · **Select Part** (orange) · **Clear** (muted)

Both time fields are required. `Select Part` applies the range. `Clear` throws the range away and puts the media back to full length.

**What the range actually does:** it scopes generation, nothing else. The file is not cut, nothing is re-encoded, no new source is created. Summary, quiz and flashcards built after a range is applied cover only that stretch and cite only timestamps inside it. The chapters and transcript below stay whole.

---

## 3. The section card

This is the piece that makes audio and video different from documents, and it sits at the top of every generation panel.

A card headed `Section` on the left and a time range on the right (`00:30 - 00:50`). Under the header, a miniature of the source — the video's picture for a video, nothing for audio — with its own small play button, scrubber and duration.

It is a player, not a thumbnail. The user can play the cited stretch without leaving the panel.

**This replaces the page chip.** A document citation says *page 14*. An audio or video citation says *00:30 – 00:50*. That rule carries into quiz evidence and flashcard answers too: the verbatim evidence stays, the page becomes a time range.

---

## 4. Summary, quiz and flashcards are reused, not rebuilt

Ruling, 27 Oct: all three are finished, tested features. Audio and video do not get their own versions. The right-hand panel is source-agnostic.

The `Video - Summary generating`, `Video - Summary`, `Video - generate Quiz` and `Video - generate flash cards` frames (and their audio twins) are **reference only**. Where they disagree with what is built, what is built wins. The flashcard frames in particular still draw the retired card design and must not be used.

**One change goes inside the reused code, and only one: the citation.**

| Source | Citation shows | Tapping it |
|---|---|---|
| Document | `page 14` | scrolls the reader to that page |
| Audio / video | `00:30 – 00:50` | plays that stretch |

Same component, one branch on source type. This touches code that currently works and is verified, so it is a deliberate, named change — not a refactor.

Still open, and not to be guessed at: the generators build their chunks from `source_pages` and a transcript has no pages. Do not fake pages out of a transcript.

---

## 5. Transcription

**Groq, `whisper-large-v3-turbo`.** Confirmed working on real files, including Sam's own Nigerian-accented English reading scripture — accurate but for one word (*altar* heard as *end layer*), which is exactly what the `subject_hint` prompt exists to prevent.

Limits confirmed on Sam's own account: **20 requests/min, 2K/day, 7.2K audio seconds/hour, 28.8K/day.** Eight audio-hours a day, shared across the whole account, which becomes a paid-tier question at launch.

Design consequences:

- **The user should never think in megabytes.** Audio is compressed in the browser before upload; at speech bitrates 25 MB holds well over the 2-hour cap, so splitting a transcript at a seam should not be necessary. The limit the user hears about is **length**: *"That recording is longer than 2 hours."*
- **Files cap at 2 hours.**
- **When the daily ceiling is hit**, the run stops cleanly, keeps its progress, and the user restarts it. No scheduler, because a promise to resume by itself needs infrastructure that is not worth building before there are users.

> **Transcription is paused**
> Grasp has used up today's speech-to-text allowance. Nothing is lost — pick this up again after *(real time)*.

- **An unreadable file** says: *"Grasp can't read this file. Try MP3, M4A or WAV."*

---

## 6. What is out of version one

| Out | Why |
|---|---|
| `Video - View history` / `Audio - View history` | the history panel is a shared pattern across all source types; built once, after the generation flows work |
| Transcript editing | nothing to edit until a transcript exists. Last step of this feature |
| Downloading the media | standing ruling: Grasp plays and summarises, it does not hand back files |
| Fairness caps on the shared quota | no users to be fair between yet. Logged as a launch blocker |

---

## 7. Where the frames still need redrawing

Changes to **Sam's file**, to be made only on his go-ahead, and checked separately in light and dark:

| Frame | Change |
|---|---|
| `Video - upload`, `Audio - upload` | heading reads the media type, not *document* |
| `Video - Uploading`, `Audio - Uploading` | the two states in §2 |
| every frame showing a source title | the generated title, not `video N°6` / `Audio 1` |
| Library row | a dedicated audio glyph; audio currently borrows the Recording microphone |
| `Video - transcripts` | align with `Audio Transcripts` once the heading question is settled |

Done 29 Oct: `Audio Transcripts`, light and dark — chapter paragraphs split into separately timestamped lines, chapter headings removed from this tab.

---

## 8. Build status

- **Slice one — done, verified by Sam using it.** Audio under 25 MB uploads, transcribes through Groq with timestamps on the file's clock, and Grasp writes its own title. Segments carry per-segment confidence; words carry timing and no confidence, which is what the provider gives.
- **Slice two — not started.** Browser audio extraction and compression, so size stops being the user's problem and video works at all.
- **Slice three — done, verified by Sam using it.** The transcript view opens; Grasp-generated chapters matched the recording; timestamps seek in both tabs; dark mode holds; the PDF flow still works.

Fixed 6 Nov: a finished source of either kind opens its own page (the reader for a PDF, the player for audio) instead of landing in the Library.
- **Slice four, part one — built, unverified by a person (6 Nov).** Summary of a recording: the transcript is cut into units of about two minutes and fed to the summary machinery unchanged; sections are stored and shown as time ranges ("4:00–6:00"), and tapping one plays the recording from there. No page number can reach the screen for a recording. Not in this part: quiz, flashcards, the section card with its own player, and the trim range scoping generation.
- **Slice four, part two — built, unverified by a person (6 Nov).** Quiz of a recording: the same units and adapter as the summary; each question is stored with the time range of the stretch it came from and shows the summary's time chip, which plays the recording from there. The scope is "The whole recording" and nothing else (chapters as scope are not ruled). No page number can reach the screen anywhere in the quiz path for a recording. Not in this part: flashcards.
- **Terminology (7 Nov).** The word for a source is chosen once by its kind (`lib/source-noun.ts`): audio, video or recording, never one for another. Uploaded files are audio or video; "recording" is what the Record tab will make. A short file offers the questions it can carry instead of refusing; the summary refuses to store prose that names a page, as the quiz does.
- **Slice four, part three — built, unverified by a person (7 Nov).** Flashcards of audio: each card stores the moment it came from (real times, no page) and shows the summary's time chip; the review loop and schedule are unchanged. A short file offers the cards it can carry. Needs `20261107131552_flashcards_time_citation.sql` applied before `generate-flashcards` is deployed.
- **A range scopes generation, part two (10 Nov).** Summary, quiz and flashcards generate from the picked part only (segments in or out, wholly inside give or take 1.5 s, never cut); the scope picker names the stretch; a changed range never resumes a run cut another way; the Chapters chip hugs its text. Migration `*_activity_scope.sql` BEFORE the three functions. See CLAUDE.md "Audio: a range scopes generation, trim part two".
- **The menu and the range, part one (10 Nov).** The dots open Select Part and Delete (Delete is the Library's, behind the same confirm, landing in the Library). Select Part puts two handles on the scrubber and a From/To row under the player; a range is remembered with the source (`sources.range_start_ms`/`range_end_ms`, migration `*_source_range.sql`) and is never hidden. It scopes nothing yet: **scoping generation is part two.** See CLAUDE.md "Audio: the player's menu, and choosing a range, part one".
- **Pinned player (9 Nov).** On an audio source the player and the Chapters/Transcripts tabs stay at the top of the pane and the lists scroll under them; the title scrolls away; rows scrolled to clear the pinned area. See CLAUDE.md "Audio: the player and the tabs are pinned".
- **Slice two, revised (9 Nov).** The ffmpeg fallback is OFF (a browser without WebCodecs is told so, before the file picker, blaming the browser); the second file is a 28 kbps WebM listening copy the browser makes (a two-hour file is about 26 MB), not the reader's original; and the Chapters tab updates itself while the work is going. No migration. See CLAUDE.md "Audio slice two, revised".
- **Slice two — built, unverified by a person (7 Nov).** Audio is squeezed in the browser (mono 16 kHz Opus in Ogg) and two files go up: the squeezed copy first, for transcription, then the original in the background, for the player. The size limit is gone; the limit is two hours. A source whose original never arrived works for everything except playback and says so, and offers the file again. Needs `20261107183313_audio_two_files.sql` applied before the app is deployed. Video is a later block.
- **Video — built, unverified by a person (10 Nov).** The video is never uploaded: it plays from the reader's own file; Grasp keeps the sound, a listening copy and one thumbnail. The picture sits above the pinned bar and tabs and scrolls away with the list. A later visit shows the thumbnail, the sound plays, and "Choose the file again" restores the picture with no upload. The two `Upload Video` / `Upload Audio` pills are not built (one picker takes both). Needs `20261110160709_source_thumbnail.sql` applied before the app is deployed. See CLAUDE.md, "Video".
- **Video, second pass (10 Nov).** The listening copy held the video (re-encoded); it is audio-only now and checked on every upload. The video player overlays its controls on the picture and pins with the tabs; audio keeps its bar. `Upload Video` / `Upload Audio` pills are built, each taking only its own kind. A chapters tab where the model found nothing to divide says so as a judgement, not a failure. The audio player no longer freezes when its copy arrives late. See CLAUDE.md, "Video, second pass".
- **The From/To row does not pin; "too short" is not a failure (11 Nov).** The player and the tabs pin, the range row scrolls away with the list, and the range stays obvious because its handles are on the pinned scrubber; a range no longer changes whether the player pins. The empty Chapters tab says three different things: asked and found nothing (a judgement), never asked because it is too short (a fact), asked and failed (the old wording). See CLAUDE.md.
- **Record, part one — built, unverified by a person (11 Nov).** The Record tab makes a recording in the browser (mic check with a live level, an optional "what is this about?" field that reaches Groq as its prompt, Pause, Stop and transcribe, a warning when the input is barely audible that never stops the recording). Nothing is sent until Stop. The recording is saved first, as made, and the save is confirmed before the screen says "saved"; it then takes the audio path. Leaving mid-recording is asked about (link, Back, closing the tab). Stop never asks anything: the leave prompt guards the reader leaving, not Grasp's own move to the saving screen. A microphone lost mid-recording keeps what was recorded and says so. The low-input warning also fires on a flat signal (a covered mic), and noise suppression and echo cancellation are on at capture. Part two (low-confidence lines marked) is not built. See CLAUDE.md, "Record, part one" and "Record, part one, after Sam's real recording".

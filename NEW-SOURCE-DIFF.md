# New source: the frames against the build

> **UPDATE 14 Nov 2026: Sam ruled on everything below and the build has changed.** Read the section "Status after the rulings" first; the rows after it record the differences AS THEY WERE on 13 Nov, and each row's status is in the table. Rows marked *frame to be corrected* are the divergences the build now carries on purpose, and Sam is updating those frames.

Written 13 Nov 2026. **Nothing was changed to produce this.** It is a record for Sam to rule on, row by row.

## How this was made, and what it does not cover

- **Reference:** the five Light Theme frames, read from Figma by node id with read-only queries (every text layer with its font, size and colour, and every frame's fill, stroke, radius and size), plus a screenshot of each to see layout. Nodes: `Document upload — file` `5590:13604`, `Document upload — paste text` `5596:15519`, `Video - upload` `393:5550`, `Audio - upload` `5597:15925`, `Record — before you start` `5965:8340`. All are 1440 x 1024.
- **Built:** read from `components/DocumentUpload.tsx`, `PasteText.tsx`, `Recorder.tsx`, `lib/upload.ts`, `lib/recording-copy.ts`, `app/(app)/upload/page.tsx` and the ramp in `app/type-ramp.css`. Also seen rendered on the style guide at 360 and 390.
- **Contrast figures** are computed (WCAG relative luminance) from the frames' own hex values.
- **Not compared:** Dark Mode, the mobile frames (`5742:3912` and the narrow variants), any state a frame does not draw (a file chosen, uploading, a refusal, a refused microphone), and pixel alignment (positions were measured, not diffed). The document is about **wording first, then layout and colour**.
- **The "Why it differs" column uses one of the four labels you asked for.** A row marked *no reason: drift* is a build that never matched, or stopped matching, with nothing on record explaining it. Where a ruling is named, it is the one in `CLAUDE.md`.


---

## Status after the rulings (14 Nov 2026)

| Item | Ruling | Status | The divergence the frame now carries |
|---|---|---|---|
| Supporting-text colour `#99a0ae` (2.63:1) | Move to `text/sub-600` (7.13:1) everywhere it does the job of supporting text; leave it where it marks something inactive | **Built, 19 product sites and 15 style-guide captions** (list in CLAUDE.md, "The supporting-text colour") | Every frame line drawn in `#99a0ae`: frame to be corrected |
| `Add text` orange | Dark like the rest; New source is the one orange button | **Built** (`Button` `primary`) | The paste frame's orange `Add text`, and the Document frame's orange `Browse files`: frame to be corrected |
| Tab bar | Build the frame's underline bar with icons, active label `orange/600` | **Built** (`UploadTabs`) | Active label and underline `#c83f04` (5.04:1) not `#fb7237` (2.78:1); **no chevron after each label** (not mentioned in the ruling; not built because it reads as a menu): frame to be corrected |
| Right-hand panel | Present, as drawn, with Quiz, Flashcards and Summary disabled, readable as "not yet" | **Built** (`UploadPanel`, from 1280px) | The frame's ask box, `Quick`, `Beta` and minimise `–` are not built (6 and 7 Oct); the line under the headline reads "Add a source first, then pick a tool." where the frame says "Pick a tool to generate from this source." (mine, flagged): frame to be corrected |
| Pane header | As drawn, minus Share | **Built** (`UploadPaneHeader`, from 1024px) | The frame's Share: removed 11 Nov |
| Type sizes | Follow the frames | **Built:** Document heading `cal-2xl` 28/32; supporting lines and the Record intro `body` 16/26 | none |
| Text file cap | 5MB (measured: 20MB peaked near 247MB of memory, very likely over the runtime's limit, so a big file would have crashed rather than been refused; 5MB peaks near 100MB) | **Built** (`MAX_TXT_BYTES`), and the box line now reads "PDF, DOCX or TXT. Up to 20MB, or 5MB for text." | The frame's "up to 50MB" |
| Audio and Video headings and "high-accuracy transcriptions" | The build is right; leave it | **Unchanged** | Both frames still say "Drag and drop your document"; the Video and Audio frames' supporting line promises a quality nothing measures: Sam will correct the frames |

**One thing the box line now says that was not ruled:** because the text guard fell to 5MB while Word stays at 20MB, "up to 20MB" was no longer true of text, so the line became "PDF, DOCX or TXT. Up to 20MB, or 5MB for text." (mine, flagged). A PDF is still allowed 50MB and the line still understates it; section 3 below is unchanged on that.

**Findings from the work that are not in the sections below:** (1) the tab bar's labels truncate at the style guide's 296px width and were found to need `flex-auto`, `min-w-0` and, below 420px, no icons, so the three labels fit a 360 phone; (2) the Word memory guard is independent of the byte guards, so the disabled-panel, header and tab work changed no upload behaviour.

---

### The headline findings (as they stood on 13 Nov)

1. **The Audio & video heading and supporting line are the two clearest frame errors.** Both the Video and Audio frames still read "Drag and drop your document", and both carry a line, "Capture every word with high-accuracy transcriptions for notes and reference.", that is neither about video nor true of anything Grasp measures. **Change the frames. The build is right.**
2. **The frames disagree with each other about the main button.** `Browse files` is orange with WHITE text in the Document frame (3.16:1) and orange with DARK text in the Video and Audio frames (5.93:1). The build is dark on all of them (the 7 Oct ruling) except `Add text`, which is orange with dark text. So the build is also inconsistent with itself. **Sam should pick one; recommendation below.**
3. **The tab bar is a different component.** The frames draw an underline tab bar with icons and an orange active label. The build draws a text-only segmented control. No ruling explains it, and the frame's orange label measures 2.78:1.
4. **Two things the frames draw around the screen are not built at all:** the right-hand panel (disabled welcome, which a 6 Oct ruling says should be there) and the pane header (`Untitled`, `New source`, `Share`).
5. **The build has two real drifts from frames that are right:** the desktop heading on the Document box is 24/28 where the frame is 28/32, and the supporting lines are 18/28 where the frames are 16/26.
6. **A defect found while measuring the byte cap (section 3):** the 20MB guard I set on text files on 13 Nov peaks at about **247MB** of memory. It should be about 5MB. Detail and numbers below.

---

## 1. Differences, frame by frame

### 1.0 What every one of the five frames shares (page chrome)

| Frame | What the frame shows | What is built | Why it differs | Recommend |
|---|---|---|---|---|
| All five | **Tab bar:** a full-width white bar (hairline `#f2f2f2` underneath) of three tabs, each with an icon (document, play-list, microphone), a chevron glyph after the label, and the active one in orange `#fb7237` with an orange underline. Labels `Document`, `Audio & video`, `Record` (Onest Medium 14). | A **segmented control**: a `bg/weak-50` track, radius 12, the active tab a white pill, text only, no icons, no chevrons, no underline. Same three labels. | *No reason: drift.* Nothing in `CLAUDE.md` rules on it; the segmented control was built first and never revisited. **Contrast:** the frame's active label is `#fb7237` on white = **2.78:1**, under the 4.5:1 text minimum. | **Change both.** Build the frame's shape (underline bar, icons from the existing set: `cloud-upload`, `play-list`, `mic-02`) but with the label in `text/strong-950` and orange kept to the icon and the underline. Change the frame's label colour to match. |
| All five | **The chevron after each tab label** (`arrow-right-s-line`). | Not built. | *The frame promises something that does not exist:* a chevron after a label reads as a menu that opens. Nothing opens. | **Change the frame.** Remove the chevrons. |
| All five | **Pane header:** the title `Untitled` (Onest Regular 16), an orange `New source` button, and `Share`. | Not built: `/upload` is the card alone. | `Share`: *a later ruling overrode the frame* (11 Nov 2026: removed, "he does not yet know what would be shared"). `New source` on the New source page is the page you are on. `Untitled` has no source to name yet. | **Change the frame.** Remove the whole header from the five New source frames. |
| All five | **Right-hand panel**, a `Document` / `Audio/Video` / `Record` header with a minimise `–`, the blob, `Good to see you. What should we work on?`, `Pick a tool to generate from this source.`, and three chips `Quiz`, `Flashcards`, `Summary`. | Not built on `/upload`. | A **6 Oct ruling says it should exist**: "The chips and the ask input are disabled until a source exists; after an upload they are live and the panel stays put until a tool is pressed." So this is *no reason: drift* from a ruling, not from a frame. (The minimise `–` is piece 9, unbuilt.) | **Change the build.** Show the panel disabled on `/upload`, header per the 7 Oct panel ruling (the source type on the welcome). Not urgent: nothing about the panel is useful before a source exists. |
| Video, Audio, Record | **Ask box** at the foot of the panel: `Ask anything about this source…` (Onest Light 16), a `Quick` control, a `Beta` badge (`#0d8df2`), a send button. The Document and Paste frames omit it. | Not built. | *A later ruling overrode the frame:* 6 Oct 2026 ("the ask input has only its send button… no Quick, no Beta badge, anywhere") and 7 Oct (the ask box is not built and is not rendered even inert). | **Change the frame.** Remove the ask box, `Quick` and `Beta` from the Video, Audio and Record frames so all five agree. |
| All five | Sidebar draws `Search` between `Home` and `Library`. | Not built. | *A later ruling overrode the frame:* 22 Sep 2026, "the Search item… is not built" until Sam says otherwise. | **Change the frame** (or rule that Search ships). Outside this screen; recorded because it is in every frame. |

### 1.1 Document upload — file

| Frame | What the frame shows | What is built | Why it differs | Recommend |
|---|---|---|---|---|
| Document upload — file | Heading **`Drag and drop your document`**, Cal Sans Regular **28/32**, centred. | Desktop: the same words in Cal Sans at **24/28** (`text-cal-xl`). Below 640px: **`Choose a document`** at 18/22. | The size is *no reason: drift* (the frame's step is `cal-2xl`, 28/32). The mobile words are *a later ruling overrode the frame* (24 Sep 2026: "There is no drag and drop on a phone, so promising it would be a lie"). | **Change the build** to `text-cal-2xl` on desktop. Keep the mobile words. |
| Document upload — file | Supporting line **`PDF, DOCX or TXT, up to 50MB.`**, Onest Regular 16/26, `#99a0ae`. | **`PDF, DOCX or TXT, up to 20MB.`** | A later ruling: 13 Nov 2026 (the cap ruling and the one-phrase copy). 50MB is true of a PDF only; see section 3 for the proposed line. | **See section 3.** |
| Document upload — file | The same line's **type**: 16/26 (`onest-regular-sm`, the `body` step). | **18/28** on desktop (`body-large`), 14/20 on a phone. | *No reason: drift.* The 25 Sep ramp re-transcription gave `body-large` 18/28; this line was already built with it and not corrected. | **Change the build** to `text-body` (16/26) on desktop. |
| Document upload — file | The same line's **colour**: `#99a0ae` (`text/soft-400`). | The same token, `text/soft-400`. They match. | **Accessibility:** `#99a0ae` on white is **2.63:1**, under the 4.5:1 minimum for 16px text. The 7 Oct standing rule says where the design looks wrong the *design* moves, and subtitle ink was moved to `text/sub-600` elsewhere (divergence #7). | **Change both** to `text/sub-600` (7.13:1). |
| Document upload — file | **`Browse files`**: orange `#fa5d19` with a lighter gradient overlay, **white** label, Onest Medium 14, 200 x 42, radius 12. | The `primary` button: `bg/strong-950` (dark) with `text/white-0`, Onest Medium 14, 200 x 42, radius 12, no gradient. | *A later ruling overrode the frame:* 7 Oct 2026 ("the action button is `bg/strong-950`… New source is the one orange button"). **Contrast:** white on `#fa5d19` is **3.16:1**. The gradient is the known unbuilt overlay. | **Change the frame** (dark, or orange with `text/on-primary`; see 1.6). |
| Document upload — file | Pills `Upload file` / `Paste text`: `bg/weak-50` track, 223 x 44, radius 10, active white radius 8, Onest Medium 14. | Same track, radius, and active treatment. | Match. | None. |
| Document upload — file | No icon above the heading on desktop. | None on desktop. On a phone a 36px tile with the `cloud-upload` icon above the heading. | The phone tile is *a later ruling overrode the frame* (24 Sep, mobile frame `5742:3912`). | None. |
| Document upload — file | Hidden layers: a text layer reading `Upload Audio` sits under the `Browse files` button. | Not applicable. | Frame debris from copying the audio frame. | **Change the frame:** delete the layer. |

### 1.2 Document upload — paste text

| Frame | What the frame shows | What is built | Why it differs | Recommend |
|---|---|---|---|---|
| Document upload — paste text | **The box:** white (`neutral/0`) with a 1px `#cacfd8` border, **650 x 495**, radius 12. | `bg/weak-50`, **no border**, 650 x 495, radius 12. | *A later ruling overrode the frame:* 7 Oct 2026 (field ground is `bg/weak-50`, no border) and Sam's 13 Nov ruling for this exact screen ("follow the ruling, not the frame; Sam will update the frame"). **Contrast:** the frame's border is 1.56:1 against white, so it was not a visible edge by the 3:1 measure either. | **Change the frame.** Already recorded 13 Nov. |
| Document upload — paste text | **Placeholder** `Paste or type your text here — notes, an article, a transcript.`, Onest Regular 16/26, `#525866`. | Same words (Sam's, verbatim), `text-body` 16/26, `text/sub-600` (`#525866`). | Match. | None. |
| Document upload — paste text | The placeholder sits about **59px from the box's left edge and 42px from the top**. | 24px left, 20px top. | *No reason: drift*, or a frame oddity: 59px of padding in a textarea is not a pattern anywhere else in the product. | **Change the frame** to 24 / 20. |
| Document upload — paste text | **`Add text`**: orange `#fa5d19` with gradient, **dark** label (Onest Medium 14), **235 x 47**, radius 12. | Orange `fill/primary` with `text/on-primary`, Onest Medium 14, **200 x 42** (`sm:w-50`, `h-10.5`). Disabled state on `bg/weak-50`. | Colour: matches the frame. Size: *no reason: drift*. (And see 1.6: the build's `Add text` is orange while its `Browse files` is dark.) | **Change the frame** to 200 x 42, the size `Browse files` is in the Document frame. |
| Document upload — paste text | **Nothing is drawn** for a too-short or too-long paste, or for the disabled `Add text`. | A line under the box: `That is too long to paste (the limit is about 100,000 characters). Upload it as a file instead.` / `That is too short for Grasp to work from. Add a few more sentences.` / `There are no words in that for Grasp to read.`; the button disabled until the text can be added. | *The frame promises something that does not exist* only by omission: it draws no refusal. Copy is mine and flagged (CLAUDE.md, 13 Nov). | **Change the frame:** add the three lines and the disabled button. |
| Document upload — paste text | Pills: `Paste text` active. | Same. | Match. | None. |

### 1.3 Video - upload (the `Upload Video` state)

| Frame | What the frame shows | What is built | Why it differs | Recommend |
|---|---|---|---|---|
| Video - upload | Heading **`Drag and drop your document`**. | **`Drag and drop your video file`** on desktop; **`Choose a video file`** below 640px. | *The frame is wrong.* A later ruling: AUDIO-VIDEO-UI.md ("heading reads the media type, not *document*") and the 10 Nov two-pill pass (CLAUDE.md, "Video, second pass", item 3). | **Change the frame.** |
| Video - upload | Supporting line **`Capture every word with high-accuracy transcriptions for notes and reference.`** (two lines, Onest 16/26, `#99a0ae`). | **`MP4, MOV or WEBM, up to two hours.`** (one line). | *The frame promises something that does not exist:* "high-accuracy" is a quality claim Grasp does not measure, "capture every word" is about audio and this is the video frame, and it omits what the reader needs on this screen: which formats, and the limit. The build's line is mine and flagged (10 Nov). | **Change the frame.** |
| Video - upload | Pills: `Upload Video` (active, first), `Upload Audio`; 261 x 44. | Same order and active state. | Match. | None. |
| Video - upload | **`Browse files`**: orange `#fa5d19`, **dark** label. | Dark `primary` button. | *A later ruling overrode the frame:* 7 Oct 2026. Here the frame's dark-on-orange passes (**5.93:1**), but it still disagrees with the Document frame (white on orange). | **See 1.6.** |
| Video - upload | The line's type and colour. | 18/28 and `text/soft-400`; the frame is 16/26 and `#99a0ae`. | As 1.1: *drift* in size, and **2.63:1** in colour. | **Change the build** to `text-body`; **change both** to `sub-600`. |
| Video - upload | Nothing about the video staying on the device. | Nothing on this screen either (it is said on the source page: `Your video stays on your device…`). | Not a difference. | None. |
| Video - upload | Built-only: a line under the button when this browser cannot open audio: `Grasp can't open audio in this browser. Try Chrome, Edge or Safari.`; refusals for a wrong-kind file (`That's an audio file. Use Upload Audio for it.`) and an unreadable one (`Grasp can't read this file. Try MP4, MOV, M4A, MP3 or WAV.`); the picker disabled in the first case. | | The frame draws none of them. Copy ruled (29 Oct, 9 Nov) or mine and flagged (10 Nov). | **Change the frame** to add the states, or leave them as built; no urgency. |

### 1.4 Audio - upload (the `Upload Audio` state)

| Frame | What the frame shows | What is built | Why it differs | Recommend |
|---|---|---|---|---|
| Audio - upload | Heading **`Drag and drop your document`**. | **`Drag and drop your audio file`**; **`Choose an audio file`** on a phone. | As 1.3: the frame is wrong. | **Change the frame.** |
| Audio - upload | Supporting line **`Capture every word with high-accuracy transcriptions for notes and reference.`** (identical to the Video frame). | **`MP3, M4A, WAV, FLAC or OGG, up to two hours.`** | *The frame promises something that does not exist* (see 1.3). It is also word-for-word the Video frame's line, so the two frames carry no copy of their own. | **Change the frame.** |
| Audio - upload | Pills: `Upload Audio` active, second. | Same. | Match. | None. |
| Audio - upload | `Browse files` orange, dark label; type and colour as the Video frame. | As 1.3. | As 1.3. | As 1.3. |

### 1.5 Record — before you start

| Frame | What the frame shows | What is built | Why it differs | Recommend |
|---|---|---|---|---|
| Record — before you start | Heading **`Before you start`**, Cal Sans 28/32. | Same words; `cal-2xl` (28/32) on desktop, `cal-md` on a phone. | Match. | None. |
| Record — before you start | Intro **`Two small things decide whether you get a usable transcript or a wasted hour.`**, Onest 16/26, `#99a0ae`, two lines. | Same words (Sam's, verbatim); `body-large` **18/28**, `text/sub-600`. | Size: *no reason: drift* (as 1.1). Colour: **accessibility**, `#99a0ae` on white is **2.63:1**; `sub-600` is 7.13:1. | **Change the build** to `text-body`; **change the frame** to `sub-600`. |
| Record — before you start | **A card** (`Setup`) around the two fields: white, 1px `#f2f2f2` border, radius 16, 560 x 317. | No card: the two fields sit in an open column 512 wide. | **Accessibility:** the border is **1.12:1** against white, which is no edge at all (the same reason the Library row's border was not built, 28 Sep). | **Change the frame.** Drop the border; the card then draws nothing. |
| Record — before you start | Label **`WHAT IS THIS ABOUT?`**, Onest Medium **11/15**, uppercase, `#99a0ae`. | Same words, `micro-label` **12/16** uppercase, `text/sub-600`, and a second word **`Optional`** at the right. | Size: *a later ruling overrode the frame* (25 Sep ramp: "micro-label staying at 12 is deliberate: 10px uppercase is unreadable on a phone in poor light"; 11 is not a step). Colour: **2.63:1** against 7.13:1. `Optional`: Sam's own ruling that the field is optional (11 Nov), the frame has no mark; mine and flagged. | **Change the frame** (12/16, `sub-600`, add `Optional`). |
| Record — before you start | **The field:** `bg/weak-50` with a 1px `#f2f2f2` border, 512 x 47, radius 12, containing **`Impact measurement — Week 3`** in **dark ink** at **14.5px**. | `bg/weak-50`, **no resting border** (2px orange on focus), 512 x 48, radius 12, 14/20; `Impact measurement — Week 3` shown as a **placeholder** in `text/soft-400`; the field starts empty. | Content: *a later ruling overrode the frame:* 11 Nov, Sam called the sample the field's **placeholder**; a pre-filled value would be sent to Groq as the real subject. Border: **1.03:1** on `#f5f5f5`. Size: 14.5 is not a ramp step (25 Sep). | **Change the frame:** show the empty state with the sample as placeholder; 14/20; no border. |
| Record — before you start | Help under the field: Sam's sentence (`A course or topic name. It teaches us…`), 13px, `#99a0ae`. | Same words verbatim, `small` 14/20, `text/sub-600`. | Size: 13 is not a ramp step. Colour: **2.63:1**. | **Change the frame.** |
| Record — before you start | Label **`MIC CHECK`**, 11/15 uppercase, `#99a0ae`. | Same, 12/16, `sub-600`. | As the first label. | **Change the frame.** |
| Record — before you start | **Meter row:** 512 x 58, `bg/weak-50`, radius 12; **30 bars** (3px wide, 3px apart, varied heights): the first 22 orange, the last 8 grey (`stroke/soft-200`); then an 8px green dot and **`We can hear you`** at 13 Medium. | A **live** meter: bars up to 4px wide that move with the real level, all orange, no grey "not reached" bars; an 8px dot (green when heard, grey otherwise) and **`We can hear you`** at 14 Medium; row 58 high, radius 12. | The drawn grey bars are a convention of a static picture (a meter has no "unreached" part until a level is set). Size: 13 not a step. The dot's grey states are mine (flagged 11 Nov). | **Change the frame** (a still of a live meter is fine as is; update the type), or **change the build** to draw unlit bars if Sam wants the look. Low priority. |
| Record — before you start | Help under the meter: `Say something now — the bars should move…`, 13px `#99a0ae`. | Same words verbatim, 14/20 `sub-600`. | As above. | **Change the frame.** |
| Record — before you start | **`Start recording`**: `#242424`, white label **16 Onest Medium**, a **microphone icon** to the left, **235 x 47**, radius 12, a white gradient. | `primary` (dark `bg/strong-950`), white label, **no icon**, `min-w` 234 x 48, radius 12, no gradient. Label set with `text-body` over the button's own `text-ui-label`: two text utilities on one element resolve by stylesheet order (the 7 Oct rule), so the label's weight and size are not guaranteed. | **Icon:** the microphone glyph (`mic-01`, node `5965:8564`) has not been exported and icons are never hand-drawn (CLAUDE.md, 11 Nov). Label: *no reason: drift.* Gradient: the known unbuilt overlay. | **Change the build:** export `mic-01` and add it; set the label with `text-onest-medium-sm` (16/24, 500) instead of overriding. |
| Record — before you start | Nothing drawn for a blocked, missing or busy microphone, or an unsupported browser. | Four states with titles, bodies and `Try again`, all mine (CLAUDE.md, 11 Nov); and the button disabled until the mic is heard. | The frame draws none. | **Change the frame** to add them, or leave. |

### 1.6 The one cross-frame question: which button is the main action on a New source screen?

| Where | The frame | The build |
|---|---|---|
| Document, `Browse files` | orange, **white** label (3.16:1) | dark |
| Video and Audio, `Browse files` | orange, **dark** label (5.93:1) | dark |
| Paste, `Add text` | orange, dark label (5.93:1) | **orange**, dark label |
| Record, `Start recording` | **dark** (`#242424`), white label (15.52:1) | dark |

Three frames draw the action orange and one dark; the build draws three dark and one orange. The 7 Oct standing rule says the design decides colour and "what is banned is differing on purpose and remembering why", and the 7 Oct ruling that followed set the action button to `bg/strong-950` with `New source` the one orange button. **Recommendation: dark everywhere** (`Browse files`, `Add text`, `Start recording`), because it is the standing ruling, it is the only treatment that clears contrast without a special ink, and it makes the build consistent with itself. That means **changing the three orange frames, and changing the build's `Add text`** from orange to the `primary` variant. If Sam would rather the upload buttons be orange, the build change is the other way (three buttons to orange with `text/on-primary`), and it should be a deliberate exception to the 7 Oct ruling, written down.

### 1.7 Frame housekeeping found on the way (frame-only fixes, no build impact)

- A hidden text layer `Upload Audio` sits under the primary button in the Document and Paste frames.
- The Video and Audio frames share their supporting line (and their wrong heading) word for word.
- The panel's `Search` and `Videos` chips are still drawn in layers that are hidden in these frames; the 6 Oct ruling removes them.
- `Untitled` in the pane header is drawn in `#525866` in two frames and `#0e121b` in the other three.

---

## 2. Built, with no frame to compare against

These are in the build because a frame left the state undrawn; each is flagged as mine in `CLAUDE.md`. None conflicts with a frame; they are where a frame update would add rows.

- Paste: three refusal lines, the disabled `Add text`.
- Document: `That file is over 20MB.` / `over 50MB.`, `That file type isn't supported. Try a PDF, DOCX or TXT file.`, and the seven file refusals after upload (too long, too short, no words, not a text file, not a Word file, older or protected Word file, Word file with no text, Word file too large).
- Audio and video: the unsupported-browser line, the wrong-kind lines, the unreadable-file line.
- Record: the four microphone states, the optional tag, `Waiting for your microphone…`, `We can't hear you yet`.

---

## 3. The box says "up to 20MB" and a PDF is allowed 50MB

**The question:** can one true number cover all three? The brief's hypothesis was that the character cap and the Word memory guard are what actually bite, so the byte limit might be nearly irrelevant for Word and text. **That is half right, and checking it found a defect.**

### What actually bites, by type

| Type | The real limit a reader meets | The byte guard today |
|---|---|---|
| PDF | Nothing but size: no character cap. Real PDFs are 594 to 760 characters a page, so a 470-page book is 357,091 characters. | 50MB (unchanged, verified) |
| DOCX | The **memory guard on the Word file's internal body** (2 MiB of `word/document.xml`, about 500,000 characters at ordinary markup, 240,000 at heavy markup), then the **1,000,000-character cap**. Bytes matter only because pictures inflate the file. | 20MB |
| TXT | The **1,000,000-character cap**. A million characters is at most about 4MB in any encoding. | 20MB (set 13 Nov) |

### Measured, on this machine (Deno 2.9.7)

The function's path was replayed: a Blob (the download), copied to an array buffer, then the real reader. **These are upper bounds:** the test builds each file in the same process, which leaves one to two copies of the file as garbage, so a real invocation should sit somewhat below. The runtime's own baseline is about 27MB (about 50MB once mammoth is loaded).

| Case | Peak resident memory | Result |
|---|---|---|
| Word, 20MB (one large picture) | 164MB | read |
| Word, 30MB | 216MB | read |
| Word, 50MB | 269MB | read |
| Text, 5MB | 102MB | refused (too long), after peaking |
| Text, 10MB | 156MB | refused |
| Text, **20MB** | **247MB** | refused |
| Text, 50MB | 533MB | refused |

For reference, an earlier measurement read a 47MB Word file with 142MB for mammoth alone, before the two copies the download makes.

**I could not confirm the edge runtime's memory limit from here.** My working assumption is 256MB, which is a recollection of Supabase's documented limit and not something I verified in this session; it needs confirming before anything below is relied on.

### Findings

1. **The text guard I set on 13 Nov (20MB) is too high.** A text file peaks at about 12 times its size (the decoded string, and `normaliseText`'s five chained copies of it), so 20MB peaks at 247MB and sits at the assumed limit, and a 50MB text would fail outright. A text file that large is refused for length anyway, but only after it has used the memory. The guard should track the character cap, not the Word one. **Recommend 5MB for text**: it is above any text under a million characters (at most about 4MB), and it peaks at about 100MB.
2. **Raising Word to 50MB is not safe to promise yet.** The measured 269MB upper bound is above the assumed limit, and the real figure is unknown without a run on the real edge runtime. 30MB (216MB upper bound) is plausible but also untested there. The Word memory guard itself is independent of file size, so this is only about pictures.
3. **The byte limit is nearly irrelevant for text and for most Word files, as the brief guessed.** Almost nobody has a 5MB text file or a 20MB Word file. The number matters for exactly one person: someone with a large PDF, who is currently told 20MB by the box and would not try a 30MB one.

### Proposal

- **The line: `PDF, DOCX or TXT, up to 50MB.`** One plain phrase, the frame's own wording, and it is true in the only way a reader can test it: nobody is ever refused a text or Word file for being between 5MB and 50MB who was not going to be refused anyway, because a text that size is over the character cap, and a Word file that size is either mostly pictures (see below) or over the memory guard.
- **That is only true after two changes, and neither should be made without Sam's say:**
  1. **Text guard 20MB to 5MB** (a correctness fix; no reader loses anything).
  2. **Word guard 20MB to 50MB, after one real test on the Supabase edge runtime** with a 50MB Word file (mostly one picture) and a 5MB text file, reading the function's memory. If the edge runtime cannot hold it, the honest line is `PDF, DOCX or TXT, up to 30MB.` or `up to 20MB.` with the PDF's extra room simply unadvertised.
- **Until that test, leave the line at `up to 20MB`** and fix finding 1 on its own, because it is a defect and costs nobody anything.
- **Is raising the byte cap for all three safe?** Not as asked. **Text: no, lower it.** **Word: not yet; unproven above 20MB on the real runtime.** **PDF: already 50MB and verified.** The only safe single number today is the one on the box.
- A second option for Sam, if the unit is the problem rather than the number: drop bytes from the line for text and Word and say `PDF, DOCX or TXT.` with the 50MB PDF limit named only when met. It is true, shorter, and removes the whole question, at the cost of no longer telling a reader a number up front.

---

## 4. Summary of recommendations

**Change the frames:** Video and Audio headings and supporting lines; the Browse files, Add text colours (per 1.6); the paste box border and padding and `Add text` size; the Record card border, label, field, help and meter type; the contrast of every `#99a0ae` line; remove the pane header, `Share`, the tab chevrons, the ask box, `Quick`, `Beta`; add the paste refusal lines and `Optional`.

**Change the build:** the desktop Document heading to `cal-2xl`; the three supporting lines and the Record intro from 18/28 to `body` 16/26 and to `sub-600`; the `Start recording` label step, and add the `mic-01` icon once exported; the `Add text` button to the `primary` variant (if dark wins); build the disabled right-hand panel on `/upload`; the tab bar to an underline bar with icons.

**Change both:** the tab bar (icons and underline, dark labels), the `#99a0ae` supporting-line colour.

**Fix on its own, regardless of the above:** the text-file byte guard (20MB to 5MB), found while measuring.

**Sam's rulings needed:** the main-button colour (1.6); whether the tab bar goes to the underline design; whether the byte line waits for the edge-runtime test.

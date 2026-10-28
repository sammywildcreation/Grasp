# Audio and video: plan (28 Oct 2026)

**Status (28 Oct 2026): all nine rulings are answered (section 7) and slice one is built. Where an earlier section below disagrees with section 7, section 7 wins; the plan is kept as it was written so the reasoning stays readable.**

Already decided (Sam): Groq `whisper-large-v3-turbo` on the free tier; time-range citations ("00:30 - 00:50") for time-based sources, same chip component with one branch on source type, **not in this pass**; sources are never numbered (file name while work runs, then Grasp writes a title of six words or fewer from what was actually said, file name stays if the audio gives nothing); the right-hand panel is source-agnostic and is not rebuilt.

---

## 1. What Groq says (read 28 Oct 2026)

### 1a. Accepted file types

Source: https://console.groq.com/docs/speech-to-text

- Supported file types: "flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm".
- **Video containers are accepted directly**: `mp4`, `webm` and `mpeg` are in the list. The audio is read out of them.
- "Only the first track will be transcribed for files with multiple audio tracks."
- Groq downsamples everything to 16 kHz mono. It recommends `wav` for lowest latency and FLAC for small lossless files.
- Minimum length 0.01 s; **minimum billed 10 s per request**.
- `response_format=verbose_json` is required for `timestamp_granularities[]` of `segment` and/or `word`. Segments carry `avg_logprob`, `compression_ratio`, `no_speech_prob`. **Words carry start and end and no confidence.**
- The docs themselves recommend chunking long audio with overlap and merging.

Not on the list: `mov`, `mkv`, `avi`, `wma`, `aac` (bare), `opus` (bare, outside ogg/webm). A phone `.mov` is a real case in Lagos and is not accepted.

### 1b. Maximum upload size, free vs paid

Same page: "25 MB (free tier), 100MB (dev tier)" for the maximum file size. Direct attachment is capped at 25 MB; larger files go by the `url` parameter, but the stated per-file cap by tier still reads 25 / 100 MB. **I could not find a statement that `url` lifts the free-tier 25 MB cap, so this plan assumes it does not.**

Arithmetic that drives the design: 16 kHz mono 16-bit WAV is 32 KB/s, so **25 MB is about 13 minutes of WAV**. Compressed (Opus/MP3 at speech bitrates) is 10 to 20 times more minutes per 25 MB. A one-hour lecture is far over the cap in WAV and far under it in compressed audio.

### 1c. Free-tier transcription limits, and what happens at the limit

Source: https://console.groq.com/docs/rate-limits

For `whisper-large-v3-turbo` the page lists: **20 RPM, 2K RPD, 7.2K ASH (audio seconds per hour), 28.8K ASD (audio seconds per day)**. That is 2 audio-hours per hour and **8 audio-hours per day**.

**Caveat, stated plainly:** the page has one table and does not label it free. It says the limits shown are "the base limits for the Developer plan", and gives no separate free-plan Whisper table. Third-party comparisons attribute the same numbers to the free plan, and the 25 MB free / 100 MB dev split above is on Groq's own page. So the numbers are very probably right for free, but **Groq's page does not say so**. The page also says exact limits for an organisation are on the limits page in account settings. **Sam should read that page once in the real account and confirm the four numbers before they are built against.**

**The limits are per organisation, not per user.** One Grasp Groq key means 8 audio-hours a day shared by every Grasp user together. One person with a long recording can spend everyone's day. This changes the "paused" design (section 5): the pause is global.

On hitting a limit (https://console.groq.com/docs/errors, rate-limits page): HTTP **429**, body `{"error": {"message", "type"}}`, and a **`retry-after` header (seconds), sent only on 429**. `x-ratelimit-*` headers exist but refer to RPD and tokens, not audio seconds, so **they cannot tell us how much audio quota is left**; the first sign is the 429. 413 is "request body is too large". Groq does not say when the daily window resets (rolling or fixed), so the plan trusts `retry-after` and never computes a reset time itself.

---

## 2. How the code works today (read from CLAUDE.md, HANDOFF.md and the files)

### 2a. generate-summary's long-running pattern, in my words

1. **The request answers 202 at once** and the work continues in `EdgeRuntime.waitUntil`. The browser never waits on it.
2. **The claim.** Before any work, one conditional `update ... returning` on the `activities` row decides who owns the run. If a row was touched inside the last four minutes (`RUNNING_WINDOW_MS` in `_shared/claim.ts`, the only place the number is written) the request gets 409 `already_running` and attaches to the run instead. A first-ever request that loses the insert gets `23505` and the same answer. A refused request writes nothing and calls nothing.
3. **A run row** (`generation_runs`) is written after the claim and now mandatory: if it cannot be written the start fails with a 500 and the claim is released, so nothing runs untracked.
4. **Heartbeat.** Before each unit of work the worker writes `activities.phase` / `phase_pages`, which bumps `updated_at`. That is what stops a busy run looking stalled to the UI (the UI calls a row stalled after the same four minutes).
5. **Liveness (the 27 Oct fix).** `isLive` means "the activity's `run_id` is still mine and the status is still processing". It is asked **before and after every model call** (through one wrapper, `ask()`), before a handover, and the finishing and failure writes are conditional on `run_id` (compare-and-set). So when a stalled run is claimed over and the old worker wakes later, its reply is thrown away and its writes land on zero rows. Before the fix the old worker kept appending and the summary doubled from 12 to 24 sections.
6. **Time budget and handover.** After `BUDGET_MS` (90 s) the worker hands the rest to a fresh invocation of itself (`selfInvoke`) carrying the cursor and its current batch size, because one Edge Function invocation cannot run a long job.
7. **Results are written as they validate**, so a failure keeps what exists and a retry resumes from the gap.

This is the shape a transcription job needs: it is long, it is paid per call, it can be double-claimed, and it must survive a worker dying. I would reuse it unchanged in shape (claim, run row, heartbeat, `isLive` around every Groq call, handover), not invent a second pattern.

### 2b. How a source is stored today, and what the document pipeline writes

- `sources` row (`kind` already allows `document, audio, video, recording, link`; `storage_path`, `mime_type`, `size_bytes`, `duration_ms` and `subject_hint` columns **already exist**; `status` is `pending | processing | ready | failed`, plus `error_code`, `error_message`, `page_count`, `outline`).
- `createUpload` (server action) inserts the row as `pending`, makes a signed upload URL, and the **browser uploads straight to Storage** (`sources/{user_id}/{source_id}/original.pdf`), because serverless bodies cap near 4.5 MB.
- `startExtraction` invokes `extract-document`. It answers 202, sets `processing`, downloads the file with the service client, runs `unpdf`, **replaces `source_pages` (source_id, page, text)**, writes `page_count` and `outline`, and ends `ready` or `failed` (`download_failed`, `no_text_layer`, `extract_failed`). The client watches the row over Realtime (`useWatchedRow`).
- The schema already has a **`transcripts` table** keyed to the source (provider, language, full_text, `segments` jsonb of `{id, text, start_ms, end_ms, words:[{t, start_ms, conf}]}`, chapters, `edited`). Nothing writes it. RLS follows the source. Cascade delete is already in place, so the locked "deleting a source deletes everything" holds for it.
- The storage migration already anticipates `audio.m4a` beside `original.{ext}`.

**What audio and video need beyond a document:**
- A way to get audio small enough for Groq (section 3).
- A **chunk ledger**: which time ranges exist, which are transcribed, so a 40-minute job resumes at chunk N after a pause, a handover or a dead worker. Proposed `transcript_chunks(source_id, idx, start_ms, end_ms, status, words jsonb)`; the stitched result is written to `transcripts` at the end. (New table: RLS in the same migration, in the Realtime publication if the UI watches it.)
- A **paused** state that is not `failed` (section 5). The `sources.status` check does not allow it today.
- `duration_ms` filled in from the file.
- A **transcription worker** (new Edge Function, same pattern as 2a) and a **title step** (section 6).
- A way for the generators to read a transcript. I did **not** read how `generate-*` build their chunks in this pass beyond CLAUDE.md, which says chunks come from `source_pages` and never span a page. A transcript has no pages. This is the same design problem as the time-range citation and belongs to the later piece, but it is the first thing that piece must settle: do not fake pages out of a transcript.

### 2c. Does anything in the upload path assume a document? Yes, in six places

1. `lib/upload.ts`: `ACCEPTED_MIME_TYPES` is `application/pdf` only, and `MAX_UPLOAD_BYTES` is 50 MB (a video is routinely larger; an audio hour is not).
2. `createUpload` in `app/(app)/actions.ts`: rejects non-PDF with "Only PDF is supported so far.", checks 50 MB, **hard-codes `kind: "document"`** and the storage path **`original.pdf`**.
3. `startExtraction` only knows `extract-document`.
4. `components/DocumentUpload.tsx`: `accept="application/pdf"`, its own 50 MB check, copy about documents, and it routes to `/sources/{id}` when `ready`.
5. `app/(app)/upload/page.tsx`: "Documents only for now"; the Audio & video and Record tabs render disabled "Not available yet".
6. The source page (`app/(app)/sources/[id]/page.tsx`) selects `page_count`, reads `source_pages`, builds the topic list from `page_count`, and the reader (`SourceBody`, page chips, index, page jump, search) is page-shaped. `sourceKind` is already passed down and `lib/source-format.ts` already maps `audio`/`video`/`recording`/`link` to card kinds, so the Library and Home cards are ready.

The right panel (history, tools) is source-agnostic, as decided. The reader is not: a transcript needs its own reading view (timestamps instead of pages). That is a piece of its own and is **not** assumed free.

---

## 3. How a file gets from the browser to Groq and back: three options

Constraint that decides things: **Groq's cap is 25 MB per file on free**, and Grasp's users are on mobile data in Lagos (CLAUDE.md latency rule: optimise browser-to-server round trips, never server-to-database). Bytes over the browser's link are the expensive resource.

### Possible on Deno Edge Functions? Plainly

- **Calling Groq from a function: yes.** It is a `fetch` with multipart form data, the same as the Claude calls.
- **Running ffmpeg (or any native binary) in a Deno Edge Function: no.** There is no way to ship or spawn a native binary there. An ffmpeg compiled to WebAssembly can be loaded in principle, but I would not rely on it: it needs the whole input in memory and a lot of CPU, and Supabase Edge Functions have tight memory and CPU limits (from my knowledge, roughly 256 MB memory and 2 s CPU per request, with a wall-clock cap; **I did not re-verify these numbers in this pass, so check the Supabase limits page before anything depends on them**). An hour of video does not fit that.
- Splitting a file **without decoding it** is possible for some formats (MP3 frames, WAV bytes) and not for others (MP4/M4A need their index and cannot be cut by bytes). That is why Option C is narrow.

### Option A: extract and compress the audio in the browser, upload small chunks (RULED, with C as its fast path)

The browser decodes the file's audio (WebCodecs / Web Audio, or ffmpeg.wasm as a fallback), downmixes to 16 kHz mono, cuts it into chunks at quiet points, encodes each chunk compactly, and uploads the chunks (not the original video) to Storage. A new transcription Edge Function reads the chunk ledger and sends one chunk at a time to Groq with the claim/liveness pattern.

- **For:** a 1 GB video becomes tens of MB of audio over the slow link; every chunk is under 25 MB by construction; no new server infrastructure; chunk boundaries are chosen where we can see the audio (silence), and the exact sample offset of every chunk is known to us, which makes timestamp stitching exact; works for `.mov` and anything the browser can decode.
- **Against:** it runs on the user's phone: CPU, battery, and memory for long files (decoding a whole 2 h file at once can exhaust a phone, so it must decode in streaming slices); browser codec support differs (Safari vs Chrome, WebCodecs availability, an `.mkv` the browser cannot decode at all, which needs an honest "this file type cannot be read here" message and no invented fallback); if the tab is closed mid-extraction the upload is partial (needs resume by chunk); a decode-and-encode step before anything starts makes the first minute feel slow (must show real progress, not a spinner).
- Encoding choice (WAV vs FLAC vs Opus/MP3) is an open sub-question to be settled by a small spike on a real phone: WAV is trivial and 13 minutes per 25 MB, so chunks of about 10 minutes (about 19 MB) work with no encoder at all but cost more bytes over the slow link; compressed is the opposite.

### Option B: upload the original, extract on a server

The browser uploads the original (as the document path does), and something server-side extracts and chunks the audio.

- **Not on Deno Edge Functions** (above). It needs an **external worker with a real ffmpeg** (a small container service or a Vercel function bundling an ffmpeg binary). That is new infrastructure, a new secret and deploy path, a new failure surface, and **none of it can run in the repo's verify**.
- **For:** works for every format regardless of the phone; the user can close the tab after the upload; the original is kept (the locked "raw audio saved before transcription" rule, for free).
- **Against:** the whole video crosses the slow link (a 600 MB lecture video on mobile data is the failure this project's latency rule exists to prevent); one more moving part to run and pay for; Storage space for originals.

### Option C: send the original to Groq as it is (narrow)

Groq accepts `mp4`/`webm`/`mpeg` directly. For a file already under 25 MB (a short voice note, a small mp3/m4a), skip extraction: upload it, have the function pass it to Groq.

- **For:** zero extraction code, no browser decoding, simplest path, and it is exactly the "voice note" case.
- **Against:** it cannot handle the cases that matter most (a lecture, a recorded hour, any video), because of the 25 MB cap; **it cannot split**: compressed containers like m4a/mp4 cannot be cut by bytes, so anything over the cap is simply refused. It is a fast path inside A, not an alternative to it.

### Where Recording fits (later, noted now)

A recording made in the app (locked: transcribe on stop, raw audio saved first) is produced by `MediaRecorder` in the browser, so it is already audio the browser holds, and it can be chunked by the same code as Option A. That is a point in favour of A: the chunking and upload code is written once for uploads and recordings.

---

## 4. Long files: splitting and stitching so a boundary never lands mid-word

### Splitting (browser, Option A)

- Target chunks of about **10 minutes**. Choose each cut as the **quietest 300 ms** in a window of about ±30 s around the target (cheap energy scan on the decoded samples). A cut in silence means the word the speaker is saying is not cut in half in the audio either.
- **Overlap of about 5 s** between neighbours (each chunk starts 5 s before the previous one ended). Overlap is for stitching, not for accuracy: it guarantees every word near a cut is heard whole by at least one chunk even if the silence search found nothing good (continuous speech, music).
- Each chunk records `start_ms` as an **exact sample offset from the start of the file**. All stitching is arithmetic on these offsets; nothing is guessed from the audio again.

### Transcribing

Request `verbose_json` with **`word` and `segment`** granularities. Add the chunk's `start_ms` to every word and segment time to put them on the file's clock.

### Stitching (server, at the end, or incrementally per chunk)

For neighbours A and B with overlap zone [Z0, Z1] (in file time):
1. Take A's words whose start lies in the zone and B's words whose start lies in the zone.
2. Find the **seam**: the longest silent gap between two consecutive words (in A's timeline) inside the zone, preferably one where both A and B have the same neighbouring words (a text match on the words either side). If A and B disagree and nothing matches, use the largest gap in the zone by A.
3. **Keep A's words that end at or before the seam, and B's words that start at or after it.** Whole words only, so **the seam is by construction between two words, never inside one**: no word is ever cut, only kept or dropped whole.
4. Segments: rebuild from the kept words (break on sentence-final punctuation or a pause over about a second) instead of trying to merge two engines' segmentations; the original segment `avg_logprob` is kept per chunk segment for the confidence question below.
5. Check, in code and in a test, that the stitched word list has **non-decreasing start times, no repeated sequence at a seam, and every word of the zone present on exactly one side**.

### Low-confidence words: a locked decision that Groq cannot fully serve

CLAUDE.md locks "low-confidence words marked". **Groq gives per-word timing but no per-word confidence** (only per-segment `avg_logprob` / `no_speech_prob`). The `transcripts.segments[].words[].conf` column in the schema was designed for AssemblyAI (the stack list says AssemblyAI, which returns per-word confidence). Choosing Groq therefore changes what "marked" can mean: segment-level only (a whole line flagged), not individual words. **RULING NEEDED**: accept segment-level marking, or keep AssemblyAI in the plan for this one feature. I will not fake word-level confidence.

---

## 5. When the free-tier limit is hit: paused, will resume, not an error

What the user must see: **"Transcription is paused and will continue by itself"** (exact copy is Sam's; none exists and I will not invent it), with the file name still showing, progress kept ("part 3 of 6 done"), no red, no Try again.

Mechanism:
- **A 429 is classified by `retry-after`.** Short (seconds, the per-minute limit): wait inside the worker budget and retry that same chunk. Long (an hour or a day, i.e. ASH or ASD): stop calling Groq, **write `paused_until = now + retry-after`** and end the worker cleanly. A threshold for "short" is a build-time number to be set by reading real 429s; none is assumed.
- **State.** `sources.status` has no value for this and must not be reused as `failed`. Proposed: a new status `paused` (check constraint change) plus `paused_until` and `pause_reason` columns, or a column on a separate transcription-job row. **RULING NEEDED** on which, because it touches the source-status check that the Library, upload watcher and source page all read.
- **Global, because the limit is the organisation's** (section 1c): the first 429 sets a **global** pause (one small row, e.g. `provider_pause(provider, paused_until)`) that every new job checks before calling Groq. Otherwise each user's job burns its own requests against a wall.
- **Resume needs something that wakes up on its own.** Nothing in the repo does that today: the generators only run when a person asks. A paused job needs a **scheduler** (Supabase's `pg_cron` calling the function, or a scheduled function) that, every few minutes, starts any source whose `paused_until` has passed. That is new infrastructure, small but real, and it is the one thing a "will resume" promise cannot be made without. Without it the copy would be a lie, so I would not ship the paused screen without it.
- **Fairness (RULING NEEDED, product):** 8 audio-hours a day for everyone. Should a single file be capped (for example 2 hours), should a user have a daily share, or is first-come first-served acceptable for now with no users? This is a product question; I have not assumed an answer.
- **The user sees the truth about time.** "Will continue" with the real `paused_until` shown ("around 09:00 tomorrow") when the pause is long, because a promise of "soon" over a daily limit is false.
- **Progress is never lost.** The chunk ledger holds finished chunks; resuming starts at the next unfinished chunk, and the liveness/claim pattern prevents a double-claimed worker from transcribing a chunk twice (which would also double-spend the day's audio seconds, the same defect as the seven summaries).

---

## 6. The title

After the transcript is complete, one small Claude call writes a title of **six words or fewer from what was actually said**, then `sources.title` is updated. Rules:
- The six-word limit and "not empty" are **checked in code**, not trusted to the prompt.
- If the transcript is empty, near-empty, or the model returns nothing usable, **the file name stays** (never a guessed title, same principle as "honestly empty beats unreliably filled").
- The update is conditional on the title still being the original file-derived one, so nothing overwrites a later change.
- No numbering anywhere; no "Untitled 3".
- It runs after the transcript is saved, so a title failure never costs the transcript.

---

## 7. The nine rulings (Sam, 28 Oct 2026)

1. **Option A, with C as its fast path.** Audio is compressed, not WAV. The encoder is a later spike; Groq will not take bare Opus, so it must sit in ogg or webm.
2. **Confidence is per segment (lines).** Groq stays, AssemblyAI does not come back for this. CLAUDE.md's locked line now says "low-confidence lines".
3. **Groq's numbers are confirmed on Sam's own account:** 20 RPM, 2K RPD, 7.2K ASH, 28.8K ASD. Eight audio-hours a day, shared across the whole account.
4. **State on the existing `transcripts` row**, not a new `sources.status` value and not a job table. Checked against the real schema first: it holds with one migration (`20261028175617_transcription_job_state.sql`), because the row had no state and its two content columns were NOT NULL. Section 5's "new status" option is therefore not taken.
5. **No scheduler.** A long 429 stops the run cleanly, keeps its progress, and the reader restarts it: resume is a button. Section 5's `pg_cron` and global pause row are not built. Revisit when there are users.
6. **No fairness caps; recorded in CLAUDE.md as a launch blocker, not a build task.**
7. **The original video is kept on the server** (the design's video screens need a picture to play). Later shape: extract audio, start transcribing at once, upload the original in the background behind it. Slice one does not need it and does not design it out.
8. **Files cap at 2 hours of audio.** The byte cap for the original video is proposed when the video slice gets there.
9. **An undecodable file says "Grasp can't read this file / Try MP4, MOV, M4A, MP3 or WAV."** Not in slice one.

### Slice one: what is built

One small audio file (MP3, M4A, WAV, FLAC or OGG, under 25 MB), end to end. No chunking, no browser extraction, no stitching, no new screens. `transcribe-source` reuses generate-summary's pattern (claim, mandatory run row, heartbeat, `isLive` around every call, conditional finishing writes), calls Groq once, writes the transcript, fills `duration_ms`, writes a six-words-or-fewer title in code-enforced form, and pauses cleanly on a long 429 with Sam's exact copy and the real time. The full account, with what is proved and what is not, is in CLAUDE.md, "Audio and video: the nine rulings, and slice one".

## 8. Not in this pass, and not to be assumed done

Time-range citations and the chip branch; the transcript reading view and editing; the Record tab and mic check; link sources; how the generators read a transcript (section 2b); copy for paused, undecodable-file and quota states; `CLAUDE.md` changes (the stack line naming AssemblyAI, the new decision list). The glue test harness would need extending to cover the new function, the same way it was for the other four.

## 9. Risks that no plan removes

- The browser extraction step has never been run on a handset, and nothing in this project has been verified on one yet.
- Groq's accuracy on accented English, Nigerian English and mixed-language speech is unmeasured here; the subject-hint "what is this about?" field exists for exactly this and Groq's `prompt` parameter is the place to carry it, but I have not tested what it does to the result.
- The free tier is a shared pool with no SLA; the product's honest answer to "it is paused" is the section 5 design, not a guarantee.

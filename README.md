# Grasp

Grasp is a study workspace. You bring a PDF, a Word or text file, pasted text, an audio or video file, a live recording, or a web link. It gives back a summary, a quiz and flashcards. Each one shows the page or the moment in your source that it came from.

Built and designed by Samuel Balogun, Lagos.

Live at [graspapp.vercel.app](https://graspapp.vercel.app).

## Design

The design came first. It is 226 screens in Figma, 113 per theme, light and dark, drawn before the code was written. The file covers sign-in, the dashboard, the reader, the summary, quiz and flashcard flows, audio and video, recording, settings, and a 390px mobile set.

The one-page landing was designed in Figma too: "Grasp — One-page landing v4", my own edit of v3, which was v2 with two reviewers' proposals applied. The seven hero card drawings were exported from that frame. The page is light only, deliberately, while the product ships light and dark: one theme for one page. [LANDING.md](LANDING.md) has the detail.

Some of the decisions that shaped the build:

- **The Library reads as history, not folders.** There are no collections and no "N sources" cards. Opening a file shows everything made from it, and only the latest summary, quiz and flashcards are kept. The dashboard once drew a "Recent" block beside "Library". It was the same list under two names, so it was removed from every dashboard frame.
- **The type ramp comes from Figma, not from measuring frames.** The first ramp was transcribed by hand and had sizes that are not steps in the file. The code now generates its 79 text styles straight from Figma's own (`npm run gen:type-ramp`), and every disagreement was settled in Figma's favour.
- **Text on the orange button is dark.** White on the brand orange measures 3.16:1, which fails for body-size text. The button label uses a dark ink at 5.93:1, and supporting text moved from a 2.63:1 grey to one at 7.13:1.
- **Cal Sans headings are weight 600 on the landing page and 400 in the product.** Figma has a single cut of Cal Sans, and it is heavier than this font file's 400. The frame's headline measures 865px, which the file gives at 849 for weight 500 and 876 for 600, so the landing page uses 600 and the product's screens keep the ramp's 400.

<!-- Screenshots go here: three images from docs/screenshots/. -->

## How citations work

The model never writes a location.

Before generation, the source is cut into chunks and each chunk gets an identifier. The model is shown the chunks and answers with an identifier. The app's own code looks the identifier up and attaches the location it already knows:

- PDFs: the page the chunk was cut from.
- Audio, video and recordings: a two-minute window of the transcript, stored as a start and end time.
- Pasted text, Word and text files, and links: a numbered Part.

An identifier the app does not recognise is rejected, so the model cannot cite a place that does not exist. A wrong page is not caught afterwards. It cannot be produced.

## What works today

All seven source types have been used end to end by the author and work: PDF, Word and text files, pasted text, audio, video, live recording and web links. So have the summary, the quiz, flashcards with spaced-repetition review, and extraction of a 454-page book. Sign-up uses an email code. I have also used the landing page on my own phone, and it works with nothing missing.

`/` is the landing page for a signed-out visitor, and a signed-in one goes straight to Home. It is live, and it carries a recorded walkthrough of the real app in six chapters. It has also been seen in Chrome at eleven widths from 360 to 1440. The six photographs on it were generated with Figma's image tool, and the people in them are not real.

Not established, and not claimed:

- Playback of the listening copy (WebM) in Safari and Firefox.
- A million-character ingest on the real Edge runtime.
- Real PostgREST behaviour. The scenario tests below run against an emulator of it.

Mobile is responsive web, designed at 390px with 360px as the floor. Sign-in, Home, Settings and the navigation drawer have been used on a real phone. Using the source page on a real phone found problems with the summary sheet, the New source button and the text-selection menu. Those were fixed, and the fixes were checked in Chrome at 360 and 390 but not again on a phone.

`CLAUDE.md` records, for every feature, what a person has verified and what is still unproved.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, on Vercel (region `lhr1`) |
| Data | Supabase: Postgres with row-level security on every table, Auth, Storage, Realtime |
| Background work | Supabase Edge Functions, written in TypeScript for Deno |
| Transcription | Groq, `whisper-large-v3-turbo` |
| Generation | Anthropic, `claude-sonnet-5` by default. A function secret, `GENERATION_MODEL`, overrides it. |

The browser talks to the Next.js app and, for uploads and live status, directly to Supabase. Long jobs run in Edge Functions that answer immediately and keep working. The UI watches the job's database row.

The eight Edge Functions are `extract-document`, `ingest-text`, `ingest-link`, `transcribe-source`, `generate-summary`, `generate-quiz`, `generate-flashcards` and `delete-account`.

## Problems worth looking at

**Two seconds of CPU.** An Edge Function worker gets 2 seconds of CPU, and the limit is not configurable. A dense 454-page book needs about 7. `extract-document` therefore works in batches. A request is answered with 202 and the work continues under `EdgeRuntime.waitUntil`. A batch reads pages until a time budget runs out, stages their text items in a table, moves a cursor on the source row, and invokes the function again for the next batch. The claim is one conditional update. Every later write is conditional on a run id, so a worker that was claimed over writes nothing. The cursor write doubles as the heartbeat the UI reads. A batch that dies is repeated harmlessly, and a source that stalls can resume from its cursor. A 454-page book extracts in about ten seconds across nine batches.

**Audio is compressed in the browser.** Before upload, the browser decodes the file with WebCodecs (through Mediabunny) and re-encodes it as mono, 16 kHz Opus. A two-hour recording comes out at about 20 MB, which fits the transcription provider's size limit and is small enough for mobile data. The longest accepted file is two hours.

**Video is never uploaded.** Grasp uploads the compressed sound, a listening copy of the sound, and one thumbnail. The video file stays on the user's machine and plays from there through a local `blob:` URL. On a later visit the user chooses the file again to watch it. The browser check opens the uploaded copies and asserts they contain no video track.

**Bad PDF outlines.** Some PDFs have bookmarks that all point at one page, or at pages with no text. The Index would show every chapter and open none of them. The outline is judged at extraction and again at read time, so sources already stored are fixed without re-uploading. A degenerate outline is rejected and the Index falls back to headings found in the text. An entry whose page has nothing to open is drawn as plain text, not a button. Among inferred headings, a title that appears three or more times is dropped, because it is a repeated label and not a section.

## Generation checks

Quiz questions and flashcards carry a check beyond the identifier. Each carries one to three quoted sentences, and the code confirms every quote appears word for word in the chunk it cites. A question that fails is retried once, then dropped, and the quiz is marked partial instead of passing off a short one as complete.

Audio, video and text sources reuse the same generators as PDFs. Their units are mapped to times or Parts at the database boundary, so the PDF path did not change when they were added.

## Testing

`npm run test:glue` runs the scenario tests in `supabase/functions/_testing`. They run the real, unmodified `index.ts` of each Edge Function under Deno. The only things faked are HTTP: Anthropic and Groq are scripted, and Supabase's REST API is a small emulator over PGlite loaded with the real migrations, so triggers, constraints and row-level security are real. The emulator has its own tests, so a bug in it cannot pass as a bug in a function.

`npm run mutate:glue` is the gate on those tests. It copies the functions aside, breaks one thing in one function, runs the scenarios, and requires a red result. It exits 1 if any mutant survives, and it treats a mutant whose target text has disappeared as a failure to investigate.

What the gate does not cover:

- It covers seven of the eight functions. `delete-account` has scenario tests but is not in the mutation runner.
- It targets the function entry points and a few shared modules. The Next.js app code has unit tests (`npm test`) but no mutation gate in this repo.
- It does not prove real PostgREST, the real models, or the Edge runtime. It proves the code against emulations of them.

## Getting started

You need Node 24. The function checks and glue tests also need [Deno](https://deno.com).

```bash
git clone https://github.com/sammywildcreation/Grasp
cd Grasp
npm install
cp .env.local.example .env.local
```

Fill `.env.local` from your own Supabase project's API settings, then:

```bash
npm run dev
```

The Supabase project needs the migrations applied, the Edge Functions deployed, and a few Auth settings and function secrets. All of it is listed in [`supabase/README.md`](supabase/README.md).

Before committing:

```bash
npm run verify
```

This runs the server-action check, the unit tests, the Deno type check of the functions, the glue tests, `tsc`, `eslint` and a production build.

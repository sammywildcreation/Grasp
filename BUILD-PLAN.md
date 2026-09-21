# Grasp — build plan

The design is finished. This is the plan for turning the part of it that matters
into a working product, in an order where each step produces something you can
actually open.

Read `CLAUDE.md` first — it holds the product decisions this plan assumes.

---

## 1. What ships, and what waits

You have 113 screens per theme. Building all of them is how a first build dies.
Four flows make Grasp a product; everything else makes it a nicer product later.

**Ships**

| # | Flow | Done when |
|---|------|-----------|
| 1 | Bring in a source | A PDF, an MP3, an MP4 or a pasted link becomes a source row with its text or transcript extracted (a linked video plays embedded; see Phase 7) |
| 2 | Record and transcribe | You can record in the browser, stop, and get an editable transcript with low-confidence words marked |
| 3 | Generate | Summary, quiz and flashcards come back from any source, each citing a page or a timestamp |
| 4 | Library and history | Library lists your sources; opening one shows every activity made from it; deleting it takes them with it |

**Waits** — designed, not urgent: read aloud, share sheet, settings and
subscription pages, the eight interaction states, the full empty-state set,
account management beyond signup and login, dark mode beyond token correctness,
and every responsive breakpoint below desktop.

**Does not exist yet, do not invent**: pricing, mobile.

The temptation will be to build a screen because it is already designed and it
would only take an hour. Ten of those hours is a fortnight you did not spend on
transcription working properly.

---

## 2. Stack, and what it costs

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16**, App Router, TypeScript | Current LTS line (16.3.5, Sept 2026). Server Components keep API keys off the client without a separate backend. |
| Styling | **Tailwind**, design tokens mapped into the theme | Your tokens already exist. Map them once, then never write a hex again. |
| Database, auth, storage | **Supabase** | Postgres you can actually query, auth with OTP built in, and file storage — one service instead of three. Row Level Security means the multi-tenant rules live in the database, not in code you have to remember to write. |
| Transcription | **AssemblyAI**, async API | Async matches your decision to transcribe on stop, and it is cheap: **$0.21/hour**. Critically, it returns **per-word confidence scores**, which is the only way to build the low-confidence marking you designed. Deepgram is comparable on accuracy; this one wins on the feature you need. |
| Generation | **Claude** | Summary, quiz, flashcards from long source text. |
| Hosting | **Vercel** | Zero-config for Next.js. |

**Running cost, honestly:**

- Supabase free tier is 500 MB database, **1 GB file storage**, and it **pauses a
  project after a week of inactivity**. 1 GB is roughly fifty audio files. You
  will outgrow it during testing, not after launch. Pro is **$25/month** for 8 GB
  database and 100 GB storage.
- AssemblyAI at $0.21/hour: a hundred hours of lectures costs **$21**.
- Vercel Hobby is free but **not licensed for commercial use** — Pro is $20/month
  the moment Grasp is a business.
- Claude generation: cents per source, but it is per generation, and "regenerate"
  is a button users press.

Budget roughly **$45–50/month** once it is real, before any scale. Say that number
out loud to yourself now rather than discovering it in month three.

---

## 3. Data model

The whole product hangs off one idea: a **source** has **activities**, and only
the latest activity of each kind survives. Put that rule in the database as a
constraint and it can never drift.

```sql
-- A thing the user brought in.
create table sources (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  kind           text not null check (kind in
                   ('document','audio','video','recording','link')),
  title          text not null,
  original_name  text,
  storage_path   text,           -- null for links
  source_url     text,           -- links only
  mime_type      text,
  size_bytes     bigint,
  duration_ms    integer,        -- audio, video, recording
  page_count     integer,        -- documents
  subject_hint   text,           -- the "what is this about?" field
  status         text not null default 'pending' check (status in
                   ('pending','processing','ready','failed')),
  error_code     text,
  error_message  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Extracted text for documents, keyed to pages.
create table source_pages (
  source_id  uuid not null references sources on delete cascade,
  page       integer not null,
  text       text not null,
  primary key (source_id, page)
);

-- Transcripts for anything with audio.
create table transcripts (
  source_id       uuid primary key references sources on delete cascade,
  provider        text not null,
  provider_job_id text,
  language        text,
  full_text       text not null,
  segments        jsonb not null,   -- see note below
  chapters        jsonb,            -- [{title, start_ms, end_ms}]
  edited          boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- One row per (source, kind). The unique constraint IS the
-- "only the latest of each kind is kept" rule.
create table activities (
  id           uuid primary key default gen_random_uuid(),
  source_id    uuid not null references sources on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  kind         text not null check (kind in ('summary','quiz','flashcards')),
  status       text not null default 'pending' check (status in
                 ('pending','processing','ready','failed')),
  model        text,
  prompt_version text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (source_id, kind)
);

create table summaries (
  activity_id uuid primary key references activities on delete cascade,
  overview    text not null,
  sections    jsonb not null    -- [{heading, body, cite}]
);

create table quiz_questions (
  id               uuid primary key default gen_random_uuid(),
  activity_id      uuid not null references activities on delete cascade,
  position         integer not null,
  stem             text not null,
  options          jsonb not null,   -- [{id, text}]
  correct_option   text not null,
  explanation      text not null,
  cite             jsonb not null,   -- {page: 1} or {start_ms: 123000}
  unique (activity_id, position)
);

create table quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       integer
);

create table quiz_answers (
  attempt_id   uuid not null references quiz_attempts on delete cascade,
  question_id  uuid not null references quiz_questions on delete cascade,
  chosen       text not null,
  correct      boolean not null,
  answered_at  timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table flashcards (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities on delete cascade,
  position    integer not null,
  front       text not null,
  back        text not null,
  cite        jsonb not null
);

-- Spaced repetition state. SM-2 lite is plenty.
create table flashcard_reviews (
  card_id          uuid primary key references flashcards on delete cascade,
  user_id          uuid not null references auth.users on delete cascade,
  ease             numeric not null default 2.5,
  interval_days    integer not null default 0,
  due_on           date    not null default current_date,
  lapses           integer not null default 0,
  last_reviewed_at timestamptz
);
```

**Two things worth noticing.**

The `unique (source_id, kind)` constraint means "regenerate the quiz" is an upsert,
not a decision you have to remember to make in application code. It is impossible
to end up with two quizzes on one source.

Every child table cascades from `sources`. Deleting a source deletes its pages, its
transcript, its activities, and through those its questions, cards and review
history — in one statement, enforced by Postgres. That is your "deleting a source
deletes the quiz" decision, made structural.

**On `segments`:** store the transcript as an array of
`{id, text, start_ms, end_ms, words:[{t, start_ms, conf}]}`. Segments, not a flat
word list, because the transcript is editable and editing breaks word-level
alignment. When a user edits a segment you rewrite its `text`, keep its timing,
and drop its `words` (the confidence marks were about the machine's output, and
once a human has fixed the line there is nothing left to warn about). Timestamps
survive; word-level confidence is only ever shown on untouched segments.

**RLS**: every table gets a policy in the same migration that creates it. Sources
filter on `user_id`; children filter through their parent. Write it once, at the
start, or you will be retrofitting it under pressure later.

**Storage layout**: `sources/{user_id}/{source_id}/original.{ext}`, plus
`audio.m4a` alongside it where the original needed converting for transcription.

---

## 4. How a source becomes a summary

```
client → signed upload URL → Supabase Storage
       → insert sources row (status: pending)
       → background job picks it up
          ├ document : extract text per page        → source_pages
          ├ audio/video : normalise → AssemblyAI    → transcripts
          ├ recording  : save raw audio FIRST, then as above
          └ link       : resolve, preview, then as above
       → status: ready
       → UI updates over Supabase Realtime, chapter by chapter
```

Three rules for this pipeline:

**Upload straight to Storage with a signed URL.** Do not route file bytes through
a Next.js route handler — serverless request bodies are capped around 4.5 MB and
your users have 50 MB lecture recordings on mobile data.

**Never run transcription or generation inside a request handler.** They take
minutes; request handlers take seconds. Use Supabase Edge Functions, write status
to the row, and let the UI subscribe over Realtime. This is also what makes the
chapter-by-chapter reveal possible instead of a spinner.

**Save the raw recording before you transcribe it.** You designed it this way for
a reason. A failed transcription should cost a retry, not an hour of someone's
lecture.

### Citations are the hard part, and they are the whole product

Slide 8 of your deck says every answer shows its working. If a page number is ever
wrong, the argument collapses — a confident wrong answer with a source is worse
than no answer.

So do not let the model write page numbers. Chunk the source text with explicit
chunk IDs, pass it to Claude with the IDs attached, require it to return the chunk
ID it used for each question or card, and map that ID back to a page or timestamp
**in your own code**. A model asked for a page number will produce a
plausible-looking one. A model asked which chunk it used can be checked.

Then check it: reject any generated item whose chunk ID does not exist. Log the
rejection rate. If it climbs, the prompt is wrong and you want to know before your
users do.

---

## 5. Build order

Each phase ends with something that runs. Do not start a phase before the previous
one is openable in a browser.

**Phase 0 — The design system in code**
Repo, Next.js 16, Tailwind with every token mapped in light and dark, then the
components: buttons, inputs, cards, chips, the sidebar, the three-panel layout,
source cards, empty and loading states. No data, no backend, no screens.
*Done when:* a single page shows every component in both themes and they all match
the Figma Style Guide.

This is the one part of "build the interface first" that is entirely correct. Every
screen after this gets fast, and it plays to what you are best at.

**Phase 1 — Foundation**
Supabase project, migrations with RLS for every table, auth including the OTP step,
and the app shell: sidebar with Home and Library, the account row at the bottom.
*Done when:* you can sign up with OTP, log in, and see an empty dashboard.

**Phase 2 — One source, all the way through**
Document upload only. Signed upload, text extraction per page, the source row, the
processing states, and the summary generated with real page citations.
*Done when:* you upload a PDF and read a summary whose page references are correct
when you check them by hand. Check ten of them by hand.

This is the phase that proves the product. Everything after it is repetition.

**Phase 3 — The other two outputs**
Quiz and flashcards off the same source text and the same citation machinery. Quiz
attempts and scoring. SM-2 review scheduling for cards.
*Done when:* you can take a quiz, get it wrong, and see the page it came from.

**Phase 4 — Library and history**
The Library page, the dashboard recent-files snippet with Show More, the per-file
history page, the back button from a viewed activity, and the delete cascade.
*Done when:* deleting a source removes its quiz, and the history page shows exactly
one activity of each kind.

The schema enforced these rules from Phase 1. This phase is just their interface.

**Phase 5 — Audio and video**
Upload MP3, MP4, MOV, WAV. Normalise, transcribe through AssemblyAI, store
segments, build the transcript view with low-confidence marking and editing. Then
the same three outputs, citing timestamps instead of pages.
*Done when:* you upload a lecture recording and get a quiz that cites the minute.

**Phase 6 — Recording**
The full flow you designed: subject field, mic check, live level meter, low-input
warning, raw audio saved on stop, then Phase 4's pipeline.
*Done when:* you record a class on your own laptop and get a usable transcript.

**Phase 7 — Links**
Pasted URL, resolved and previewed before it is added.

Two kinds, and they are not the same job:

- **A web page** — article, course page, documentation. Fetch it, extract the
  readable text, treat it exactly like a document. Clean, supported, and this is
  most links. Build this one.
- **A video** — embed it with the host's own player and let it play inside Grasp.
  Nothing is fetched, converted or stored. Generation from it depends on getting
  the transcript, which section 6 explains is the unsolved part. Ship playback
  first and decide about generation separately.

There is no download, for either kind.

---

## 6. The parts that will actually hurt

**Linked videos.** Playing one is solved: embed the host's player, which is the
thing YouTube actively wants — the creator gets the view and the ads run. Nothing
is downloaded, so there is no terms problem and no storage cost.

Reading one is not solved. The summary needs the words, and the player only gives
you the picture. YouTube's caption download works **only for videos you own** — no
API key, OAuth scope or service account gets around it. Every other route is
scraping, whether you do it yourself or pay a service to do it for you. Competitors
do exactly this; that tells you the risk is commercially tolerated, not that it is
permitted. The realistic failure mode is not a lawsuit, it is the feature breaking
when YouTube changes something, or your server IPs getting blocked.

So: build web-page links, build video playback, and treat generation-from-video as
a separate decision made later with a clear head. Until then a linked video is
playable and honestly marked as not yet readable.

**Browser recording.** `MediaRecorder` produces different containers in different
browsers, and Safari has always been the awkward one. Test on Safari early, not at
the end.

**Serverless timeouts.** A one-hour recording takes real minutes to transcribe.
Edge Functions and background jobs, status in the database, Realtime to the UI —
never a hanging request.

**Storage cost.** Audio is heavy. 1 GB of free storage is about fifty files.
Decide early whether you keep original audio forever or delete it after
transcription — that is a product decision about whether someone can replay their
own lecture, and it belongs to you, not to the infrastructure.

**Dark mode.** The three token traps in `CLAUDE.md` will each look fine in light
mode. Build a page in dark at least once per phase rather than saving it all up.

---

## 7. First session in Claude Code

```bash
npx create-next-app@latest grasp --typescript --tailwind --app
cd grasp
git init && git add -A && git commit -m "Initial commit"
# drop CLAUDE.md and BUILD-PLAN.md in the root, commit them
claude
```

Then open with something like:

> Read CLAUDE.md and BUILD-PLAN.md. We are starting Phase 0 — the design system
> only, no backend and no screens yet. Map every token from the Figma Style Guide
> into Tailwind for light and dark, then build the component library. Open the
> Figma file and work from the frames, not from my description. Ask me before you
> guess at anything.

Connect the Figma MCP server to Claude Code the same way it is connected here, so
it can open the frames instead of working from your description of them.

One habit worth keeping from the start: when a decision gets made in a session,
put it in `CLAUDE.md` before the session ends. That file is the only thing that
carries today's thinking into next month's session.

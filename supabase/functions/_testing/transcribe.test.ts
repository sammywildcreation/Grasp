/**
 * transcribe-source under test: the REAL `transcribe-source/index.ts`, unmodified, through the same harness as the other
 * four functions. Groq is a scripted fake at the fetch boundary (`world.groq`); nothing here reaches the real service.
 *
 * What is NOT proved: the real Groq's reply shape (the page documents the segment fields and is silent on the top-level
 * shape), real 429 behaviour, and the edge runtime. The first real transcription is the proof of the first.
 *
 * The liveness tests deliberately make a run stop being live in DIFFERENT ways (a status flip, a run_id flip, an
 * injected flip just before one write), because a guard behind a guard is untested by construction (CLAUDE.md): a run_id
 * flip alone would be caught by the conditional write behind the `isLive` check, and the check itself would go unproved.
 *
 * Proof that these would notice a broken index.ts: `npm run mutate:glue`.
 */
import assert from "node:assert/strict";
import { bootDb, call, callRaw, goodTranscript, seedAudio, seedDocument, settle, until, userToken, USER_A, USER_B, seedUser, type ClaudeReply, type World } from "./harness.ts";
import { support } from "./support.ts";
import { MAX_AUDIO_BYTES, GROQ_MODEL } from "../_shared/transcription.ts";

const db = await bootDb();
const { scenario, one, n } = support(db);
const FN = "transcribe-source" as const;
const PATH = `${USER_A}/audio/original.m4a`;
const AUDIO = new Uint8Array(2048).fill(7);

type Tr = {
  status: string; phase: string | null; error_code: string | null; error_message: string | null; run_id: string | null;
  paused_until: Date | null; full_text: string; segments: Array<Record<string, unknown>>; language: string | null;
  provider: string; model: string | null; updated_at: Date;
};
const tr = (sid: string) => one<Tr>(`select * from public.transcripts where source_id = $1`, [sid]);
const src = (sid: string) =>
  one<{ status: string; title: string; duration_ms: number | null; error_code: string | null; error_message: string | null }>(
    `select status, title, duration_ms, error_code, error_message from public.sources where id = $1`, [sid]);
const runs = () => db.query<{ id: string; kind: string; model: string; prompt_version: string; error_code: string | null; items_returned: number; duration_ms: number | null }>(
  `select * from public.generation_runs order by created_at, id`).then((r) => r.rows);

async function fresh(w: World, over: Parameters<typeof seedAudio>[2] = {}) {
  const sid = await seedAudio(db, USER_A, over);
  if (over.storagePath !== null) w.files.set(`sources/${over.storagePath ?? PATH}`, AUDIO);
  return sid;
}
const begin = async (w: World, sid: string, as: string | null = USER_A) => {
  const r = await call(w, FN, { sourceId: sid }, as);
  assert.equal(r.status, 202, JSON.stringify(r.json));
  return r;
};
async function started(w: World, sid: string) {
  await begin(w, sid);
  await settle();
}
const title = (w: World, text: string) => { w.claude = () => ({ text }); };
/** Stops the run being live by status alone: the run id still matches, so only an `isLive` check can notice. */
const flipStatus = (sid: string) => db.query(`update public.transcripts set status = 'failed' where source_id = $1`, [sid]);
/** Claims the row over, as a second request would: another run id, still processing. */
const claimOver = async (sid: string) => {
  // A real run row, because run_id is a foreign key: a second request's run, as it would have written it.
  const run = await db.query<{ id: string }>(
    `insert into public.generation_runs (user_id, source_id, kind, model, prompt_version)
     select user_id, id, 'transcription', 'whisper-large-v3-turbo', 'other' from public.sources where id = $1 returning id`, [sid]);
  await db.query(`update public.transcripts set run_id = $2 where source_id = $1`, [sid, run.rows[0].id]);
};

/* -------------------------------------------------------------------------------------------- the request */

scenario("transcribe: a missing Authorization header is 401, and nothing is touched", async ({ w }) => {
  const sid = await fresh(w);
  const r = await call(w, FN, { sourceId: sid }, null);
  assert.equal(r.status, 401);
  assert.equal(w.groqCalls.length, 0);
  assert.equal(await n(`select 1 from public.transcripts`), 0);
  assert.equal((await src(sid)).status, "pending");
});

scenario("transcribe: a body that is not JSON is 400, a missing sourceId is 400, a preflight is answered", async ({ w }) => {
  const bad = await callRaw(w, FN, "not json", { Authorization: `Bearer ${userToken(USER_A)}` });
  assert.equal(bad.status, 400);
  assert.equal((await call(w, FN, {})).json.error, "Missing sourceId");
  assert.equal((await callRaw(w, FN, "", {}, "OPTIONS")).status, 200);
});

scenario("transcribe: someone else's source is 404 through row-level security and is left alone", async ({ w }) => {
  const sid = await fresh(w);
  await seedUser(db, USER_B);
  const r = await call(w, FN, { sourceId: sid }, USER_B);
  assert.equal(r.status, 404);
  assert.equal((await src(sid)).status, "pending", "not flipped to processing by a stranger");
  assert.equal(await n(`select 1 from public.transcripts`), 0);
  assert.equal(w.groqCalls.length, 0);
});

scenario("transcribe: only audio is transcribed, only with a file, and not again once it is ready", async ({ w }) => {
  const doc = await seedDocument(db, USER_A, { kind: "document" });
  const a = await call(w, FN, { sourceId: doc });
  assert.equal(a.status, 400);
  assert.equal(a.json.error, "transcribe-source does not handle document");

  const none = await seedAudio(db, USER_A, { storagePath: null });
  const b = await call(w, FN, { sourceId: none });
  assert.equal(b.status, 400);
  assert.equal(b.json.error, "Source has no file");

  const done = await fresh(w, { status: "ready" });
  const c = await call(w, FN, { sourceId: done });
  assert.equal(c.status, 409);
  assert.equal(c.json.error, "Source is already transcribed");
  assert.equal(w.groqCalls.length, 0);
  assert.equal(await n(`select 1 from public.transcripts`), 0, "nothing was claimed by any refusal");
});

scenario("transcribe: a file over Groq's cap is refused before anything is claimed or sent", async ({ w }) => {
  const sid = await fresh(w, { size: MAX_AUDIO_BYTES + 1 });
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 400);
  assert.equal(r.json.error, "file_too_large");
  assert.equal(await n(`select 1 from public.transcripts`), 0);
  assert.equal(w.groqCalls.length, 0);
});

/* ---------------------------------------------------------------------------------------------- the happy path */

scenario("transcribe: one small file goes to Groq and comes back as a saved transcript, a duration and a ready source", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  const r = await begin(w, sid);
  assert.equal(r.json.status, "processing");
  await settle();

  assert.equal(w.groqCalls.length, 1);
  const g = w.groqCalls[0];
  assert.equal(g.model, GROQ_MODEL);
  assert.equal(g.model, "whisper-large-v3-turbo");
  assert.equal(g.responseFormat, "verbose_json");
  assert.deepEqual(g.granularities, ["segment", "word"]);
  assert.equal(g.filename, "audio.m4a", "the extension is what Groq reads the format from");
  assert.equal(g.bytes, AUDIO.length);
  assert.equal(g.authorization, "Bearer gsk-test");
  assert.equal(g.prompt, null, "no subject hint, no prompt");

  const t = await tr(sid);
  assert.equal(t.status, "ready");
  assert.equal(t.phase, null);
  assert.equal(t.provider, "groq");
  assert.equal(t.model, GROQ_MODEL);
  assert.equal(t.language, "en");
  assert.ok(t.full_text.startsWith("Today we look at"), "the text is saved, trimmed");
  assert.equal(t.segments.length, 3);
  assert.deepEqual(
    t.segments.map((s) => [s.start_ms, s.end_ms]),
    [[0, 6200], [6200, 9800], [9800, 12000]],
    "times are milliseconds",
  );
  assert.equal(t.segments[0].avg_logprob, -0.12, "confidence is kept per segment");
  assert.equal(t.segments[0].no_speech_prob, 0.01);
  assert.equal(t.segments[0].compression_ratio, 1.4);
  assert.deepEqual((t.segments[1].words as Array<{ t: string }>).map((x) => x.t), ["First,"], "each word lands in the segment it began in");

  const s = await src(sid);
  assert.equal(s.status, "ready");
  assert.equal(s.duration_ms, 42_500, "duration_ms is filled from the reply");
  assert.equal(s.error_code, null);

  const rs = await runs();
  assert.equal(rs.length, 1);
  assert.equal(rs[0].kind, "transcription");
  assert.equal(rs[0].model, GROQ_MODEL);
  assert.equal(rs[0].items_returned, 3);
  assert.equal(rs[0].error_code, null);
  assert.equal(t.run_id, rs[0].id, "the transcript row points at its run");
});

scenario("transcribe: the subject hint is sent as Groq's prompt, and only when there is one", async ({ w }) => {
  const sid = await fresh(w, { subjectHint: "A talk about Theory of Change, Kigali and ImpactHub" });
  await started(w, sid);
  assert.equal(w.groqCalls[0].prompt, "A talk about Theory of Change, Kigali and ImpactHub");

  const blank = await fresh(w, { subjectHint: "   ", storagePath: `${USER_A}/b/original.mp3` });
  await started(w, blank);
  assert.equal(w.groqCalls[1].prompt, null);
  assert.equal(w.groqCalls[1].filename, "audio.mp3");
});

scenario("transcribe: while Groq works the source and transcript are processing, the phase says so, and the run is linked", async ({ w, hold }) => {
  const sid = await fresh(w);
  const g = hold();
  w.groq = async () => { await g.opened; return { status: 200, body: goodTranscript() }; };
  await begin(w, sid);
  await until(() => w.groqCalls.length === 1, "groq reached");
  const t = await tr(sid);
  assert.equal(t.status, "processing");
  assert.equal(t.phase, "transcribing", "the heartbeat write: also what stops a busy run looking stalled");
  assert.equal((await src(sid)).status, "processing");
  assert.ok(t.run_id, "the run row is linked before the work");
  g.open();
});

/* --------------------------------------------------------------------------------------------------- the title */

scenario("transcribe: the title is written from what was said and swapped in, after the transcript is saved", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "  \"Measuring social impact.\"\n");
  await started(w, sid);
  assert.equal((await src(sid)).title, "Measuring social impact", "quotes and the full stop are stripped");
  assert.equal(w.claudeCalls.length, 1);
  assert.ok(w.claudeCalls[0].user.includes("Today we look at"), "written from the transcript");
  assert.equal(w.claudeCalls[0].maxTokens, 1000);
  // Transcript first, title second: the write that saves the text happens before the model is asked.
  const saveAt = w.writes.findIndex((x) => x.table === "transcripts" && x.body.includes("full_text"));
  const titleAt = w.writes.findIndex((x) => x.table === "sources" && x.body.includes('"title"'));
  assert.ok(saveAt >= 0 && titleAt > saveAt);
  assert.equal(w.writes[saveAt].modelCallsSoFar, 0, "saved before the title model call");
  assert.equal((await tr(sid)).status, "ready");
});

scenario("transcribe: a title that breaks a rule is rejected, never trimmed, and the file name stays", async ({ w }) => {
  for (const [i, bad] of ["One two three four five six seven", "NONE", "none.", "Untitled recording", "{}", "", "x".repeat(81)].entries()) {
    const path = `${USER_A}/t${i}/original.m4a`;
    const sid = await fresh(w, { storagePath: path, title: `file-${i}` });
    title(w, bad);
    await started(w, sid);
    assert.equal((await src(sid)).title, `file-${i}`, `kept for ${JSON.stringify(bad)}`);
    assert.equal((await src(sid)).status, "ready");
    assert.equal((await tr(sid)).status, "ready", "a title that is refused never costs the transcript");
  }
});

scenario("transcribe: six words is the limit, and is allowed", async ({ w }) => {
  const sid = await fresh(w, { title: "interview-2" });
  title(w, "How impact investors measure real change");
  await started(w, sid);
  assert.equal((await src(sid)).title, "How impact investors measure real change");
});

scenario("transcribe: a failing title call keeps the file name and keeps the transcript", async ({ w }) => {
  const sid = await fresh(w);
  w.claude = () => ({ status: 500, body: "overloaded" });
  await started(w, sid);
  const t = await tr(sid);
  assert.equal(t.status, "ready");
  assert.ok(t.full_text.length > 0 && t.segments.length === 3, "the transcript is whole");
  assert.equal((await src(sid)).title, "interview-2");
  assert.equal((await src(sid)).status, "ready");
});

scenario("transcribe: a truncated title reply is dropped, not shown half-written", async ({ w }) => {
  const sid = await fresh(w);
  w.claude = () => ({ text: "Measuring social", stop: "max_tokens" });
  await started(w, sid);
  assert.equal((await src(sid)).title, "interview-2");
});

scenario("transcribe: a transcript too short to be about anything is not titled, and costs no model call", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 200, body: goodTranscript({ text: "Hello, testing one two three.", segments: [{ id: 0, start: 0, end: 3, text: " Hello, testing one two three." }], words: [] }) });
  title(w, "A title that must not be used");
  await started(w, sid);
  assert.equal(w.claudeCalls.length, 0);
  assert.equal((await src(sid)).title, "interview-2");
  assert.equal((await src(sid)).status, "ready");
});

scenario("transcribe: no Anthropic key means no title and no failure", async ({ w }) => {
  const sid = await fresh(w);
  await started(w, sid);
  assert.equal(w.claudeCalls.length, 0);
  assert.equal((await src(sid)).title, "interview-2");
  assert.equal((await src(sid)).status, "ready");
}, { ANTHROPIC_API_KEY: undefined });

scenario("transcribe: a title is only ever swapped in over the file-derived one, never over a name someone set", async ({ w, hold }) => {
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  const g = hold();
  w.groq = async () => { await g.opened; return { status: 200, body: goodTranscript() }; };
  await begin(w, sid);
  await until(() => w.groqCalls.length === 1, "groq reached");
  await db.query(`update public.sources set title = 'My own name' where id = $1`, [sid]);
  g.open();
  await settle();
  assert.equal((await src(sid)).title, "My own name");
  assert.equal((await src(sid)).status, "ready");
});

/* ---------------------------------------------------------------------------------------------------- the 429 */

scenario("transcribe: a short limit is waited out inside the run, and the work finishes", async ({ w }) => {
  const sid = await fresh(w);
  let calls = 0;
  w.groq = () => (++calls === 1 ? { status: 429, headers: { "retry-after": "0" } } : { status: 200, body: goodTranscript() });
  await started(w, sid);
  assert.equal(w.groqCalls.length, 2);
  assert.equal((await tr(sid)).status, "ready");
  assert.equal(await n(`select 1 from public.generation_runs`), 1, "a wait is not a second run");
});

scenario("transcribe: a limit that keeps saying wait is not waited out for ever: after two waits it pauses", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 429, headers: { "retry-after": "0" } });
  await started(w, sid);
  assert.equal(w.groqCalls.length, 3, "the first try and two waits");
  assert.equal((await tr(sid)).status, "paused");
});

scenario("transcribe: a long limit stops cleanly, keeps its place and says when, without touching the source", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 429, headers: { "retry-after": "7200" }, body: { error: { message: "limit", type: "tokens" } } });
  const before = Date.now();
  await started(w, sid);
  assert.equal(w.groqCalls.length, 1, "a long limit is not retried");
  const t = await tr(sid);
  assert.equal(t.status, "paused");
  assert.equal(t.error_code, "rate_limited");
  assert.equal(t.phase, null);
  assert.ok(t.paused_until, "the time to come back is stored");
  const waitMs = t.paused_until!.getTime() - before;
  assert.ok(waitMs > 7_190_000 && waitMs < 7_210_000, `paused_until is now + retry-after (${waitMs}ms)`);
  assert.equal(t.full_text, "", "nothing half-written");
  assert.equal((await src(sid)).status, "processing", "a pause is the transcript's state, not a new source status");
  assert.equal((await src(sid)).error_code, null);
  assert.equal((await runs())[0].error_code, "rate_limited");
});

scenario("transcribe: a limit just past the short ceiling is a long one", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 429, headers: { "retry-after": "31" } });
  await started(w, sid);
  assert.equal(w.groqCalls.length, 1);
  assert.equal((await tr(sid)).status, "paused");
});

scenario("transcribe: a limit with no readable retry-after pauses for a minute rather than inventing a failure", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 429 });
  const before = Date.now();
  await started(w, sid);
  const t = await tr(sid);
  assert.equal(t.status, "paused");
  const waitMs = t.paused_until!.getTime() - before;
  assert.ok(waitMs > 55_000 && waitMs < 65_000, `${waitMs}`);
  assert.equal(w.groqCalls.length, 1);
});

scenario("transcribe: a paused transcription is restarted by asking again, and finishes", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  let limited = true;
  w.groq = () => (limited ? { status: 429, headers: { "retry-after": "3600" } } : { status: 200, body: goodTranscript() });
  await started(w, sid);
  assert.equal((await tr(sid)).status, "paused");
  limited = false;
  const again = await call(w, FN, { sourceId: sid });
  assert.equal(again.status, 202, "a pause is not 'already running'");
  await settle();
  const t = await tr(sid);
  assert.equal(t.status, "ready");
  assert.equal(t.paused_until, null, "the pause is cleared");
  assert.equal(t.error_code, null);
  assert.equal((await src(sid)).status, "ready");
  assert.equal((await src(sid)).title, "Measuring social impact");
  assert.equal(await n(`select 1 from public.generation_runs`), 2, "a restart is its own run");
});

scenario("transcribe: restarting a paused transcription clears the pause at once, not only at the end", async ({ w, hold }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 429, headers: { "retry-after": "3600" } });
  await started(w, sid);
  assert.ok((await tr(sid)).paused_until);
  const g = hold();
  w.groq = async () => { await g.opened; return { status: 200, body: goodTranscript() }; };
  await begin(w, sid);
  await until(() => w.groqCalls.length === 2, "the second run reached groq");
  const t = await tr(sid);
  assert.equal(t.status, "processing");
  assert.equal(t.paused_until, null, "a screen that reads the row mid-run must not see the old pause");
  assert.equal(t.error_code, null);
  g.open();
});

/* ------------------------------------------------------------------------------------ one run at a time */

scenario("transcribe: a second request while one is running is 409 and makes no call and no run row", async ({ w, hold }) => {
  const sid = await fresh(w);
  const g = hold();
  w.groq = async () => { await g.opened; return { status: 200, body: goodTranscript() }; };
  await begin(w, sid);
  await until(() => w.groqCalls.length === 1, "groq reached");
  const writesBefore = w.writes.length;
  const second = await call(w, FN, { sourceId: sid });
  assert.equal(second.status, 409);
  assert.equal(second.json.error, "already_running");
  assert.equal(w.groqCalls.length, 1);
  assert.equal(await n(`select 1 from public.generation_runs`), 1, "a refused request leaves no phantom run");
  assert.equal(w.writes.length, writesBefore, "the cheap check refuses before the claim is even attempted");
  g.open();
});

scenario("transcribe: a request that loses the claim to one that landed after its check is 409 and changes nothing", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 500, body: "oops" });
  await started(w, sid); // leaves a failed, idle row: the cheap check lets the next request through
  assert.equal((await tr(sid)).status, "failed");
  w.groq = () => ({ status: 200, body: goodTranscript() });
  const callsBefore = w.groqCalls.length;
  let raced = false;
  w.beforeRequest = async (r) => {
    if (!raced && r.method === "PATCH" && r.table === "transcripts") {
      raced = true; // the other request's claim lands between our check and our claim, thirty seconds ago by the clock:
      // fresh against the real window and stale against a zero one, which is what makes the window observable
      await db.exec(`set session_replication_role = replica;
        update public.transcripts set status = 'processing', updated_at = now() - interval '30 seconds' where source_id = '${sid}';
        set session_replication_role = origin;`);
    }
  };
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "already_running");
  await settle();
  assert.equal(w.groqCalls.length, callsBefore, "the loser spends nothing");
  assert.equal(await n(`select 1 from public.generation_runs`), 1, "and writes no run row");
});

scenario("transcribe: a run silent for more than four minutes is stalled, and may be claimed over", async ({ w, hold }) => {
  const sid = await fresh(w);
  const g = hold();
  let calls = 0;
  w.groq = async () => { if (++calls === 1) await g.opened; return { status: 200, body: goodTranscript() }; };
  await begin(w, sid);
  await until(() => w.groqCalls.length === 1, "groq reached");
  await db.exec(`set session_replication_role = replica;
    update public.transcripts set updated_at = now() - interval '5 minutes' where source_id = '${sid}';
    set session_replication_role = origin;`);
  const second = await call(w, FN, { sourceId: sid });
  assert.equal(second.status, 202, "past the window the run is gone");
  await until(async () => (await tr(sid)).status === "ready", "the new run finished");
  g.open();
  await settle();
  // The old worker's reply is thrown away: one ready transcript, one set of segments, written once.
  const t = await tr(sid);
  assert.equal(t.segments.length, 3);
  assert.equal(await n(`select 1 from public.generation_runs`), 2);
});

scenario("transcribe: the first request losing the insert race is 409 and attaches", async ({ w }) => {
  const sid = await fresh(w);
  let injected = false;
  w.beforeRequest = async (r) => {
    if (!injected && r.method === "POST" && r.table === "transcripts") {
      injected = true;
      await db.query(`insert into public.transcripts (source_id, provider, status) values ($1, 'groq', 'processing')`, [sid]);
    }
  };
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "already_running");
  assert.equal(w.groqCalls.length, 0);
  assert.equal(await n(`select 1 from public.generation_runs`), 0);
});

scenario("transcribe: a run row that cannot be written fails the start with a code and releases the claim", async ({ w }) => {
  const sid = await fresh(w);
  w.failNext = { method: "POST", table: "generation_runs", code: "23514", message: "boom" };
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 500);
  assert.equal(r.json.error, "Could not start transcription");
  assert.equal(w.groqCalls.length, 0, "no untracked run");
  const t = await tr(sid);
  assert.equal(t.status, "failed");
  assert.equal(t.error_code, "transcription_failed");
  assert.equal((await src(sid)).status, "failed");
  // Released: a retry is not refused for four minutes.
  const again = await call(w, FN, { sourceId: sid });
  assert.equal(again.status, 202);
  await settle();
  assert.equal((await tr(sid)).status, "ready");
});

/* --------------------------------------------------------------------------------------------- failures */

const FAILURES: Array<[string, () => { status: number; body?: unknown; headers?: Record<string, string> }, string]> = [
  ["an API key Groq refuses", () => ({ status: 401, body: { error: { message: "Invalid API Key", type: "invalid_request_error" } } }), "transcription_auth_failed"],
  ["a forbidden key", () => ({ status: 403, body: { error: { message: "no", type: "x" } } }), "transcription_auth_failed"],
  ["a body that is too large", () => ({ status: 413, body: { error: { message: "too big", type: "x" } } }), "file_too_large"],
  ["a file Groq cannot read", () => ({ status: 400, body: { error: { message: "could not process file", type: "invalid_request_error" } } }), "transcription_rejected"],
  ["a server error", () => ({ status: 500, body: "oops" }), "transcription_unavailable"],
  ["a reply that is not JSON", () => ({ status: 200, body: "<html>" }), "transcription_unreadable"],
  ["a reply with no segments", () => ({ status: 200, body: { text: "hello there" } }), "transcription_unreadable"],
  ["a segment with no times", () => ({ status: 200, body: { text: "x", segments: [{ text: "hello" }] } }), "transcription_unreadable"],
  ["a file with no speech", () => ({ status: 200, body: { text: "", language: "en", duration: 9, segments: [] } }), "no_speech"],
  ["a file of silence labelled with nothing", () => ({ status: 200, body: { text: " ", duration: 9, segments: [{ id: 0, start: 0, end: 9, text: "  " }] } }), "no_speech"],
];
for (const [what, reply, code] of FAILURES) {
  scenario(`transcribe: ${what} fails the run as ${code}, on the transcript and the source, and writes no transcript`, async ({ w }) => {
    const sid = await fresh(w);
    w.groq = reply;
    await started(w, sid);
    const t = await tr(sid);
    assert.equal(t.status, "failed");
    assert.equal(t.error_code, code);
    assert.equal(t.full_text, "", "a failed run saves no transcript");
    assert.equal(t.segments.length, 0);
    const s = await src(sid);
    assert.equal(s.status, "failed");
    assert.equal(s.error_code, code);
    assert.ok(s.error_message && s.error_message.length > 0, "a reason the screen can show");
    assert.equal((await runs())[0].error_code, code);
    assert.equal(w.claudeCalls.length, 0, "no title for a transcript that does not exist");
  });
}

scenario("transcribe: a failed transcription is restarted by asking again, and the failure is cleared", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 500, body: "oops" });
  await started(w, sid);
  assert.equal((await tr(sid)).status, "failed");
  w.groq = () => ({ status: 200, body: goodTranscript() });
  await started(w, sid);
  const t = await tr(sid);
  assert.equal(t.status, "ready");
  assert.equal(t.error_code, null);
  assert.equal(t.error_message, null);
  const s = await src(sid);
  assert.equal(s.status, "ready");
  assert.equal(s.error_code, null);
});

scenario("transcribe: a missing Groq key is a clear failure and nothing is sent", async ({ w }) => {
  const sid = await fresh(w);
  await started(w, sid);
  assert.equal(w.groqCalls.length, 0);
  assert.equal((await tr(sid)).error_code, "no_api_key");
  assert.equal((await src(sid)).status, "failed");
}, { GROQ_API_KEY: undefined });

scenario("transcribe: a file missing from Storage, an empty one, an oversized one and an unknown type each fail before Groq", async ({ w }) => {
  const missing = await seedAudio(db, USER_A, { storagePath: `${USER_A}/gone/original.m4a` });
  await started(w, missing);
  assert.equal((await tr(missing)).error_code, "download_failed");

  const empty = await seedAudio(db, USER_A, { storagePath: `${USER_A}/empty/original.m4a` });
  w.files.set(`sources/${USER_A}/empty/original.m4a`, new Uint8Array(0));
  await started(w, empty);
  assert.equal((await tr(empty)).error_code, "download_failed");

  const big = await seedAudio(db, USER_A, { storagePath: `${USER_A}/big/original.m4a`, size: 1000 });
  w.files.set(`sources/${USER_A}/big/original.m4a`, new Uint8Array(MAX_AUDIO_BYTES + 1));
  await started(w, big);
  assert.equal((await tr(big)).error_code, "file_too_large", "the stored size is checked, not only the claimed one");

  const odd = await seedAudio(db, USER_A, { storagePath: `${USER_A}/odd/original.exe` });
  w.files.set(`sources/${USER_A}/odd/original.exe`, AUDIO);
  await started(w, odd);
  assert.equal((await tr(odd)).error_code, "unsupported_file");

  assert.equal(w.groqCalls.length, 0);
  for (const sid of [missing, empty, big, odd]) assert.equal((await src(sid)).status, "failed");
});

/* ------------------------------------------------------------------------ a run that is no longer the live run */

scenario("transcribe: a run that stopped being live before the call does not make it (isLive, before)", async ({ w }) => {
  const sid = await fresh(w);
  const g = hold(w);
  await begin(w, sid);
  await until(() => g.waiting, "the download is held");
  await flipStatus(sid);
  g.release();
  await settle();
  assert.equal(w.groqCalls.length, 0, "a worker that is no longer the run does not spend the audio seconds");
  const t = await tr(sid);
  assert.equal(t.full_text, "");
});

scenario("transcribe: a worker claimed over before the call makes no call either (isLive names the run)", async ({ w }) => {
  const sid = await fresh(w);
  const g = hold(w);
  await begin(w, sid);
  await until(() => g.waiting, "the download is held");
  await claimOver(sid);
  g.release();
  await settle();
  assert.equal(w.groqCalls.length, 0);
  assert.equal((await tr(sid)).full_text, "");
});

scenario("transcribe: a reply for a run that stopped being live is thrown away unread (isLive, after)", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = async () => { await flipStatus(sid); return { status: 200, body: goodTranscript() }; };
  await started(w, sid);
  const t = await tr(sid);
  assert.equal(t.full_text, "", "not saved");
  assert.equal(t.segments.length, 0);
  assert.equal((await src(sid)).status, "processing", "and nothing marked the source ready");
});

scenario("transcribe: a 429 for a run that stopped being live does not pause or wait", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = async () => { await flipStatus(sid); return { status: 429, headers: { "retry-after": "7200" } }; };
  await started(w, sid);
  assert.equal(w.groqCalls.length, 1);
  assert.equal((await tr(sid)).status, "failed", "left as it was: nobody overwrote it with paused");
});

scenario("transcribe: a worker claimed over while the model works writes nothing (run id)", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = async () => { await claimOver(sid); return { status: 200, body: goodTranscript() }; };
  await started(w, sid);
  const t = await tr(sid);
  assert.equal(t.full_text, "");
  assert.equal((await src(sid)).status, "processing");
  assert.equal((await src(sid)).duration_ms, null);
});

scenario("transcribe: a heartbeat that landed nowhere stops the run at once, before the download and the liveness read", async ({ w }) => {
  const sid = await fresh(w);
  let reads = -1;
  w.beforeRequest = async (r) => {
    if (reads < 0 && r.method === "PATCH" && r.table === "transcripts" && r.body === '{"phase":"transcribing"}') {
      reads = w.requests.filter((q) => q.startsWith("GET transcripts")).length;
      await claimOver(sid);
    }
  };
  await started(w, sid);
  assert.ok(reads >= 0, "the injection ran");
  assert.equal(w.requests.filter((q) => q.startsWith("GET transcripts")).length, reads, "no isLive read followed: the heartbeat itself stopped it");
  assert.equal(w.groqCalls.length, 0);
});

scenario("transcribe: the save of the text is conditional on the run still being this run", async ({ w }) => {
  const sid = await fresh(w);
  let done = false;
  w.beforeRequest = async (r) => {
    if (!done && r.method === "PATCH" && r.table === "transcripts" && r.body.includes("full_text")) {
      done = true;
      await claimOver(sid);
    }
  };
  await started(w, sid);
  assert.equal((await tr(sid)).full_text, "", "the save landed on zero rows");
  assert.equal((await src(sid)).status, "processing");
  assert.equal(w.claudeCalls.length, 0, "and no title was asked for on the strength of a save that did not happen");
  // Stops AT the save: a later guard would have stopped it too, one write further on, and that is the repair hiding the damage.
  assert.ok(!w.writes.some((x) => x.table === "transcripts" && x.body === '{"phase":"titling"}'), "it did not go on to the title's heartbeat");
});

scenario("transcribe: the finishing write is conditional on the run still being this run", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  let done = false;
  w.beforeRequest = async (r) => {
    if (!done && r.method === "PATCH" && r.table === "transcripts" && r.body.includes('"status":"ready"')) {
      done = true;
      await claimOver(sid);
    }
  };
  await started(w, sid);
  assert.notEqual((await tr(sid)).status, "ready", "a worker claimed over while it finished does not mark it ready");
  assert.equal((await src(sid)).status, "processing", "and does not mark the source ready under the new run");
  assert.equal((await src(sid)).duration_ms, null);
});

scenario("transcribe: a failure from a worker that has been claimed over does not fail the new run", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 500, body: "oops" });
  let done = false;
  w.beforeRequest = async (r) => {
    if (!done && r.method === "PATCH" && r.table === "transcripts" && r.body.includes('"status":"failed"')) {
      done = true;
      await claimOver(sid);
    }
  };
  await started(w, sid);
  assert.equal((await tr(sid)).status, "processing", "the new run's row is left alone");
  assert.equal((await src(sid)).status, "processing", "and the source is not marked failed");
});

scenario("transcribe: a pause from a worker that has been claimed over does not pause the new run", async ({ w }) => {
  const sid = await fresh(w);
  w.groq = () => ({ status: 429, headers: { "retry-after": "7200" } });
  let done = false;
  w.beforeRequest = async (r) => {
    if (!done && r.method === "PATCH" && r.table === "transcripts" && r.body.includes('"status":"paused"')) {
      done = true;
      await claimOver(sid);
    }
  };
  await started(w, sid);
  const t = await tr(sid);
  assert.equal(t.status, "processing");
  assert.equal(t.paused_until, null);
  assert.equal((await runs())[0].error_code, null, "the run row is not marked rate-limited either");
});

scenario("transcribe: the title step is asked before and after, so a run that stops being live in it finishes nothing", async ({ w }) => {
  const sid = await fresh(w);
  w.claude = async () => { await flipStatus(sid); return { text: "Measuring social impact" }; };
  await started(w, sid);
  assert.equal((await src(sid)).title, "interview-2", "the title is not swapped in by a worker that is no longer the run");
  assert.equal((await src(sid)).status, "processing");
  assert.equal((await tr(sid)).status, "failed", "left as it was");
});

scenario("transcribe: a run that stopped being live before the title is asked for does not ask", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  let done = false;
  w.beforeRequest = async (r) => {
    if (!done && r.method === "PATCH" && r.table === "transcripts" && r.body === '{"phase":"titling"}') {
      done = true;
      await flipStatus(sid); // the run id still matches, so the heartbeat write lands: only isLive can notice
    }
  };
  await started(w, sid);
  assert.equal(w.claudeCalls.length, 0, "no title spend for a run nobody is waiting for");
  assert.equal((await src(sid)).title, "interview-2");
  assert.equal((await src(sid)).status, "processing");
});

scenario("transcribe: the title step writes its own phase, the heartbeat before the model call", async ({ w, hold }) => {
  const sid = await fresh(w);
  const g = hold();
  w.claude = async () => { await g.opened; return { text: "Measuring social impact" }; };
  await begin(w, sid);
  await until(() => w.claudeCalls.length === 1, "the title model reached");
  const t = await tr(sid);
  assert.equal(t.phase, "titling");
  assert.ok(t.full_text.length > 0, "the transcript is already saved while the title is being written");
  assert.equal(t.status, "processing");
  g.open();
});

/* ---------------------------------------------------------------------------------------------- helpers */

/** Holds the Storage download until released, and reports when something is waiting on it. */
function hold(w: World) {
  let release!: () => void;
  const opened = new Promise<void>((r) => (release = r));
  const state = { waiting: false, release, opened };
  w.downloadGate = opened;
  Object.defineProperty(state, "waiting", { get: () => w.requests.some((q) => q.includes("PATCH transcripts")) && w.files.size > 0 });
  return state as { waiting: boolean; release: () => void };
}

/* ------------------------------------------------------------------------------------------------- chapters */

/** Eight segments, about 90 words: enough to be worth dividing. Times in seconds, as Groq sends them. */
const LONG = goodTranscript({
  text: undefined,
  duration: 80,
  words: [],
  segments: Array.from({ length: 8 }, (_, i) => ({
    id: i, start: i * 10, end: i * 10 + 10, avg_logprob: -0.1, compression_ratio: 1.2, no_speech_prob: 0.01,
    text: ` Segment number ${i + 1} is about how a venture proves that the change it claims is real, and what a funder wants to see.`,
  })),
});
const asChapters = (w: World, chapters: unknown, titleText = "Measuring social impact") => {
  w.claude = (c) => ({ text: c.system.startsWith("You divide") ? JSON.stringify({ chapters }) : titleText });
};
const chapters = async (sid: string) =>
  (await one<{ chapters: unknown }>(`select chapters from public.transcripts where source_id = $1`, [sid])).chapters as
    | Array<{ title: string; start_ms: number; end_ms: number; description: string }>
    | null;
const GOOD = [
  { title: "Why proof matters", start_ms: 0, end_ms: 30000, description: "What a funder wants to see." },
  { title: "Real change", start_ms: 30000, end_ms: 80000, description: "How a venture proves the change is real." },
];

scenario("transcribe: chapters are written after the transcript is saved, from boundaries that are real", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  asChapters(w, GOOD);
  await started(w, sid);
  assert.deepEqual(await chapters(sid), GOOD);
  assert.equal((await tr(sid)).status, "ready");
  assert.equal(w.claudeCalls.length, 2, "one for the title, one for the chapters");
  const call = w.claudeCalls.find((c) => c.system.startsWith("You divide"))!;
  assert.ok(call.user.includes("[10000-20000]"), "the model is given the real times to copy");
  assert.equal(call.maxTokens, 4000);
  const saveAt = w.writes.findIndex((x) => x.table === "transcripts" && x.body.includes("full_text"));
  const chapAt = w.writes.findIndex((x) => x.table === "transcripts" && x.body.includes('"chapters"'));
  assert.ok(saveAt >= 0 && chapAt > saveAt, "saved before chapters are written");
});

scenario("transcribe: a chapter on a timestamp the model made up rejects the whole reply, and the transcript survives", async ({ w }) => {
  const bad: Array<[string, unknown]> = [
    ["a start that is no segment's start", [{ ...GOOD[0], start_ms: 5000 }]],
    ["an end that is no segment's end", [{ ...GOOD[0], end_ms: 25000 }]],
    ["an end before its start", [{ ...GOOD[0], start_ms: 30000, end_ms: 20000 }]],
    ["chapters that overlap", [GOOD[0], { ...GOOD[1], start_ms: 20000 }]],
    // CHANGED ON PURPOSE (7 Nov 2026): this was end_ms 79999, 1 ms from a real end. A near miss now snaps to the real
    // boundary instead of rejecting (see "a timestamp a little off snaps..."), so the "bad" value is now genuinely far
    // from any boundary: 5 s out against a 1 s tolerance.
    ["one good chapter beside one bad one", [GOOD[0], { ...GOOD[1], end_ms: 75000 }]],
    ["a title that is a sentence", [{ ...GOOD[0], title: "one two three four five six seven eight nine ten eleven" }]],
    ["no description", [{ ...GOOD[0], description: " " }]],
    // CHANGED ON PURPOSE (7 Nov 2026): this was start_ms "0", a string of digits, which is now read as the number it says. A CLOCK
    // string is what still refuses: ambiguous against a millisecond field, so never guessed.
    ["times as clock strings", [{ ...GOOD[0], start_ms: "0:00" }]],
  ];
  for (const [label, chapters_] of bad) {
    w.groq = () => ({ status: 200, body: LONG });
    const sid = await fresh(w, { storagePath: `${USER_A}/${label.length}/original.m4a`, title: `f-${label}` });
    asChapters(w, chapters_);
    await started(w, sid);
    assert.equal(await chapters(sid), null, label);
    assert.equal((await tr(sid)).status, "ready", `${label}: the transcript is not lost`);
    assert.ok((await tr(sid)).full_text.length > 0);
  }
});

scenario("transcribe: 'nothing worth dividing' is written as an empty list, which is different from never asked", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  asChapters(w, []);
  await started(w, sid);
  assert.deepEqual(await chapters(sid), []);
});

scenario("transcribe: a failing, truncated or unparseable chapters call leaves chapters null and costs nothing else", async ({ w }) => {
  const replies: Array<[string, (c: { system: string }) => unknown]> = [
    ["a failing call", (c) => (c.system.startsWith("You divide") ? { status: 500, body: "{}" } : { text: "Measuring social impact" })],
    ["not JSON", (c) => ({ text: c.system.startsWith("You divide") ? "no chapters here" : "Measuring social impact" })],
  ];
  for (const [label, reply] of replies) {
    w.groq = () => ({ status: 200, body: LONG });
    const sid = await fresh(w, { storagePath: `${USER_A}/${label.length}/original.m4a`, title: `g-${label}` });
    w.claude = reply as never;
    await started(w, sid);
    assert.equal(await chapters(sid), null, label);
    assert.equal((await tr(sid)).status, "ready", label);
    assert.equal((await src(sid)).status, "ready", label);
    assert.equal((await src(sid)).title, "Measuring social impact", `${label}: the title still lands`);
  }
});

scenario("transcribe: a transcript too short to divide is not sent for chapters", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  await started(w, sid);
  assert.equal(w.claudeCalls.filter((c) => c.system.startsWith("You divide")).length, 0);
  assert.equal(await chapters(sid), null);
});

scenario("transcribe: a run that stops being live while chapters are asked for writes no chapters", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  w.claude = async (c) => {
    if (c.system.startsWith("You divide")) await flipStatus(sid);
    return { text: c.system.startsWith("You divide") ? JSON.stringify({ chapters: GOOD }) : "Measuring social impact" };
  };
  await started(w, sid);
  assert.equal(await chapters(sid), null, "a reply for a run that is no longer ours is thrown away unread");
  assert.equal((await src(sid)).status, "processing");
});

scenario("transcribe: a run that stopped being live before chapters are asked for does not ask", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  let titling = 0;
  w.claude = (c) => ({ text: c.system.startsWith("You divide") ? JSON.stringify({ chapters: GOOD }) : "Measuring social impact" });
  w.beforeRequest = async (r) => {
    if (r.method === "PATCH" && r.table === "transcripts" && r.body === '{"phase":"titling"}' && ++titling === 2) {
      await flipStatus(sid); // the chapters heartbeat lands (run id matches); only isLive can notice
    }
  };
  await started(w, sid);
  assert.equal(w.claudeCalls.filter((c) => c.system.startsWith("You divide")).length, 0, "no spend for a run nobody waits for");
});

scenario("transcribe: no Anthropic key means no chapters, no model call and no failure", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  asChapters(w, GOOD);
  await started(w, sid);
  assert.equal(w.claudeCalls.length, 0);
  assert.equal(await chapters(sid), null);
  assert.equal((await tr(sid)).status, "ready");
}, { ANTHROPIC_API_KEY: undefined });

scenario("transcribe: a truncated chapters reply is dropped even when what arrived parses", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  w.claude = (c) =>
    c.system.startsWith("You divide")
      ? { text: JSON.stringify({ chapters: GOOD }), stop: "max_tokens" }
      : { text: "Measuring social impact" };
  await started(w, sid);
  assert.equal(await chapters(sid), null, "a reply cut off by the ceiling is not trusted as complete");
  assert.equal((await tr(sid)).status, "ready");
});

scenario("transcribe: chapters are written only for the run that is still live, and the run stops AT that write", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  asChapters(w, GOOD);
  let claimed = false;
  w.beforeRequest = async (r) => {
    if (!claimed && r.method === "PATCH" && r.table === "transcripts" && r.body.includes('"chapters"')) {
      claimed = true;
      await claimOver(sid); // another run takes the row after the liveness check and before the write
    }
  };
  await started(w, sid);
  assert.equal(await chapters(sid), null, "the old run's chapters are not written over the new run's row");
  const writeAt = w.writes.findIndex((x) => x.table === "transcripts" && x.body.includes('"chapters"'));
  assert.ok(writeAt >= 0);
  assert.ok(
    !w.writes.slice(writeAt + 1).some((x) => x.table === "transcripts" && x.body.includes('"status":"ready"')),
    "the run stopped at the chapters write; it did not go on to try to finish (a later guard would hide that)",
  );
});


/* ---------------------------------------------------- chapters: why it failed, snapping, and the ceiling (7 Nov) */

const runOutcome = async () =>
  (await db.query<{ chapters_outcome: string | null; chapters_detail: string | null }>(
    `select chapters_outcome, chapters_detail from public.generation_runs where kind = 'transcription' order by created_at desc limit 1`,
  )).rows[0];

/** A 37-minute recording: 222 ten-second segments, so 19 two-minute units. */
const THIRTY_SEVEN_MIN = goodTranscript({
  text: undefined,
  duration: 2220,
  words: [],
  segments: Array.from({ length: 222 }, (_, i) => ({
    id: i, start: i * 10, end: i * 10 + 10, avg_logprob: -0.1, compression_ratio: 1.2, no_speech_prob: 0.01,
    text: ` Segment number ${i + 1} is about how a venture proves that the change it claims is real, and what a funder wants to see.`,
  })),
});

scenario("transcribe: a timestamp a little off snaps to the real boundary, is stored as the transcript's own number, and the snap is recorded", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  // 200 ms and 300 ms off: the case that cost a 37-minute recording all its chapters.
  asChapters(w, [{ ...GOOD[0], start_ms: 200, end_ms: 29_700 }, { ...GOOD[1], start_ms: 30_300, end_ms: 80_000 }]);
  await started(w, sid);
  assert.deepEqual(await chapters(sid), GOOD, "stored on the real boundaries, not on what the model wrote");
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "written");
  assert.match(o.chapters_detail!, /chapters=2 snapped=3 max_snap_ms=300 /);
});

scenario("transcribe: every way the chapters step goes wrong is recorded on the run with its reason, numbers only", async ({ w }) => {
  const reply = (chapters_: unknown, over: Record<string, unknown> = {}) => (c: { system: string }) =>
    c.system.startsWith("You divide") ? { text: JSON.stringify({ chapters: chapters_ }), ...over } : { text: "Measuring social impact" };
  const cases: Array<[string, (c: { system: string }) => unknown, RegExp, RegExp | null]> = [
    ["a start no segment starts", reply([{ ...GOOD[0], start_ms: 5000 }]), /^rejected_start_not_near_a_segment_start$/, /chapter=1 value=5000 nearest=\d+ off_ms=\d+ out_tokens=\d+ ceiling=4000 units=\d+/],
    ["an end no segment ends", reply([{ ...GOOD[0], end_ms: 25_000 }]), /^rejected_end_not_near_a_segment_end$/, /chapter=1 value=25000/],
    ["an end before its start", reply([{ ...GOOD[0], start_ms: 30_000, end_ms: 20_000 }]), /^rejected_end_before_start$/, /chapter=1/],
    ["chapters out of order", reply([GOOD[1], GOOD[0]]), /^rejected_out_of_order$/, /chapter=2/],
    ["chapters that overlap", reply([GOOD[0], { ...GOOD[1], start_ms: 20_000 }]), /^rejected_overlapping$/, /chapter=2 start=20000 previous_end=30000/],
    ["a title that is a sentence", reply([{ ...GOOD[0], title: "one two three four five six seven eight nine ten eleven" }]), /^rejected_title_invalid$/, /chapter=1 words=11/],
    ["a description over its limit", reply([{ ...GOOD[0], description: "d".repeat(601) }]), /^rejected_description_invalid$/, /chapter=1 chars=601/],
    ["times as clock strings", reply([{ ...GOOD[0], start_ms: "0:00" }]), /^rejected_bad_shape$/, /chapter=1 time_fields keys=title:string,start_ms:string,end_ms:number,description:string/],
    ["a reply that is not JSON", (c) => ({ text: c.system.startsWith("You divide") ? "no chapters here" : "Measuring social impact" }), /^rejected_unparseable$/, /reply_chars=16$/],
    ["a reply cut off at the ceiling", reply(GOOD, { stop: "max_tokens", outTokens: 4000 }), /^rejected_truncated$/, /out_tokens=4000 ceiling=4000/],
    ["a failing call", (c) => (c.system.startsWith("You divide") ? { status: 500, body: "{}" } : { text: "Measuring social impact" }), /^failed_call$/, null],
    ["nothing worth dividing", reply([]), /^nothing_to_divide$/, /chapters=0 /],
  ];
  for (const [label, claude, outcome, detail] of cases) {
    w.groq = () => ({ status: 200, body: LONG });
    const sid = await fresh(w, { storagePath: `${USER_A}/${label.length}/original.m4a`, title: `r-${label}` });
    w.claude = claude as never;
    await started(w, sid);
    const o = await runOutcome();
    assert.match(o.chapters_outcome ?? "", outcome, label);
    if (detail) assert.match(o.chapters_detail ?? "", detail, label);
    assert.ok(!/Why proof matters|Real change|funder/.test(`${o.chapters_outcome} ${o.chapters_detail}`), `${label}: never a word from the recording`);
    assert.equal((await tr(sid)).status, "ready", `${label}: the transcript is not lost`);
  }
});

scenario("transcribe: a transcript too short, and no key, are recorded as skipped, not as a failure", async ({ w }) => {
  const sid = await fresh(w);
  title(w, "x");
  await started(w, sid);
  assert.equal((await runOutcome()).chapters_outcome, "skipped_too_short");
});

scenario("transcribe: no key is recorded as skipped_no_key", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  await started(w, sid);
  assert.equal((await runOutcome()).chapters_outcome, "skipped_no_key");
}, { ANTHROPIC_API_KEY: undefined });

scenario("transcribe: the chapters ceiling follows the recording: 37 minutes asks for more than a clip, and the cap holds", async ({ w }) => {
  w.groq = () => ({ status: 200, body: THIRTY_SEVEN_MIN });
  const sid = await fresh(w);
  asChapters(w, [{ title: "Whole talk", start_ms: 0, end_ms: 2_220_000, description: "All of it." }]);
  await started(w, sid);
  const call = w.claudeCalls.find((c) => c.system.startsWith("You divide"))!;
  assert.equal(call.maxTokens, 7750, "19 two-minute units");
  assert.ok(call.maxTokens > 4000 && call.maxTokens <= 8000);
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "written");
  assert.match(o.chapters_detail!, /ceiling=7750 units=19/);
});

/* ------------------------------------------------ a boundary has two descriptions; how many chapters (7 Nov) */

/** 37 minutes with ONE real pause: 2600 ms of silence before segment 100, as in the file that failed. */
const WITH_PAUSE = goodTranscript({
  text: undefined,
  duration: 2222.6,
  words: [],
  segments: Array.from({ length: 222 }, (_, i) => {
    const start = i * 10 + (i >= 100 ? 2.6 : 0);
    return {
      id: i, start, end: start + 10, avg_logprob: -0.1, compression_ratio: 1.2, no_speech_prob: 0.01,
      text: ` Segment number ${i + 1} is about how a venture proves that the change it claims is real, and what a funder wants to see.`,
    };
  }),
});

scenario("transcribe: the REAL failure: a chapter ended at the start of the segment after a pause is accepted and stored as the end before it", async ({ w }) => {
  w.groq = () => ({ status: 200, body: WITH_PAUSE });
  const sid = await fresh(w);
  // Segment 99 ends at 1,000,000 ms and segment 100 starts at 1,002,600: the model wrote the far side of the pause.
  asChapters(w, [
    { title: "First half", start_ms: 0, end_ms: 1_002_600, description: "The first stretch." },
    { title: "Second half", start_ms: 1_002_600, end_ms: 2_222_600, description: "The second stretch." },
  ]);
  await started(w, sid);
  assert.deepEqual(
    (await chapters(sid))!.map((c) => [c.start_ms, c.end_ms]),
    [[0, 1_000_000], [1_002_600, 2_222_600]],
    "stored as the transcript's own numbers: the first ends where the speech stopped, the second starts where it resumed",
  );
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "written");
  // Only the first chapter's END was written from the far side; the second chapter's start is segment 100's own start, direct.
  assert.match(o.chapters_detail!, /other_side=1 /);
});

scenario("transcribe: a value matching neither side of the pause is still refused, whole, and recorded", async ({ w }) => {
  w.groq = () => ({ status: 200, body: WITH_PAUSE });
  const sid = await fresh(w);
  // 1,001,300 is 1300 ms from the end before the pause and from the start after it.
  asChapters(w, [{ title: "First half", start_ms: 0, end_ms: 1_001_300, description: "The first stretch." }]);
  await started(w, sid);
  assert.equal(await chapters(sid), null);
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "rejected_end_not_near_a_segment_end");
  assert.match(o.chapters_detail!, /chapter=1 value=1001300 nearest=\d+ off_ms=1300/);
  assert.equal((await tr(sid)).status, "ready", "the transcript is not lost");
});

scenario("transcribe: the model is asked for 8 to 12 chapters for 37 minutes, and the ask is recorded", async ({ w }) => {
  w.groq = () => ({ status: 200, body: THIRTY_SEVEN_MIN });
  const sid = await fresh(w);
  asChapters(w, [{ title: "Whole talk", start_ms: 0, end_ms: 2_220_000, description: "All of it." }]);
  await started(w, sid);
  const call = w.claudeCalls.find((c) => c.system.startsWith("You divide"))!;
  assert.match(call.system, /Write about 8 to 12 chapters/);
  assert.match((await runOutcome()).chapters_detail!, /asked=8-12/);
});

scenario("transcribe: a reply with more chapters than were asked for is NOT rejected for its count", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  asChapters(w, Array.from({ length: 8 }, (_, i) => ({ title: `Part ${i + 1}`, start_ms: i * 10_000, end_ms: i * 10_000 + 10_000, description: "A stretch." })));
  await started(w, sid);
  assert.equal((await chapters(sid))!.length, 8, "asked for few, got eight, and every one is a real boundary: kept");
});

/* ------------------------------ one retry with the reason; tolerant at the edge; a shape failure says what arrived (7 Nov) */

const divides = (w: World) => w.claudeCalls.filter((c) => c.system.startsWith("You divide"));
/** The chapters model answers with `replies[n]` for its nth ask (the last one repeats), and the title with a fixed line. */
const chaptersReplies = (w: World, replies: Array<unknown | ClaudeReply>) => {
  let n = 0;
  w.claude = (c) => {
    if (!c.system.startsWith("You divide")) return { text: "Measuring social impact" };
    const r = replies[Math.min(n, replies.length - 1)];
    n += 1;
    return r && typeof r === "object" && ("text" in (r as object) || "status" in (r as object))
      ? (r as ClaudeReply)
      : { text: JSON.stringify({ chapters: r }) };
  };
};
const BAD_END = [{ ...GOOD[0], end_ms: 25_000 }]; // no segment ends within a second of 25 s: a genuine error

scenario("transcribe: a first reply that fails and a second that succeeds produces chapters, and records that the retry rescued it", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  chaptersReplies(w, [BAD_END, GOOD]);
  await started(w, sid);
  assert.deepEqual(await chapters(sid), GOOD, "the retried reply is the one stored");
  assert.equal(divides(w).length, 2, "exactly one retry");
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "written");
  assert.match(o.chapters_detail!, /^retry=rescued first=rejected_end_not_near_a_segment_end \[chapter=1 value=25000 nearest=\d+ off_ms=\d+ out_tokens=\d+ ceiling=4000 units=\d+ asked=\d+-\d+\] chapters=2 /);
  assert.equal((await tr(sid)).status, "ready");
});

scenario("transcribe: the retry sends the model its own refused reply and the rule that bit, with the same numbers the record carries", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  chaptersReplies(w, [BAD_END, GOOD]);
  await started(w, sid);
  const [first, second] = divides(w);
  assert.ok(!first.user.includes("previous reply"), "the first ask is the plain one");
  assert.ok(second.user.startsWith(first.user), "the retry carries the same transcript, first");
  assert.match(second.user, /Your previous reply was refused/);
  assert.ok(second.user.includes(JSON.stringify({ chapters: BAD_END })), "the model's own refused reply");
  assert.match(second.user, /end_not_near_a_segment_end; chapter=1 value=25000 nearest=\d+ off_ms=\d+/);
  assert.equal(second.maxTokens, first.maxTokens, "the same ceiling applies to the retry");
});

scenario("transcribe: both replies failing records BOTH reasons and stores nothing, and the transcript survives", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  chaptersReplies(w, [BAD_END, [{ ...GOOD[0], start_ms: 5_000 }]]);
  await started(w, sid);
  assert.equal(await chapters(sid), null);
  assert.equal(divides(w).length, 2, "one retry, never a third");
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "rejected_start_not_near_a_segment_start", "the outcome is the last reply's");
  assert.match(o.chapters_detail!, /^retry=failed first=rejected_end_not_near_a_segment_end \[chapter=1 value=25000 [^\]]*\] chapter=1 value=5000 nearest=\d+ off_ms=\d+ /);
  assert.equal((await tr(sid)).status, "ready");
  assert.ok((await tr(sid)).full_text.length > 0);
});

scenario("transcribe: a cut-off reply is not retried (asking again at the same ceiling cannot help), and neither is a failing call", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  chaptersReplies(w, [{ text: JSON.stringify({ chapters: GOOD }), stop: "max_tokens" }, GOOD]);
  await started(w, sid);
  assert.equal(divides(w).length, 1);
  assert.equal(await chapters(sid), null);
  assert.equal((await runOutcome()).chapters_outcome, "rejected_truncated");

  const sid2 = await fresh(w, { storagePath: `${USER_A}/fail/original.m4a`, title: "failing call" });
  chaptersReplies(w, [{ status: 500, body: "{}" }, GOOD]);
  const before = divides(w).length;
  await started(w, sid2);
  assert.equal(divides(w).length - before, 1, "a failed call is not a reply to retry");
  assert.equal((await runOutcome()).chapters_outcome, "failed_call");
});

scenario("transcribe: a retry whose own call fails keeps the FIRST rejection and says the retry never produced a reply", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  chaptersReplies(w, [BAD_END, { status: 500, body: "{}" }]);
  await started(w, sid);
  assert.equal(await chapters(sid), null);
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "rejected_end_not_near_a_segment_end");
  assert.match(o.chapters_detail!, /^retry=call_failed first=rejected_end_not_near_a_segment_end \[/);
  assert.equal((await tr(sid)).status, "ready");
});

scenario("transcribe: the retry is checked for liveness like any call: a run claimed over during it writes nothing, and the second reply is thrown away", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  let asks = 0;
  w.claude = async (c) => {
    if (!c.system.startsWith("You divide")) return { text: "Measuring social impact" };
    asks += 1;
    if (asks === 2) await flipStatus(sid);
    return { text: JSON.stringify({ chapters: asks === 1 ? BAD_END : GOOD }) };
  };
  await started(w, sid);
  assert.equal(asks, 2, "the retry was made");
  assert.equal(await chapters(sid), null, "a good reply for a run nobody waits for is not written");
  assert.equal((await runOutcome()).chapters_outcome, null, "and nothing is recorded as if the step had finished: the run simply stopped");
});

scenario("transcribe: the retry writes its own heartbeat first, because it doubles the silence the stall window has to cover", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  chaptersReplies(w, [BAD_END, GOOD]);
  await started(w, sid);
  // Calls so far when each heartbeat was written: the title (1), then the first ask (2), then the retry (3).
  const beats = w.writes.filter((x) => x.method === "PATCH" && x.table === "transcripts" && x.body.includes('"phase":"titling"')).map((x) => x.modelCallsSoFar);
  assert.ok(beats.includes(2), `a heartbeat between the first ask and the retry: ${JSON.stringify(beats)}`);
});

scenario("transcribe: the ceiling applies to the retry too: 37 minutes asks 7750 both times", async ({ w }) => {
  w.groq = () => ({ status: 200, body: THIRTY_SEVEN_MIN });
  const sid = await fresh(w);
  chaptersReplies(w, [[{ title: "Whole", start_ms: 0, end_ms: 2_215_000, description: "x" }], [{ title: "Whole talk", start_ms: 0, end_ms: 2_220_000, description: "All of it." }]]);
  await started(w, sid);
  assert.deepEqual(divides(w).map((c) => c.maxTokens), [7750, 7750]);
  assert.equal((await runOutcome()).chapters_outcome, "written");
});

scenario("transcribe: a retry is not made for a run that stopped being live after the first reply", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  w.claude = async (c) => {
    if (!c.system.startsWith("You divide")) return { text: "Measuring social impact" };
    await flipStatus(sid);
    return { text: JSON.stringify({ chapters: BAD_END }) };
  };
  await started(w, sid);
  assert.equal(divides(w).length, 1, "no spend for a run nobody is waiting for");
});

scenario("transcribe: numeric strings and start/end names are accepted through the whole function and stored as numbers on real boundaries", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  asChapters(w, [
    { title: "Why proof matters", start: "0", end: "30000", description: "What a funder wants to see." },
    { title: "Real change", start_ms: "30000", end_ms: 80000, description: "How a venture proves the change is real." },
  ]);
  await started(w, sid);
  assert.deepEqual(await chapters(sid), GOOD);
  assert.equal(divides(w).length, 1, "right answers phrased differently do not cost a retry");
  assert.match((await runOutcome()).chapters_detail!, /^chapters=2 /, "and no retry is recorded");
});

scenario("transcribe: a clock string is refused, retried with the reason, and the shape that arrived is recorded as names and types only", async ({ w }) => {
  w.groq = () => ({ status: 200, body: LONG });
  const sid = await fresh(w);
  const clock = [{ title: "SECRET-TITLE-WORDS", start: "0:00", end: "0:30", description: "SECRET-DESCRIPTION-WORDS", "the-speaker-said-quokka": 1 }];
  chaptersReplies(w, [clock]);
  await started(w, sid);
  assert.equal(await chapters(sid), null);
  assert.equal(divides(w).length, 2);
  const o = await runOutcome();
  assert.equal(o.chapters_outcome, "rejected_bad_shape");
  assert.match(o.chapters_detail!, /keys=title:string,start:string,end:string,description:string other=1/);
  assert.ok(!/SECRET|quokka|0:00|0:30/.test(`${o.chapters_outcome} ${o.chapters_detail}`), "names and types only: never a value, never text");
  assert.match(divides(w)[1].user, /not strings, not clock times/, "and the model is told what shape to use");
});

/* ------------------------------------------- two files: a squeezed copy is transcribed, the original is the player's (7 Nov) */

/** A source made by the two-file upload: the squeezed copy at transcribe_path, the original at storage_path (which may never arrive). */
async function twoFiles(w: World, over: { original?: boolean; originalState?: string | null; originalBytes?: number | null; squeezedBytes?: number } = {}) {
  const dir = `${USER_A}/two-${Math.random().toString(36).slice(2, 8)}`;
  const sid = await fresh(w, { storagePath: `${dir}/original.m4a`, size: over.originalBytes ?? 80 * 1024 * 1024, title: "long interview" });
  w.files.delete(`sources/${dir}/original.m4a`); // the original is NOT there unless the scenario puts it there
  if (over.original) w.files.set(`sources/${dir}/original.m4a`, AUDIO);
  w.files.set(`sources/${dir}/squeezed.ogg`, new Uint8Array(over.squeezedBytes ?? 4096).fill(9));
  await db.query(`update public.sources set transcribe_path = $2, original_state = $3, original_state_at = now() where id = $1`, [
    sid, `${dir}/squeezed.ogg`, over.originalState === undefined ? "uploading" : over.originalState,
  ]);
  return { sid, dir };
}

scenario("transcribe: a source with a squeezed copy transcribes THAT, as audio.ogg, and the original is never needed", async ({ w }) => {
  w.groq = () => ({ status: 200, body: goodTranscript() });
  const { sid } = await twoFiles(w, { original: false });
  title(w, "Measuring social impact");
  await started(w, sid);
  assert.equal(w.groqCalls.length, 1);
  assert.equal(w.groqCalls[0].filename, "audio.ogg", "the extension of the squeezed copy is what Groq reads the format from");
  assert.equal(w.groqCalls[0].bytes, 4096, "the squeezed bytes were sent, not the original");
  assert.equal((await tr(sid)).status, "ready");
  assert.equal((await src(sid)).status, "ready");
});

scenario("transcribe: a failed or unfinished original leaves a source that works for everything but playback: the transcript is whole", async ({ w }) => {
  for (const state of ["failed", "uploading"]) {
    w.groq = () => ({ status: 200, body: goodTranscript() });
    const { sid } = await twoFiles(w, { original: false, originalState: state });
    title(w, "Measuring social impact");
    await started(w, sid);
    const t = await tr(sid);
    assert.equal(t.status, "ready", state);
    assert.ok(t.full_text.length > 0 && t.segments.length > 0, `${state}: the transcript is real`);
    assert.equal((await src(sid)).status, "ready", state);
    assert.equal((await src(sid)).title, "Measuring social impact", `${state}: even the title step ran`);
    const row = (await db.query<{ original_state: string }>(`select original_state from public.sources where id = $1`, [sid])).rows[0];
    assert.equal(row.original_state, state, "transcription does not touch the state of the original: that is the upload's to report");
  }
});

scenario("transcribe: the original may be ANY size when a squeezed copy exists: the length is the limit, not the file", async ({ w }) => {
  w.groq = () => ({ status: 200, body: goodTranscript() });
  const { sid } = await twoFiles(w, { original: true, originalBytes: 900 * 1024 * 1024 });
  title(w, "Measuring social impact");
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  assert.equal((await tr(sid)).status, "ready");
});

scenario("transcribe: a source with NO squeezed copy is still held to the cap up front, as it always was", async ({ w }) => {
  const sid = await fresh(w, { size: MAX_AUDIO_BYTES + 1 });
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 400);
  assert.equal(r.json.error, "file_too_large");
});

scenario("transcribe: a squeezed copy over the cap means the AUDIO is too long, and says so in the ruled words", async ({ w }) => {
  w.groq = () => ({ status: 200, body: goodTranscript() });
  const { sid } = await twoFiles(w, { original: false, squeezedBytes: MAX_AUDIO_BYTES + 1 });
  await started(w, sid);
  assert.equal(w.groqCalls.length, 0, "nothing is spent on it");
  const s = await src(sid);
  assert.equal(s.status, "failed");
  assert.equal(s.error_code, "file_too_large");
  assert.equal(s.error_message, "This audio is longer than two hours. Try a shorter one.");
  const old = await fresh(w, { storagePath: `${USER_A}/old-big/original.m4a`, title: "legacy" });
  w.files.set(`sources/${USER_A}/old-big/original.m4a`, new Uint8Array(MAX_AUDIO_BYTES + 1));
  await started(w, old);
  assert.equal((await src(old)).error_message, "The file is over 25MB", "a source with no squeezed copy keeps the old sentence");
});

scenario("transcribe: a squeezed copy that is missing fails as download_failed, never by reading the original instead", async ({ w }) => {
  const { sid, dir } = await twoFiles(w, { original: true });
  w.files.delete(`sources/${dir}/squeezed.ogg`);
  await started(w, sid);
  assert.equal(w.groqCalls.length, 0, "the original is a different file: it is not quietly sent in its place");
  assert.equal((await src(sid)).error_code, "download_failed");
});

scenario("transcribe: the two-file columns are absent for a document and for older audio, and the function still runs on storage_path", async ({ w }) => {
  w.groq = () => ({ status: 200, body: goodTranscript() });
  const sid = await fresh(w);
  title(w, "Measuring social impact");
  await started(w, sid);
  assert.equal(w.groqCalls[0].filename, "audio.m4a");
  const row = (await db.query<{ transcribe_path: string | null; original_state: string | null }>(`select transcribe_path, original_state from public.sources where id = $1`, [sid])).rows[0];
  assert.deepEqual(row, { transcribe_path: null, original_state: null });
});

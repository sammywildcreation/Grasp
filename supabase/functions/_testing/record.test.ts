/**
 * A RECORDING takes the path an uploaded audio file takes, and nothing downstream knows it was made in the browser (Record, 11 Nov 2026).
 *
 * After Stop a recording is a source of kind "recording" with the recording as it was made (a WebM, no squeeze) as its transcription copy and the "what is this
 * about?" field in `subject_hint`. These scenarios run such a source through all four functions and pin that it behaves as audio does, and that the one thing
 * that is NEW in transcription (the subject reaching Groq as its prompt: the first time anything has filled `subject_hint`) is real. If a recording ever needs a
 * special case past Stop, that is the signal to stop and ask why.
 *
 * Proof that these notice a broken gate or prompt: `npm run mutate:glue record`.
 */
import assert from "node:assert/strict";
import { bootDb, call, seedAudio, settle, USER_A, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { SEGMENT_MS, seedRecording, transcriptOf } from "./recording-fixtures.ts";
import { support } from "./support.ts";
import { buildTranscriptUnits } from "../_shared/transcript-units.ts";
import { CARDS, QUIZ } from "../_shared/run-rig.mjs";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);
const COUNT = 60;
const DURATION = COUNT * SEGMENT_MS;
const seed = () => seedRecording(db, transcriptOf(COUNT), DURATION, "ready", "recording");
const BOUNDS = new Set(buildTranscriptUnits(transcriptOf(COUNT), { durationMs: DURATION }).map((u) => `${u.start_ms}-${u.end_ms}`));
const SUBJECT = "Impact measurement — Week 3";

/**
 * A recording as the browser leaves it (default plan): the recording as made is `raw_path` (saved first), the squeezed copy is what transcription reads, and the
 * listening copy is a third object. Exactly the three an uploaded audio file has, plus the raw one the function never reads.
 */
async function recordingSource(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], subjectHint: string | null) {
  const sid = await seedAudio(db, USER_A, { kind: "recording", subjectHint, storagePath: `${USER_A}/r/listen.webm`, title: "Recording, 10 Nov 17:05", size: 1_200_000 });
  await db.query(`update public.sources set transcribe_path = $2, raw_path = $3, mime_type = 'audio/webm;codecs=opus' where id = $1`, [sid, `${USER_A}/r/squeezed.ogg`, `${USER_A}/r/recording.webm`]);
  w.files.set(`sources/${USER_A}/r/squeezed.ogg`, new Uint8Array(4096).fill(9));
  w.files.set(`sources/${USER_A}/r/recording.webm`, new Uint8Array(8192).fill(7));
  return sid;
}

scenario("record: THE SUBJECT REACHES GROQ AS ITS PROMPT, and the squeezed copy is what is transcribed (the raw recording is saved beside it, never sent)", async ({ w }) => {
  const sid = await recordingSource(w, SUBJECT);
  w.claude = () => ({ text: "Measuring social impact" });
  const r = await call(w, "transcribe-source", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  assert.equal(w.groqCalls.length, 1);
  assert.equal(w.groqCalls[0].prompt, SUBJECT, "the 'what is this about?' field is Groq's prompt: where transcription goes wrong is proper nouns and technical words");
  assert.equal(w.groqCalls[0].filename, "audio.ogg", "the squeezed copy, the path uploaded audio takes");
  assert.equal(w.groqCalls[0].bytes, 4096, "and not the raw recording beside it (8192 bytes)");
  const t = await one<{ status: string; segments: unknown[] }>(`select status, segments from public.transcripts where source_id = $1`, [sid]);
  assert.equal(t?.status, "ready");
  assert.equal(t?.segments.length, 3);
  assert.equal((await one<{ status: string }>(`select status from public.sources where id = $1`, [sid]))?.status, "ready");
});

scenario("record: with the field EMPTY there is no prompt, and transcription is exactly as it was", async ({ w }) => {
  const sid = await recordingSource(w, null);
  w.claude = () => ({ text: "Measuring social impact" });
  const r = await call(w, "transcribe-source", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  assert.equal(w.groqCalls[0].prompt, null, "the field is optional: nothing is invented");
  assert.equal((await one<{ status: string }>(`select status from public.transcripts where source_id = $1`, [sid]))?.status, "ready");
});

scenario("record: a failed transcription can be started again on the same source, and the recording is still there to be read", async ({ w }) => {
  const sid = await recordingSource(w, SUBJECT);
  w.groq = () => ({ status: 500, body: { error: { message: "boom" } } });
  const first = await call(w, "transcribe-source", { sourceId: sid });
  assert.equal(first.status, 202);
  await settle();
  assert.equal((await one<{ status: string }>(`select status from public.sources where id = $1`, [sid]))?.status, "failed");
  assert.ok(w.files.has(`sources/${USER_A}/r/recording.webm`) && w.files.has(`sources/${USER_A}/r/squeezed.ogg`), "the saved recording was not touched by the failure");
  w.groq = () => ({ status: 200, body: JSON.parse(JSON.stringify({ text: " Hello there everyone and welcome.", language: "en", duration: 5, segments: [{ id: 0, start: 0, end: 5, text: " Hello there everyone and welcome.", avg_logprob: -0.1, compression_ratio: 1, no_speech_prob: 0.01 }], words: [] })) });
  w.claude = () => ({ text: "Welcome" });
  const again = await call(w, "transcribe-source", { sourceId: sid });
  assert.equal(again.status, 202, JSON.stringify(again.json));
  await settle();
  assert.equal((await one<{ status: string }>(`select status from public.transcripts where source_id = $1`, [sid]))?.status, "ready", "the retry is the same call that started it");
});

scenario("record: summary, quiz and flashcards of a recording cite TIME RANGES, never a page, and need no special case", async ({ w }) => {
  const sid = await seed();
  w.claude = (c: ClaudeCall): ClaudeReply => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "A plain overview." }) };
    const blocks = [...c.user.matchAll(/\[(c\d+)\]\n/g)];
    return { text: JSON.stringify({ sections: blocks.map((b) => ({ heading: `About ${b[1]}`, body: `${b[1]} is summarised here.`, chunk_id: b[1] })) }) };
  };
  assert.equal((await call(w, "generate-summary", { sourceId: sid })).status, 202);
  await settle();
  const sa = await activity(sid, "summary");
  assert.equal(sa.status, "ready", String(sa.error_message));
  const row = await one<{ sections: Array<{ cite: Record<string, number> }> }>(`select sections from public.summaries where activity_id = $1`, [sa.id]);
  assert.ok((row?.sections.length ?? 0) > 0);
  for (const s of row!.sections) assert.ok(BOUNDS.has(`${s.cite.start_ms}-${s.cite.end_ms}`) && !("page" in s.cite));

  w.claude = (c: ClaudeCall): ClaudeReply => ({ text: QUIZ.reply(QUIZ.parse(c.user) as never, () => "good") });
  const cap = await call(w, "generate-quiz", { sourceId: sid, action: "capacity" });
  assert.equal(cap.status, 200);
  assert.equal(cap.json.capacity, 10);
  assert.equal((await call(w, "generate-quiz", { sourceId: sid, title: "Q", count: 5, questionType: "mixed", difficulty: "mixed" })).status, 202);
  await settle();
  assert.equal((await activity(sid, "quiz")).status, "ready");

  w.claude = (c: ClaudeCall): ClaudeReply => ({ text: CARDS.reply(CARDS.parse(c.user) as never, () => "good") });
  assert.equal((await call(w, "generate-flashcards", { sourceId: sid, title: "Deck", count: 5 })).status, 202);
  await settle();
  const fa = await activity(sid, "flashcards");
  assert.equal(fa.status, "ready", String(fa.error_message));
  const cards = (await db.query<{ page: number | null; start_ms: number | null; end_ms: number | null }>(
    `select c.page, c.start_ms, c.end_ms from public.flashcards c join public.flashcard_sets z on z.run_id = c.run_id where z.activity_id = $1`, [fa.id])).rows;
  assert.equal(cards.length, 5);
  for (const c of cards) assert.ok(c.page === null && BOUNDS.has(`${c.start_ms}-${c.end_ms}`));
  assert.equal(await n(`select 1 from public.source_pages`), 0, "a recording never gets a row in source_pages");
});

scenario("record: a BARE WEBM as the transcription copy is still refused (Sam, 28 Oct), which is why the raw recording is saved beside the squeezed copy and not sent", async ({ w }) => {
  const sid = await seedAudio(db, USER_A, { kind: "recording", subjectHint: SUBJECT, storagePath: `${USER_A}/r/listen.webm` });
  await db.query(`update public.sources set transcribe_path = $2 where id = $1`, [sid, `${USER_A}/r/recording.webm`]);
  w.files.set(`sources/${USER_A}/r/recording.webm`, new Uint8Array(4096).fill(9));
  const r = await call(w, "transcribe-source", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  assert.equal(w.groqCalls.length, 0, "nothing reached Groq");
  const t = await one<{ status: string; error_code: string | null }>(`select status, error_code from public.transcripts where source_id = $1`, [sid]);
  assert.equal(t?.status, "failed");
  assert.equal(t?.error_code, "unsupported_file", "the rule that stands; `RECORDING_TRANSCRIBES_RAW` is off because of it");
});

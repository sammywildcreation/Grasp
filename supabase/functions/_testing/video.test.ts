/**
 * A VIDEO is audio with a picture, and nothing downstream may know the difference (video, 10 Nov 2026).
 *
 * The picture never reaches the server: the browser squeezes the SOUND and uploads that (and a thumbnail), so every Edge Function sees a
 * source with a transcript and times, exactly as for audio. The only thing that had to change in them is the gate that asks "does this
 * source have a transcript and times?", which said `kind === "audio"` and now asks `isTimedMedia(kind)`. These scenarios run a source of
 * kind `video` through all four functions and pin that it behaves as audio does: transcribed, summarised, quizzed and carded with TIME
 * RANGES (never a page), and that the gate is not a loophole (a document is still refused by transcription, and quiz and flashcards of a
 * video still take only the whole source).
 *
 * If a future change makes any of these need a special case for video, that is the signal to stop and ask why (the brief's own rule).
 * Proof that these notice a broken gate: `npm run mutate:glue video`.
 */
import assert from "node:assert/strict";
import { bootDb, call, seedAudio, seedDocument, settle, USER_A, type ClaudeCall, type ClaudeReply, type World } from "./harness.ts";
import { SEGMENT_MS, seedRecording, transcriptOf } from "./recording-fixtures.ts";
import { support } from "./support.ts";
import { buildTranscriptUnits, isTimedMedia } from "../_shared/transcript-units.ts";
import { CARDS, QUIZ } from "../_shared/run-rig.mjs";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);
const COUNT = 60; // ten minutes: five units
const DURATION = COUNT * SEGMENT_MS;
const seed = () => seedRecording(db, transcriptOf(COUNT), DURATION, "ready", "video");
const UNITS = buildTranscriptUnits(transcriptOf(COUNT), { durationMs: DURATION });
const BOUNDS = new Set(UNITS.map((u) => `${u.start_ms}-${u.end_ms}`));

scenario("video: the one predicate says audio, video and a recording are timed media, and nothing else is", async () => {
  assert.equal(isTimedMedia("audio"), true);
  assert.equal(isTimedMedia("video"), true);
  // CHANGED ON PURPOSE (11 Nov 2026, Record): "recording" joined the predicate when the Record tab was built, as its own comment promised, and nowhere else.
  assert.equal(isTimedMedia("recording"), true);
  for (const k of ["document", "link", "", null, undefined]) assert.equal(isTimedMedia(k as string), false, String(k));
});

/* ------------------------------------------------------------------------------------------ transcription */

scenario("video: its sound is transcribed exactly as audio is, and the source is ready with a duration", async ({ w }) => {
  const sid = await seedAudio(db, USER_A, { kind: "video", storagePath: `${USER_A}/v/listen.webm` });
  await db.query(`update public.sources set transcribe_path = $2 where id = $1`, [sid, `${USER_A}/v/squeezed.ogg`]);
  w.files.set(`sources/${USER_A}/v/squeezed.ogg`, new Uint8Array(2048).fill(7));
  w.claude = () => ({ text: "Measuring social impact" });
  const r = await call(w, "transcribe-source", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  assert.equal(w.groqCalls.length, 1, "the squeezed SOUND is what goes to Groq");
  assert.equal(w.groqCalls[0].filename, "audio.ogg");
  const t = await one<{ status: string; segments: unknown[] }>(`select status, segments from public.transcripts where source_id = $1`, [sid]);
  assert.equal(t?.status, "ready");
  assert.equal(t?.segments.length, 3);
  const s = await one<{ status: string; duration_ms: number | null }>(`select status, duration_ms from public.sources where id = $1`, [sid]);
  assert.equal(s?.status, "ready");
  assert.ok((s?.duration_ms ?? 0) > 0);
});

scenario("video: the gate is not a loophole: a document is still refused, and so is a kind that is not timed", async ({ w }) => {
  const doc = await seedDocument(db, USER_A, { kind: "document" });
  const a = await call(w, "transcribe-source", { sourceId: doc });
  assert.equal(a.status, 400);
  assert.equal(a.json.error, "transcribe-source does not handle document");
  const link = await seedAudio(db, USER_A, { kind: "link" });
  const b = await call(w, "transcribe-source", { sourceId: link });
  assert.equal(b.status, 400);
  assert.equal(b.json.error, "transcribe-source does not handle link");
});

/* ------------------------------------------------------------------------------------------ summary */

scenario("video summary: sections carry the time range of a real unit, never a page", async ({ w }) => {
  const sid = await seed();
  w.claude = (c: ClaudeCall): ClaudeReply => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "A plain overview of the whole video." }) };
    const blocks = [...c.user.matchAll(/\[(c\d+)\]\n/g)];
    return { text: JSON.stringify({ sections: blocks.map((b) => ({ heading: `About ${b[1]}`, body: `${b[1]} is summarised here in plain words.`, chunk_id: b[1] })) }) };
  };
  const r = await call(w, "generate-summary", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "ready", String(a.error_message));
  const row = await one<{ sections: Array<{ cite: Record<string, number> }> }>(`select sections from public.summaries where activity_id = $1`, [a.id]);
  assert.ok((row?.sections.length ?? 0) > 0);
  for (const s of row!.sections) {
    assert.deepEqual(Object.keys(s.cite).sort(), ["end_ms", "start_ms"], "a time range and nothing else");
    assert.ok(BOUNDS.has(`${s.cite.start_ms}-${s.cite.end_ms}`), "exactly one unit's");
  }
  assert.equal(await n(`select 1 from public.source_pages`), 0, "a video never gets a row in source_pages");
});

/* ------------------------------------------------------------------------------------------ quiz */

scenario("video quiz: capacity from the units for free, then questions cited by time; only the whole source", async ({ w }) => {
  const sid = await seed();
  const cap = await call(w, "generate-quiz", { sourceId: sid, action: "capacity" });
  assert.equal(cap.status, 200);
  assert.equal(cap.json.capacity, 10);
  assert.equal(w.claudeCalls.length, 0);

  const refused = await call(w, "generate-quiz", { sourceId: sid, title: "Q", count: 5, questionType: "mixed", difficulty: "mixed", scope: { kind: "section", from_page: 1, to_page: 2 } });
  assert.equal(refused.status, 400, "a section scope means nothing to a video");

  w.claude = (c: ClaudeCall): ClaudeReply => {
    const asked = QUIZ.parse(c.user) as Array<{ slot: number; kind: string; chunkId: string; text: string }>;
    return { text: QUIZ.reply(asked, () => "good") };
  };
  const r = await call(w, "generate-quiz", { sourceId: sid, title: "Quiz", count: 5, questionType: "mixed", difficulty: "mixed" });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await activity(sid, "quiz");
  assert.equal(a.status, "ready", String(a.error_message));
  const rows = (await db.query<{ cite: Record<string, number> }>(
    `select cite from public.quiz_questions q join public.quizzes z on z.run_id = q.run_id where z.activity_id = $1`, [a.id])).rows;
  assert.equal(rows.length, 5);
  for (const q of rows) {
    assert.deepEqual(Object.keys(q.cite).sort(), ["end_ms", "start_ms"]);
    assert.ok(BOUNDS.has(`${q.cite.start_ms}-${q.cite.end_ms}`));
  }
});

/* ------------------------------------------------------------------------------------------ flashcards */

scenario("video flashcards: cards carry a time range and a NULL page; only the whole source", async ({ w }) => {
  const sid = await seed();
  const cap = await call(w, "generate-flashcards", { sourceId: sid, action: "capacity" });
  assert.equal(cap.status, 200);
  assert.equal(cap.json.capacity, 10);
  const refused = await call(w, "generate-flashcards", { sourceId: sid, title: "Deck", count: 5, scope: { kind: "section", from_page: 1, to_page: 2 } });
  assert.equal(refused.status, 400);

  w.claude = (c: ClaudeCall): ClaudeReply => {
    const asked = CARDS.parse(c.user) as Array<{ slot: number; chunkId: string; text: string }>;
    return { text: CARDS.reply(asked, () => "good") };
  };
  const r = await call(w, "generate-flashcards", { sourceId: sid, title: "Deck", count: 5 });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await activity(sid, "flashcards");
  assert.equal(a.status, "ready", String(a.error_message));
  const rows = (await db.query<{ page: number | null; start_ms: number | null; end_ms: number | null }>(
    `select c.page, c.start_ms, c.end_ms from public.flashcards c join public.flashcard_sets z on z.run_id = c.run_id where z.activity_id = $1`, [a.id])).rows;
  assert.equal(rows.length, 5);
  for (const c of rows) {
    assert.equal(c.page, null, "never a page");
    assert.ok(BOUNDS.has(`${c.start_ms}-${c.end_ms}`));
  }
});

/* ------------------------------------------------------------------------------------------ a picked part */

scenario("video summary: a part picked on the player scopes the summary of a video exactly as it scopes audio's", async ({ w }) => {
  const sid = await seed();
  // The reader chose 2:00 to 6:00 with Select Part; the whole video is ten minutes.
  await db.query(`update public.sources set range_start_ms = 120000, range_end_ms = 360000 where id = $1`, [sid]);
  w.claude = (c: ClaudeCall): ClaudeReply => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "A plain overview of the part." }) };
    const blocks = [...c.user.matchAll(/\[(c\d+)\]\n/g)];
    return { text: JSON.stringify({ sections: blocks.map((b) => ({ heading: `About ${b[1]}`, body: `${b[1]} is summarised here in plain words.`, chunk_id: b[1] })) }) };
  };
  const r = await call(w, "generate-summary", { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  const a = await activity(sid, "summary");
  assert.equal(a.status, "ready", String(a.error_message));
  const row = await one<{ sections: Array<{ cite: { start_ms: number; end_ms: number } }> }>(`select sections from public.summaries where activity_id = $1`, [a.id]);
  assert.ok((row?.sections.length ?? 0) > 0);
  for (const s of row!.sections) {
    assert.ok(s.cite.start_ms >= 120_000 - 1500 && s.cite.end_ms <= 360_000 + 1500, `${s.cite.start_ms}-${s.cite.end_ms} is outside the part`);
  }
  assert.ok(row!.sections.length < 5, "fewer sections than the five units of the whole video");
  const sent = w.claudeCalls.map((c) => c.user).join("\n");
  assert.ok(!sent.includes("Segment 40 "), "the model was never shown a segment from outside the part");
});

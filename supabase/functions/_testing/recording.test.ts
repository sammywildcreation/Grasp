/**
 * A summary of a RECORDING, through the real `generate-summary/index.ts` and the same harness as the documents.
 *
 * The summary machinery is page-shaped and is not changed for audio (see `_shared/transcript-units.ts`). What these
 * tests pin is the boundary that makes that safe: the run is fed the transcript as numbered units, and what reaches the
 * database is real time ranges, never a unit number, never a `page`. They assert on EVERY write the function made
 * (`w.writes`), not only on the final rows, because a unit number stored for a moment and overwritten later is still
 * a unit number that a reader's live view could have been shown.
 *
 * Proof that these would notice a broken seam: `npm run mutate:glue recording`.
 */
import assert from "node:assert/strict";
import { bootDb, call, settle, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { SEGMENT_MS, seedRecording as seedRecordingIn, transcriptOf } from "./recording-fixtures.ts";
import { support } from "./support.ts";
import { buildTranscriptUnits, TRANSCRIPT_UNIT_WINDOW_MS } from "../_shared/transcript-units.ts";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);
const FN = "generate-summary" as const;

type Cite = { start_ms: number; end_ms: number };
type Sections = Array<{ heading: string; body: string; cite: Cite & { page?: number } }>;

const seedRecording = (segments: unknown[], durationMs: number | null, status = "ready") => seedRecordingIn(db, segments, durationMs, status);

/**
 * The fake model for a recording: one section per chunk it is shown, unless the chunk is marked quiet. A chunk marked pagey
 * gets a section whose body names a page number (in the main pass, and in the sweep too unless `pageNamingOnce`).
 */
function responder(over: { quietAnswersNull?: boolean; pageNamingOnce?: boolean; overviewNamesPage?: boolean; pageIn?: "body" | "heading" } = {}): (c: ClaudeCall) => ClaudeReply {
  const section = (chunk: string, text = "") => ({
    heading: text.includes("[pagey]") && over.pageIn === "heading" ? "Page 4: the idea" : `About ${chunk}`,
    body: text.includes("[pagey]") && over.pageIn !== "heading" ? "On page 4 the speaker explains the idea in plain words." : `${chunk} is summarised here in plain words.`,
    chunk_id: chunk,
  });
  const swept = (c: ClaudeCall) => !c.system.includes("You summarise study material");
  const naming = (c: ClaudeCall) => !(over.pageNamingOnce && swept(c));
  const clean = (text: string, c: ClaudeCall) => (naming(c) ? text : text.replace(/\[pagey\] /g, ""));
  return (c) => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) {
      return { text: JSON.stringify({ overview: over.overviewNamesPage ? "See page 2 for the whole picture of the talk." : "A plain overview of the whole recording." }) };
    }
    if (c.system.includes("grouped under page headings")) {
      const groups = [...c.user.matchAll(/=== Page (\d+) ===\n\[(c\d+)\]\n([\s\S]*?)(?=\n=== Page|$)/g)].map((m) => ({ page: Number(m[1]), chunk: m[2], text: m[3] }));
      return { text: JSON.stringify({ pages: groups.map(({ page, chunk, text }) => ({ page, section: over.quietAnswersNull === false ? section(chunk, clean(text, c)) : null })) }) };
    }
    const one = c.system.match(/chunks that make up page (\d+) of a document/);
    if (one) {
      const m = c.user.match(/\[(c\d+)\]\n([\s\S]*)/)!;
      return { text: JSON.stringify({ sections: over.quietAnswersNull === false ? [section(m[1], clean(m[2], c))] : [] }) };
    }
    const blocks = [...c.user.matchAll(/\[(c\d+)\]\n([\s\S]*?)(?=\n\n\[c\d+\]\n|$)/g)];
    return { text: JSON.stringify({ sections: blocks.filter((b) => !b[2].includes("[quiet]")).map((b) => section(b[1], b[2])) }) };
  };
}

const summaryOf = async (sid: string) => {
  const a = await activity(sid, "summary");
  const row = await one<{ overview: string; sections: Sections }>(`select overview, sections from public.summaries where activity_id = $1`, [a.id]);
  return { a, sections: row?.sections ?? [] };
};

async function run(w: Parameters<Parameters<typeof scenario>[1]>[0]["w"], sid: string) {
  const r = await call(w, FN, { sourceId: sid });
  assert.equal(r.status, 202, JSON.stringify(r.json));
  await settle();
  return summaryOf(sid);
}

/** Every body the function wrote to a table, parsed. */
const writesTo = (w: { writes: Array<{ table: string; body: string }> }, table: string) =>
  w.writes.filter((x) => x.table === table).map((x) => x.body);

const EXPECTED_UNITS = (count: number, durationMs: number) =>
  buildTranscriptUnits(transcriptOf(count), { durationMs });

/* ------------------------------------------------------------------------------------------ the happy path */

scenario("recording summary: sections are stored as the time ranges of real units, never as a page", async ({ w }) => {
  const COUNT = 60; // ten minutes: five units
  const DURATION = COUNT * SEGMENT_MS;
  const sid = await seedRecording(transcriptOf(COUNT), DURATION);
  w.claude = responder();
  const { a, sections } = await run(w, sid);

  assert.equal(a.status, "ready", String(a.error_message));
  assert.ok(sections.length > 0);
  const units = EXPECTED_UNITS(COUNT, DURATION);
  assert.equal(units.length, 5);
  const boundaries = new Set(units.map((u) => `${u.start_ms}-${u.end_ms}`));
  for (const s of sections) {
    assert.deepEqual(Object.keys(s.cite).sort(), ["end_ms", "start_ms"], "a cite is a time range and nothing else");
    assert.ok(boundaries.has(`${s.cite.start_ms}-${s.cite.end_ms}`), "the range is exactly one unit's");
    assert.ok(s.cite.start_ms >= 0 && s.cite.end_ms <= DURATION, "every stored time lies inside the recording");
  }
  assert.deepEqual(
    sections.map((s) => s.cite.start_ms),
    [...sections.map((s) => s.cite.start_ms)].sort((x, y) => x - y),
    "sections come out in the order of the recording",
  );
  assert.equal(new Set(sections.map((s) => s.cite.start_ms)).size, units.length, "every unit is represented");
});

/** No write to `activities` may carry a unit number, however briefly: a live view could have been shown it. */
function assertNoUnitNumbersWritten(w: { writes: Array<{ table: string; body: string }> }) {
  for (const body of writesTo(w, "summaries")) {
    assert.ok(!/"page"/.test(body), `a summaries write carried a page: ${body.slice(0, 200)}`);
  }
  for (const body of writesTo(w, "activities")) {
    const rows = JSON.parse(body);
    for (const r of Array.isArray(rows) ? rows : [rows]) {
      if ("phase_pages" in r) assert.equal(r.phase_pages, null, "phase_pages holds unit numbers, so a recording never writes one");
    }
  }
}

scenario("recording summary: no write the function made ever carries a page or a unit number", async ({ w }) => {
  const sid = await seedRecording(transcriptOf(60), 600_000);
  w.claude = responder();
  await run(w, sid);
  assertNoUnitNumbersWritten(w);
  assert.equal(await n(`select 1 from public.source_pages`), 0, "a recording never gets a row in source_pages");
  const a = await activity(sid, "summary");
  assert.equal(a.phase, null);
});

scenario("recording summary: the sweep's heartbeat names no unit either (it is the write that used to carry one)", async ({ w }) => {
  const sid = await seedRecording(transcriptOf(60, (i) => i >= 24 && i < 36), 600_000);
  w.claude = responder();
  await run(w, sid);
  const covering = writesTo(w, "activities").filter((b) => /"phase":"covering"/.test(b));
  assert.ok(covering.length > 0, "the sweep ran and wrote its heartbeat, so this checks something");
  assertNoUnitNumbersWritten(w);
});

scenario("recording summary: the unit the model cited is the unit whose time is stored (the chunk's own stretch)", async ({ w }) => {
  const COUNT = 60;
  const sid = await seedRecording(transcriptOf(COUNT), COUNT * SEGMENT_MS);
  // The model is shown one chunk id per chunk. It cites the LAST chunk it is shown: whatever unit that chunk came from.
  w.claude = (c) => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "ok" }) };
    const ids = [...c.user.matchAll(/\[(c\d+)\]/g)].map((m) => m[1]);
    return { text: JSON.stringify({ sections: ids.map((id) => ({ heading: id, body: `Written about ${id}.`, chunk_id: id })) }) };
  };
  const { sections } = await run(w, sid);
  // Which segment numbers a chunk's text names tells which unit it was cut from; the stored range must contain them.
  const chunkText = new Map<string, string>();
  for (const c of w.claudeCalls) for (const m of c.user.matchAll(/\[(c\d+)\]\n([^[]*)/g)) chunkText.set(m[1], m[2]);
  for (const s of sections) {
    const text = chunkText.get(s.heading)!;
    const first = Number(text.match(/Segment (\d+)/)![1]);
    assert.ok(first * SEGMENT_MS >= s.cite.start_ms && first * SEGMENT_MS < s.cite.end_ms, `chunk ${s.heading} starts at segment ${first}, outside its stored range`);
  }
});

/* ---------------------------------------------------------------------------------------- the gaps */

scenario("recording summary: a stretch the model leaves out is named by its TIMES, in the error message and nowhere as a page", async ({ w }) => {
  // Segments 24-35 are the third unit (4:00 to 6:00), and the model has nothing to say about them, even when asked alone.
  const sid = await seedRecording(transcriptOf(60, (i) => i >= 24 && i < 36), 600_000);
  w.claude = responder();
  const { a, sections } = await run(w, sid);

  assert.equal(a.status, "partial");
  assert.equal(a.error_code, "pages_not_summarised", "asked directly, and the stretch plainly has words in it: a claim about us, not about the recording");
  assert.equal(a.error_message, "Parts not covered: 4:00–6:00");
  assert.ok(!sections.some((s) => s.cite.start_ms === 240_000), "nothing is stored for the stretch that was left out");
  for (const body of writesTo(w, "activities")) assert.ok(!/Pages not covered/.test(body), "the page wording never reaches the database for a recording");
  assertNoUnitNumbersWritten(w);
});

scenario("recording summary: a resume prunes from the cursor in UNITS, keeps what worked, and stores nothing twice", async ({ w }) => {
  const COUNT = 120; // twenty minutes: ten units, thirty chunks
  const DURATION = COUNT * SEGMENT_MS;
  const sid = await seedRecording(transcriptOf(COUNT), DURATION);
  const real = responder();

  // The clean run, for what a finished summary of this recording looks like.
  w.claude = real;
  const clean = await run(w, sid);
  const cleanStarts = clean.sections.map((s) => s.cite.start_ms);

  // A run that is cut short on its second batch, then resumed.
  const sid2 = await seedRecording(transcriptOf(COUNT), DURATION);
  let mains = 0;
  w.claude = (c) => (c.system.includes("You summarise study material") && ++mains === 2 ? { status: 429, body: "scripted" } : real(c));
  const first = await run(w, sid2);
  assert.equal(first.a.status, "partial");
  assert.equal(first.a.error_code, "generation_rate_limited");
  assert.equal(first.a.resume_cursor, 8);

  w.claude = real;
  const callsBefore = w.claudeCalls.length;
  const second = await run(w, sid2);
  assert.equal(second.a.status, "ready", String(second.a.error_message));
  assert.deepEqual(second.sections.map((s) => s.cite.start_ms), cleanStarts, "the resumed summary is the clean one: same ranges, none twice");
  assert.equal(
    w.claudeCalls.slice(callsBefore).filter((c) => /chunks that make up page|grouped under page headings/.test(c.system)).length,
    0,
    "the first batch was kept, not wiped and re-swept",
  );
});

/* ------------------------------------------------------------------------------------- the edges */

scenario("recording summary: a very short recording is one unit, and its summary cites the whole of it", async ({ w }) => {
  const sid = await seedRecording(transcriptOf(5), 50_000);
  w.claude = responder();
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  assert.ok(sections.length > 0);
  for (const s of sections) assert.deepEqual({ start_ms: s.cite.start_ms, end_ms: s.cite.end_ms }, { start_ms: 0, end_ms: 50_000 });
});

scenario("recording summary: a recording with no transcript text fails as no_text, like a document with none", async ({ w }) => {
  const sid = await seedRecording([], 60_000);
  w.claude = responder();
  const { a } = await run(w, sid);
  assert.equal(a.status, "failed");
  assert.equal(a.error_code, "no_text");
  assert.equal(w.claudeCalls.length, 0);
});

scenario("recording summary: the unit window is read once from the shared constant (a unit is about two minutes)", async () => {
  assert.equal(TRANSCRIPT_UNIT_WINDOW_MS, 120_000);
});

/* --------------------------------------------------------- the page-wording guard for the summary (7 Nov) */

const storedBodies = (w: { writes: Array<{ table: string; body: string }> }) =>
  writes(w, "summaries").flatMap((b) => [JSON.parse(b)].flat()).flatMap((r) => (Array.isArray(r.sections) ? r.sections : []));
const writes = (w: { writes: Array<{ table: string; body: string }> }, table: string) => w.writes.filter((x) => x.table === table && x.body).map((x) => x.body);

scenario("recording summary: a section whose prose names a page is never stored; the sweep asks about its unit again and recovers it", async ({ w }) => {
  // Segments 12-23 are the second unit (2:00 to 4:00): the main pass writes a page number there, the sweep does not.
  const sid = await seedRecording(transcriptOf(60, () => false, (i) => i >= 12 && i < 24), 600_000);
  w.claude = responder({ pageNamingOnce: true, quietAnswersNull: false });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  for (const body of storedBodies(w).map((s: { body: string; heading: string }) => `${s.heading} ${s.body}`)) {
    assert.ok(!/\bpages?\b/i.test(body), `a stored section named a page: ${body}`);
  }
  assert.ok(sections.some((s) => s.cite.start_ms === 120_000), "the second unit is covered, by the sweep");
  assert.ok(w.claudeCalls.some((c) => /chunks that make up page|grouped under page headings/.test(c.system)), "it was swept, so the guard is what sent it there");
});

scenario("recording summary: a unit whose section keeps naming a page is NOT called covered: partial, and named by its times", async ({ w }) => {
  const sid = await seedRecording(transcriptOf(60, () => false, (i) => i >= 12 && i < 24), 600_000);
  w.claude = responder({ quietAnswersNull: false });
  const { a, sections } = await run(w, sid);
  assert.equal(a.status, "partial", "the section was refused at the write, so the unit is not covered, and the run must not say it is");
  assert.equal(a.error_code, "pages_not_summarised");
  assert.equal(a.error_message, "Parts not covered: 2:00–4:00");
  assert.ok(!sections.some((s) => s.cite.start_ms === 120_000));
  for (const s of storedBodies(w)) assert.ok(!/\bpages?\b/i.test(`${s.heading} ${s.body}`));
});

scenario("recording summary: an overview that names a page is stored as nothing, and the summary still finishes", async ({ w }) => {
  const sid = await seedRecording(transcriptOf(60), 600_000);
  w.claude = responder({ overviewNamesPage: true });
  const { a } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  const row = await one<{ overview: string }>(`select overview from public.summaries where activity_id = $1`, [a.id]);
  assert.equal(row?.overview, "");
  for (const body of writes(w, "summaries")) assert.ok(!/page 2/i.test(body));
});

scenario("recording summary: a HEADING that names a page is refused as well as a body", async ({ w }) => {
  const sid = await seedRecording(transcriptOf(60, () => false, (i) => i >= 12 && i < 24), 600_000);
  w.claude = responder({ pageIn: "heading", pageNamingOnce: true, quietAnswersNull: false });
  const { a } = await run(w, sid);
  assert.equal(a.status, "ready", String(a.error_message));
  for (const s of storedBodies(w)) assert.ok(!/\bpages?\b/i.test(`${s.heading} ${s.body}`), s.heading);
});

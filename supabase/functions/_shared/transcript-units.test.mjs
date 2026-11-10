import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  buildTranscriptUnits, clock, describeUnitTimes, unitOfTimeRange, unitsAsPages, unitTimeRange,
  TRANSCRIPT_UNIT_MIN_TAIL_MS, TRANSCRIPT_UNIT_WINDOW_MS,
} from "./transcript-units.ts";
import {
  activityWriteWithoutUnits, namesAPageNumber, recordingDb, sectionsToTimes, sectionsToUnits,
} from "./transcript-store.ts";

const seg = (i, len = 10_000, text = `Sentence number ${i} is spoken here.`) => ({ id: i, text, start_ms: i * len, end_ms: (i + 1) * len });
const many = (count, len) => Array.from({ length: count }, (_, i) => seg(i, len));

test("a unit never splits a segment: every segment's text sits whole inside exactly one unit", () => {
  const segments = many(97, 7_300);
  const units = buildTranscriptUnits(segments);
  for (const s of segments) {
    const holding = units.filter((u) => u.text.includes(s.text));
    assert.equal(holding.length, 1, `segment ${s.id} is whole in exactly one unit`);
    const u = holding[0];
    assert.ok(s.start_ms >= u.start_ms && s.end_ms <= u.end_ms, "and its times lie inside that unit's range");
  }
  // And the units reassemble the transcript exactly: nothing lost, nothing repeated, order kept.
  assert.equal(units.map((u) => u.text).join(" "), segments.map((s) => s.text).join(" "));
});

test("a segment longer than the whole window is a unit of its own, uncut", () => {
  const long = { id: 1, text: "A very long single utterance.", start_ms: 10_000, end_ms: 10_000 + 3 * TRANSCRIPT_UNIT_WINDOW_MS };
  const units = buildTranscriptUnits([seg(0, 10_000), long, { id: 2, text: "After it.", start_ms: long.end_ms, end_ms: long.end_ms + 60_000 }]);
  const holding = units.filter((u) => u.text.includes(long.text));
  assert.equal(holding.length, 1);
  assert.equal(holding[0].text, long.text, "alone in its unit, not welded to its neighbours");
});

test("units are about the window long, and numbered from 1 without gaps", () => {
  const units = buildTranscriptUnits(many(120, 10_000));
  assert.deepEqual(units.map((u) => u.n), units.map((_, i) => i + 1));
  for (const u of units.slice(0, -1)) assert.ok(u.end_ms - u.start_ms <= TRANSCRIPT_UNIT_WINDOW_MS);
  assert.equal(units.length, 10);
});

test("numbering is stable: the same transcript gives identical units on every run, whatever order it arrives in", () => {
  const segments = many(64, 9_100);
  const a = buildTranscriptUnits(segments);
  const b = buildTranscriptUnits(JSON.parse(JSON.stringify(segments)));
  const c = buildTranscriptUnits([...segments].reverse());
  assert.deepEqual(b, a);
  assert.deepEqual(c, a, "a transcript saved out of order is cut the same way");
});

test("every unit's time lies inside the recording's real duration, and nothing starts after it ended", () => {
  const segments = many(40, 10_000); // ends at 400s
  const duration = 395_000; // Groq reported a little less than the last segment's end
  const units = buildTranscriptUnits(segments, { durationMs: duration });
  for (const u of units) {
    assert.ok(u.start_ms >= 0 && u.end_ms <= duration && u.start_ms < u.end_ms, `${u.start_ms}-${u.end_ms}`);
  }
  const past = buildTranscriptUnits([...segments, { id: 99, text: "Beyond the end.", start_ms: 900_000, end_ms: 905_000 }], { durationMs: duration });
  assert.ok(!past.some((u) => u.text.includes("Beyond the end.")), "a segment that begins after the recording ended is dropped");
});

test("a very short transcript is one sensible unit, not a nonsense one", () => {
  const one = buildTranscriptUnits([seg(0, 4_000), seg(1, 4_000)]);
  assert.equal(one.length, 1);
  assert.equal(one[0].n, 1);
  assert.deepEqual([one[0].start_ms, one[0].end_ms], [0, 8_000]);
  assert.deepEqual(buildTranscriptUnits([]), []);
  assert.deepEqual(buildTranscriptUnits(undefined), []);
  assert.deepEqual(buildTranscriptUnits("not segments"), []);
});

test("a tail shorter than a quarter of the window is folded into the unit before it, not left as a unit of one sentence", () => {
  // 12 ten-second segments fill the first unit exactly (120s); the 13th is 10s of tail.
  const units = buildTranscriptUnits(many(13, 10_000));
  assert.equal(units.length, 1, "the 10s tail is part of the unit before");
  assert.equal(units[0].end_ms, 130_000);
  // A tail at or over the floor stands alone.
  const standing = buildTranscriptUnits(many(15, 10_000));
  assert.equal(standing.length, 2);
  assert.ok(standing[1].end_ms - standing[1].start_ms >= TRANSCRIPT_UNIT_MIN_TAIL_MS);
});

test("segments with no words, no times or impossible times are skipped, not turned into units", () => {
  const units = buildTranscriptUnits([
    seg(0), { id: 1, text: "   ", start_ms: 10_000, end_ms: 20_000 },
    { id: 2, text: "No times." }, { id: 3, text: "Backwards.", start_ms: 50_000, end_ms: 40_000 },
    { id: 4, text: "Negative.", start_ms: -5, end_ms: 10 }, null, 7,
  ]);
  assert.equal(units.length, 1);
  assert.equal(units[0].text, seg(0).text);
});

test("unitsAsPages is the shape the page-shaped machinery reads, and says nothing else", () => {
  const units = buildTranscriptUnits(many(30, 10_000));
  const pages = unitsAsPages(units);
  assert.deepEqual(pages.map((p) => p.page), units.map((u) => u.n));
  assert.deepEqual(Object.keys(pages[0]).sort(), ["page", "text"]);
});

test("a unit number resolves to its time range, and an unknown one to nothing", () => {
  const units = buildTranscriptUnits(many(30, 10_000));
  assert.deepEqual(unitTimeRange(units, 2), { start_ms: units[1].start_ms, end_ms: units[1].end_ms });
  assert.equal(unitTimeRange(units, 99), null);
  assert.equal(unitTimeRange(units, "2"), null);
  assert.equal(unitTimeRange(units, undefined), null);
});

test("a stored range maps back to the unit that holds its start, even under a different window", () => {
  const units = buildTranscriptUnits(many(120, 10_000));
  for (const u of units) assert.equal(unitOfTimeRange(units, { start_ms: u.start_ms, end_ms: u.end_ms }), u.n);
  // A range written under a 60s window: its start still lands in the unit that now holds it.
  const old = buildTranscriptUnits(many(120, 10_000), { windowMs: 60_000 });
  for (const o of old) {
    const n = unitOfTimeRange(units, { start_ms: o.start_ms, end_ms: o.end_ms });
    const u = units.find((x) => x.n === n);
    assert.ok(o.start_ms >= u.start_ms && o.start_ms < u.end_ms);
  }
  // Containing is not the same as nearest: 100s is in the first unit (0-120s) but is closer to the second's start.
  assert.equal(unitOfTimeRange(units, { start_ms: 100_000, end_ms: 150_000 }), 1);
  assert.equal(unitOfTimeRange([], { start_ms: 0 }), null);
  assert.equal(unitOfTimeRange(units, { page: 3 }), null);
});

test("sections go to times before they are stored, and back to units when the glue reads them; nothing is lost either way", () => {
  const units = buildTranscriptUnits(many(60, 10_000));
  const sections = [
    { heading: "A", body: "a", cite: { page: 1 } },
    { heading: "B", body: "b", cite: { page: 3 } },
  ];
  const stored = sectionsToTimes(units, sections);
  for (const s of stored) assert.deepEqual(Object.keys(s.cite).sort(), ["end_ms", "start_ms"], "never a page");
  assert.deepEqual(stored[1].cite, { start_ms: units[2].start_ms, end_ms: units[2].end_ms });
  assert.deepEqual(sectionsToUnits(units, stored), sections, "the glue sees the unit numbers it counts in");
});

test("a section citing a unit that does not exist is an error, never a silent skip or a stored page", () => {
  const units = buildTranscriptUnits(many(30, 10_000));
  assert.throws(() => sectionsToTimes(units, [{ heading: "x", body: "y", cite: { page: 99 } }]), /not a unit of this recording/);
  assert.throws(() => sectionsToTimes(units, [{ heading: "x", body: "y" }]), /not a unit/);
});

test("a write to activities never carries a unit number: phase_pages is dropped and the gap is named by its times", () => {
  const units = buildTranscriptUnits(many(120, 10_000)); // ten units
  const out = activityWriteWithoutUnits(units, { phase: "covering", phase_pages: [3, 4] });
  assert.equal(out.phase, "covering");
  assert.equal(out.phase_pages, null);
  assert.equal(activityWriteWithoutUnits(units, { phase_pages: null }).phase_pages, null);
  assert.equal(activityWriteWithoutUnits(units, { status: "ready" }).phase_pages, undefined, "a write without the field is left without it");
  const msg = activityWriteWithoutUnits(units, { error_message: "Pages not covered: 3, 5" }).error_message;
  assert.equal(msg, `Parts not covered: ${clock(units[2].start_ms)}–${clock(units[2].end_ms)}, ${clock(units[4].start_ms)}–${clock(units[4].end_ms)}`);
  assert.ok(!/page/i.test(msg));
  assert.equal(activityWriteWithoutUnits(units, { error_message: "Anthropic said no" }).error_message, "Anthropic said no", "other messages pass through");
});

test("clock and describeUnitTimes read like a player", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(125_000), "2:05");
  assert.equal(clock(3_725_000), "1:02:05");
  const units = buildTranscriptUnits(many(30, 10_000));
  assert.equal(describeUnitTimes(units, [2, 99]), "2:00–4:00");
});

test("recordingDb answers source_pages from the units without reading the table", async () => {
  const units = buildTranscriptUnits(many(30, 10_000));
  let touched = [];
  const raw = { from: (t) => { touched.push(t); return {}; }, other: () => "kept" };
  const db = recordingDb(raw, units);
  const { data } = await db.from("source_pages").select("page, text").eq("source_id", "x").order("page");
  assert.deepEqual(data.map((p) => p.page), units.map((u) => u.n));
  assert.deepEqual(touched, [], "the real table was never asked");
  assert.equal(db.other(), "kept", "anything else on the client is the real client");
});

test("the Edge Function hands a recording the translated client and a document the real one", () => {
  const src = fs.readFileSync(new URL("../generate-summary/index.ts", import.meta.url), "utf8");
  assert.match(src, /job\.recording \? recordingDb\(rawDb,/, "a recording's run is wrapped");
  assert.match(src, /: rawDb;/, "and a document's is not");
  // CHANGED ON PURPOSE (10 Nov 2026): the job also carries the part of the recording the reader picked, read once at the start, so a
  // handover cuts the transcript as the run it continues. Still audio only, and a document's job has neither flag nor range.
  // CHANGED ON PURPOSE (10 Nov 2026, video): audio and video are both timed media, asked through the one predicate (`isTimedMedia`), so the gates cannot disagree.
  assert.match(src, /isTimedMedia\(source\.kind\) \? \{ recording: true, range \} : \{\}/, "only a timed source starts a recording's run, and carries its range");
});

test("the window is written once: no other file in the Edge Functions carries its own copy of the number", () => {
  const units = fs.readFileSync(new URL("./transcript-units.ts", import.meta.url), "utf8");
  assert.equal((units.match(/120_000|120000/g) ?? []).length, 1);
  const store = fs.readFileSync(new URL("./transcript-store.ts", import.meta.url), "utf8");
  assert.ok(!/120_?000/.test(store));
});

test("a question names a page number when its own prose does: digits, words, 'page number', plural; the speaker's quote is not checked", () => {
  const q = (over = {}) => ({ stem: "What is described?", explanation: "Because.", options: [{ text: "One" }, { text: "Two" }], ...over });
  assert.equal(namesAPageNumber(q()), false);
  for (const stem of ["On page 3, what is said?", "On Page 12 the speaker", "See page number 4.", "Pages 3-4 cover it", "On page three the speaker", "On page #7"]) {
    assert.equal(namesAPageNumber(q({ stem })), true, stem);
  }
  assert.equal(namesAPageNumber(q({ explanation: "As stated on page 9." })), true, "the explanation is checked");
  assert.equal(namesAPageNumber(q({ options: [{ text: "Page 2" }, { text: "Two" }] })), true, "and so are the options");
  for (const stem of ["What did they say about pagination?", "The homepage 3 times", "How many pages does the speaker mention reading?", "What is the page for?"]) {
    assert.equal(namesAPageNumber(q({ stem })), false, stem);
  }
  assert.equal(namesAPageNumber({ ...q(), evidence: [{ text: "Turn to page 3." }] }), false, "the speaker's own words may say it");
});

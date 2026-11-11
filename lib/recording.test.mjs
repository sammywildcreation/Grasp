/**
 * Recording, the decisions that are not the microphone (Record, 11 Nov 2026). What the real browser writes is measured in `npm run check:recording`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cleanSubject, defaultRecordingTitle, extensionForMime, formatClock, pickRecorderMime, planTranscription, RAW_TRANSCRIBE_MAX_BYTES, RECORDER_AUDIO_CONSTRAINTS,
  RECORDER_MIME_PREFERENCE, RECORDING_BITRATE, RECORDING_MAX_MS, RECORDING_TRANSCRIBES_RAW, RECORDING_WARN_BEFORE_MS, SUBJECT_MAX_CHARS,
} from "./recording.ts";
import { MAX_AUDIO_BYTES } from "./upload.ts";
import { MAX_AUDIO_DURATION_MS } from "./squeeze.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("THE TWO-HOUR CAP applies to a recording: the same constant the upload's length check uses, not a copy of it", () => {
  assert.equal(RECORDING_MAX_MS, MAX_AUDIO_DURATION_MS);
  assert.equal(RECORDING_MAX_MS, 2 * 60 * 60 * 1000);
  assert.ok(RECORDING_WARN_BEFORE_MS > 0 && RECORDING_WARN_BEFORE_MS < RECORDING_MAX_MS / 4);
  assert.ok(!/7_?200_?000/.test(read("./recording.ts")), "no second copy of the number");
});

test("two hours at the asked bitrate fits under Groq's cap WITH the margin the raw rule keeps, so a recording can be the transcription copy", () => {
  const twoHours = (RECORDING_BITRATE / 8) * (RECORDING_MAX_MS / 1000);
  assert.ok(twoHours < RAW_TRANSCRIBE_MAX_BYTES, `${twoHours} against ${RAW_TRANSCRIBE_MAX_BYTES}`);
  assert.ok(twoHours * 1.09 < RAW_TRANSCRIBE_MAX_BYTES, "even with WebM's measured 9% of framing on top");
  assert.equal(RAW_TRANSCRIBE_MAX_BYTES, MAX_AUDIO_BYTES - 1024 * 1024);
  assert.equal(RECORDER_AUDIO_CONSTRAINTS.channelCount, 1, "mono: speech needs no more and it halves the bytes");
});

test("the recorder's type: WebM/Opus first (Groq lists webm and ogg), then Ogg, then MP4; empty when it knows none, so the browser chooses", () => {
  assert.equal(pickRecorderMime(() => true), "audio/webm;codecs=opus");
  assert.equal(pickRecorderMime((t) => t === "audio/mp4"), "audio/mp4", "Safari");
  assert.equal(pickRecorderMime((t) => t.startsWith("audio/ogg")), "audio/ogg;codecs=opus");
  assert.equal(pickRecorderMime(() => false), "");
  assert.deepEqual([...RECORDER_MIME_PREFERENCE].slice(0, 1), ["audio/webm;codecs=opus"]);
});

test("the extension Groq reads the format from, and null for what it cannot read", () => {
  assert.equal(extensionForMime("audio/webm;codecs=opus"), "webm");
  assert.equal(extensionForMime("AUDIO/WEBM"), "webm");
  assert.equal(extensionForMime("audio/ogg;codecs=opus"), "ogg");
  assert.equal(extensionForMime("audio/mp4"), "m4a");
  assert.equal(extensionForMime("audio/x-m4a"), "m4a");
  for (const bad of ["", "audio/wav", "audio/mpeg", "video/mp4", "application/octet-stream"]) assert.equal(extensionForMime(bad), null, bad);
});

test("THE PLAN is made on the REAL blob: squeezed by default; as recorded ONLY when the switch is on, the type is one Groq reads and it fits with margin", () => {
  assert.equal(RECORDING_TRANSCRIBES_RAW, false, "OFF: the function refuses a bare .webm (Sam, 28 Oct) and Groq's acceptance of this WebM has not been seen");
  assert.deepEqual(planTranscription({ size: 20_000_000, type: "audio/webm;codecs=opus" }), { from: "squeezed", why: "switch_off" }, "the default plan");
  // With the switch on (the way to halve the upload, once the function accepts a webm):
  assert.deepEqual(planTranscription({ size: 20_000_000, type: "audio/webm;codecs=opus" }, true), { from: "raw", ext: "webm" });
  assert.deepEqual(planTranscription({ size: RAW_TRANSCRIBE_MAX_BYTES, type: "audio/mp4" }, true), { from: "raw", ext: "m4a" }, "exactly at the margin still fits");
  assert.deepEqual(planTranscription({ size: RAW_TRANSCRIBE_MAX_BYTES + 1, type: "audio/webm" }, true), { from: "squeezed", why: "too_big" });
  assert.deepEqual(planTranscription({ size: 1000, type: "audio/wav" }, true), { from: "squeezed", why: "unknown_type" });
  assert.deepEqual(planTranscription({ size: 0, type: "audio/webm" }, true), { from: "squeezed", why: "empty" });
  assert.deepEqual(planTranscription({ size: 1000, type: "audio/webm" }, false), { from: "squeezed", why: "switch_off" });
});

test("THE FUNCTION STILL REFUSES A BARE WEBM, as Sam ruled on 28 Oct: nothing about recording overturned it (and so the switch above is off)", () => {
  const t = read("../supabase/functions/_shared/transcription.ts");
  assert.match(t, /export const AUDIO_EXTENSIONS = \["mp3", "m4a", "wav", "flac", "ogg", "mpga"\] as const;/);
  assert.ok(!/AUDIO_EXTENSIONS = [^;]*webm/.test(t));
  assert.match(t, /no video containers and no bare webm/);
  assert.match(read("./recording.ts"), /REFUSES a bare \.webm/);
});

test("the clock: MM:SS under an hour, H:MM:SS from one, never negative or NaN", () => {
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(31_000), "00:31");
  assert.equal(formatClock(768_000), "12:48");
  assert.equal(formatClock(3_599_999), "59:59");
  assert.equal(formatClock(3_600_000), "1:00:00");
  assert.equal(formatClock(3_723_000), "1:02:03");
  assert.equal(formatClock(RECORDING_MAX_MS), "2:00:00");
  assert.equal(formatClock(-5), "00:00");
  assert.equal(formatClock(NaN), "00:00");
});

test("a recording's name is what the reader said it is about, in their words, or the moment it was made; never a number", () => {
  const when = new Date(2026, 10, 10, 17, 5);
  assert.equal(defaultRecordingTitle("Impact measurement — Week 3", when), "Impact measurement — Week 3");
  assert.equal(defaultRecordingTitle("  spaced   out  ", when), "spaced out");
  assert.equal(defaultRecordingTitle("", when), "Recording, 10 Nov 17:05");
  assert.equal(defaultRecordingTitle("   ", when), "Recording, 10 Nov 17:05");
  assert.ok(!/Recording \d+\b/.test(defaultRecordingTitle("", when)), "never 'Recording 1'");
  const long = defaultRecordingTitle("x".repeat(200), when);
  assert.ok(long.length <= 80 && long.endsWith("…"));
});

test("the subject is clipped and tidied; empty stays empty", () => {
  assert.equal(cleanSubject("  a \n b  "), "a b");
  assert.equal(cleanSubject(""), "");
  assert.equal(cleanSubject("y".repeat(500)).length, SUBJECT_MAX_CHARS);
});

test("the microphone is opened with the browser's noise suppression and echo cancellation ON (Sam, 11 Nov 2026), mono, and nothing cleans an already-recorded file", async () => {
  const { RECORDER_AUDIO_CONSTRAINTS } = await import("./recording.ts");
  assert.equal(RECORDER_AUDIO_CONSTRAINTS.noiseSuppression, true);
  assert.equal(RECORDER_AUDIO_CONSTRAINTS.echoCancellation, true);
  assert.equal(RECORDER_AUDIO_CONSTRAINTS.channelCount, 1);
});

import test from "node:test";
import assert from "node:assert/strict";
import { formatResumeTime, TRANSCRIPTION_PAUSED_TITLE, transcriptionPausedBody } from "./transcription-copy.ts";

test("the two strings are Sam's, word for word", () => {
  assert.equal(TRANSCRIPTION_PAUSED_TITLE, "Transcription is paused");
  assert.equal(
    transcriptionPausedBody("9:14 PM"),
    "Grasp has used up today's speech-to-text allowance. Nothing is lost — pick this up again after 9:14 PM.",
  );
});

const opts = { locale: "en-US", timeZone: "Africa/Lagos" }; // UTC+1
const now = new Date("2026-10-28T10:00:00Z"); // 11:00 in Lagos, Wednesday

test("later today is a time on the reader's clock, and is a real one, not 'soon'", () => {
  assert.equal(formatResumeTime("2026-10-28T20:14:00Z", now, opts), "9:14 PM");
});

test("another day carries its weekday, so a daily limit never reads as a time already gone", () => {
  assert.equal(formatResumeTime("2026-10-29T08:05:00Z", now, opts), "Thu 9:05 AM");
});

test("the day is the READER's day: 23:30 UTC is already tomorrow in Lagos", () => {
  assert.equal(formatResumeTime("2026-10-28T23:30:00Z", now, opts), "Thu 12:30 AM");
});

test("past a week it is a date", () => {
  assert.equal(formatResumeTime("2026-11-10T08:00:00Z", now, opts), "Nov 10, 9:00 AM");
});

test("an unreadable time is null, so the screen never prints 'Invalid Date'", () => {
  assert.equal(formatResumeTime("not a date", now, opts), null);
});

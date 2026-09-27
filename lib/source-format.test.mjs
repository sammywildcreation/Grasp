import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBytes, formatSourceDate, cardKind } from "./source-format.ts";

test("file sizes read the way the upload screen counts", async (t) => {
  await t.test("the frame's own numbers", () => {
    assert.equal(formatBytes(18.7 * 1024 * 1024), "18.7 MB");
    assert.equal(formatBytes(5.1 * 1024 * 1024), "5.1 MB");
  });

  await t.test("agrees with the 50MB upload limit rather than contradicting it", () => {
    // MAX_UPLOAD_BYTES is 50 * 1024 * 1024. Counting in thousands would show
    // this as 52.4 MB and the two screens would disagree about one file.
    assert.equal(formatBytes(50 * 1024 * 1024), "50.0 MB");
  });

  await t.test("small and large ends", () => {
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(2048), "2 KB");
    assert.equal(formatBytes(3 * 1024 * 1024 * 1024), "3.0 GB");
  });

  await t.test("missing is blank, not zero or NaN", () => {
    assert.equal(formatBytes(null), "");
    assert.equal(formatBytes(undefined), "");
    assert.equal(formatBytes(Number.NaN), "");
  });
});

test("dates read as the frames show them", async (t) => {
  const now = new Date("2026-09-27T12:00:00Z");
  const ago = (ms) => new Date(now.getTime() - ms).toISOString();
  const HOUR = 3600_000;
  const DAY = 24 * HOUR;

  await t.test("the frame's own labels", () => {
    assert.equal(formatSourceDate(ago(2 * HOUR), now), "2 hours ago");
    assert.equal(formatSourceDate(ago(4 * HOUR), now), "4 hours ago");
  });

  await t.test("singular and plural", () => {
    assert.equal(formatSourceDate(ago(HOUR), now), "1 hour ago");
    assert.equal(formatSourceDate(ago(60_000), now), "1 minute ago");
    assert.equal(formatSourceDate(ago(120_000), now), "2 minutes ago");
  });

  await t.test("under a minute is Just now", () => {
    assert.equal(formatSourceDate(ago(5_000), now), "Just now");
  });

  await t.test("a weekday inside the week", () => {
    // Six days before a Sunday is a Monday.
    assert.equal(formatSourceDate(ago(6 * DAY), now), "Monday");
  });

  await t.test("seven days becomes a date, because two Mondays are ambiguous", () => {
    assert.equal(formatSourceDate(ago(7 * DAY), now), "20/09/2026");
  });

  await t.test("a clock running backwards does not print a negative", () => {
    assert.equal(formatSourceDate(new Date(now.getTime() + 60_000).toISOString(), now), "Just now");
  });

  await t.test("missing or unparseable is blank", () => {
    assert.equal(formatSourceDate(null, now), "");
    assert.equal(formatSourceDate("not a date", now), "");
  });
});

test("five database kinds map onto four cards", async (t) => {
  await t.test("audio and video share a card, as they share a label", () => {
    assert.equal(cardKind("audio"), "audio-video");
    assert.equal(cardKind("video"), "audio-video");
  });

  await t.test("the rest are themselves", () => {
    assert.equal(cardKind("document"), "document");
    assert.equal(cardKind("recording"), "recording");
    assert.equal(cardKind("link"), "link");
  });

  await t.test("an unknown kind falls back rather than crashing a card", () => {
    assert.equal(cardKind("something-new"), "document");
  });
});

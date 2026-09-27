import { test } from "node:test";
import assert from "node:assert/strict";
import { filterSources, groupSourcesByDate, matchesQuery } from "./library.ts";

const at = (iso, extra = {}) => ({
  id: iso,
  kind: "document",
  title: "A document",
  size_bytes: 1024,
  created_at: iso,
  ...extra,
});

test("search finds what is there and says so when it is not", async (t) => {
  await t.test("an empty query matches everything", () => {
    assert.equal(matchesQuery("Anything at all", ""), true);
    assert.equal(matchesQuery("Anything at all", "   "), true);
  });

  await t.test("case does not matter", () => {
    assert.equal(matchesQuery("Measuring Social Impact", "social"), true);
    assert.equal(matchesQuery("measuring social impact", "SOCIAL"), true);
  });

  await t.test("it matches inside a word, not only at a boundary", () => {
    assert.equal(matchesQuery("Fieldwork walkthrough.mp4", "walk"), true);
  });

  await t.test("a word that is not there does not match", () => {
    assert.equal(matchesQuery("Measuring Social Impact", "quarterly"), false);
  });
});

test("tabs filter by kind, with audio and video sharing one", async (t) => {
  const sources = [
    at("2026-09-27T10:00:00Z", { id: "doc", kind: "document" }),
    at("2026-09-27T09:00:00Z", { id: "aud", kind: "audio" }),
    at("2026-09-27T08:00:00Z", { id: "vid", kind: "video" }),
    at("2026-09-27T07:00:00Z", { id: "rec", kind: "recording" }),
    at("2026-09-27T06:00:00Z", { id: "lnk", kind: "link" }),
  ];

  await t.test("All keeps everything", () => {
    assert.equal(filterSources(sources, "all", "").length, 5);
  });

  await t.test("audio and video both land under one tab", () => {
    const ids = filterSources(sources, "audio-video", "").map((s) => s.id);
    assert.deepEqual(ids, ["aud", "vid"]);
  });

  await t.test("a tab with nothing in it returns nothing, not everything", () => {
    const only = sources.filter((s) => s.kind === "document");
    assert.equal(filterSources(only, "recording", "").length, 0);
  });

  await t.test("tab and search apply together", () => {
    const mixed = [
      at("2026-09-27T10:00:00Z", { id: "a", kind: "document", title: "Impact report" }),
      at("2026-09-27T09:00:00Z", { id: "b", kind: "document", title: "Budget" }),
      at("2026-09-27T08:00:00Z", { id: "c", kind: "audio", title: "Impact talk" }),
    ];
    const ids = filterSources(mixed, "document", "impact").map((s) => s.id);
    assert.deepEqual(ids, ["a"]);
  });
});

test("grouping reads as history", async (t) => {
  const now = new Date("2026-09-27T12:00:00Z");
  const ago = (ms) => new Date(now.getTime() - ms).toISOString();
  const DAY = 24 * 3600_000;

  await t.test("today, then the week, then the month", () => {
    const groups = groupSourcesByDate(
      [at(ago(2 * 3600_000)), at(ago(3 * DAY)), at(ago(60 * DAY))],
      now,
    );
    assert.deepEqual(
      groups.map((g) => g.label),
      ["Today", "Earlier this week", "July 2026"],
    );
  });

  await t.test("things on the same day share one group", () => {
    const groups = groupSourcesByDate([at(ago(3600_000)), at(ago(2 * 3600_000))], now);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].sources.length, 2);
  });

  await t.test("order is preserved, so newest-first in gives newest-first out", () => {
    const groups = groupSourcesByDate(
      [at(ago(3600_000), { id: "new" }), at(ago(3 * DAY), { id: "old" })],
      now,
    );
    assert.deepEqual(groups[0].sources.map((s) => s.id), ["new"]);
    assert.deepEqual(groups[1].sources.map((s) => s.id), ["old"]);
  });

  await t.test("an unparseable date is grouped, never dropped", () => {
    // A row that vanishes because its date is odd is the bug Phase 4 closes.
    const groups = groupSourcesByDate([at("not a date")], now);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].sources.length, 1);
  });

  await t.test("nothing in gives nothing out", () => {
    assert.deepEqual(groupSourcesByDate([], now), []);
  });
});

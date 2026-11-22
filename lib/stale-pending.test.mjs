/** A pending row an hour old has no job behind it: hidden at read time, not swept (22 Nov 2026, Sam). */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { PENDING_RETRY_AFTER_MS, STALE_PENDING_MS, shouldOfferStart, staleCutoff, visibleSourcesFilter } from "./stale-pending.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const NOW = Date.UTC(2026, 10, 22, 12, 0, 0);

test("the window is one hour and the cutoff is exactly that long ago", () => {
  assert.equal(STALE_PENDING_MS, 3_600_000);
  assert.equal(staleCutoff(NOW), "2026-11-22T11:00:00.000Z");
});

test("the filter is PostgREST's: anything not pending, or made since the cutoff", () => {
  assert.equal(visibleSourcesFilter(NOW), "status.neq.pending,created_at.gte.2026-11-22T11:00:00.000Z");
});

test("the filter's meaning, evaluated: a ready row is always shown; a pending one only while it is young", () => {
  const shown = (row) => {
    const cutoff = Date.parse(staleCutoff(NOW));
    return row.status !== "pending" || Date.parse(row.created_at) >= cutoff;
  };
  assert.equal(shown({ status: "ready", created_at: "2020-01-01T00:00:00Z" }), true);
  assert.equal(shown({ status: "failed", created_at: "2020-01-01T00:00:00Z" }), true, "a failed source is a real source with a reason");
  assert.equal(shown({ status: "processing", created_at: "2020-01-01T00:00:00Z" }), true);
  assert.equal(shown({ status: "pending", created_at: "2026-11-22T11:30:00Z" }), true);
  assert.equal(shown({ status: "pending", created_at: "2026-11-22T11:00:00Z" }), true, "exactly at the cutoff is still shown");
  assert.equal(shown({ status: "pending", created_at: "2026-11-22T10:59:59Z" }), false);
});

test("the three lists a person sees their sources in all apply it", () => {
  for (const f of ["../app/(app)/library/page.tsx", "../app/(app)/home/page.tsx", "../app/(app)/layout.tsx"]) {
    assert.match(read(f), /\.or\(visibleSourcesFilter\(\)\)/, f);
    assert.match(read(f), /from "@\/lib\/stale-pending"/, f);
  }
});

test("the source page offers to start a pending row only once it is old enough not to be an upload still arriving", () => {
  const ago = (ms) => new Date(NOW - ms).toISOString();
  assert.equal(PENDING_RETRY_AFTER_MS, 120_000);
  assert.equal(shouldOfferStart("pending", ago(PENDING_RETRY_AFTER_MS + 1), NOW), true);
  assert.equal(shouldOfferStart("pending", ago(PENDING_RETRY_AFTER_MS), NOW), false, "exactly the window is not yet");
  assert.equal(shouldOfferStart("pending", ago(5_000), NOW), false);
  for (const status of ["processing", "ready", "failed", null, undefined]) assert.equal(shouldOfferStart(status, ago(10 * PENDING_RETRY_AFTER_MS), NOW), false, String(status));
  assert.equal(shouldOfferStart("pending", null, NOW), false);
  assert.equal(shouldOfferStart("pending", "not a date", NOW), false);
});

test("the source page wires it before anything else is built from the row, with no new component beyond the retry", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.ok(page.indexOf("shouldOfferStart(") > page.indexOf("if (!source) notFound();"));
  assert.ok(page.indexOf("shouldOfferStart(") < page.indexOf("const quizInitial"));
  assert.match(page, /<UnfinishedSource sourceId=\{source\.id\} kind=\{source\.kind\} hasParts=\{Boolean\(source\.has_parts\)\} \/>/);
});

test("starting a pending source calls the start its kind uses, and starts nothing for a row that is no longer pending", () => {
  const a = read("../app/(app)/actions.ts");
  const fn = a.slice(a.indexOf("export async function startPendingSource"), a.indexOf("/**\n * Links (14 Nov 2026). `previewLink`"));
  assert.match(fn, /if \(source\.status !== "pending"\) return \{ ok: true \};/);
  assert.match(fn, /source\.kind === "link"\) return startLinkIngest\(sourceId\)/);
  assert.match(fn, /isTimedKind\(source\.kind\)\) return startTranscription\(sourceId\)/);
  assert.match(fn, /source\.has_parts \? startTextIngest\(sourceId\) : startExtraction\(sourceId\)/);
});

/** A stuck source says so; nothing is hidden (23 Nov 2026, Sam). Replaces the 22 Nov read filter. */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { PENDING_RETRY_AFTER_MS, STUCK_LABEL, isStuck } from "./stuck-source.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const NOW = Date.UTC(2026, 10, 23, 12, 0, 0);
const ago = (ms) => new Date(NOW - ms).toISOString();

test("a source is stuck only when pending and older than two minutes", () => {
  assert.equal(PENDING_RETRY_AFTER_MS, 120_000);
  assert.equal(isStuck("pending", ago(PENDING_RETRY_AFTER_MS + 1), NOW), true);
  assert.equal(isStuck("pending", ago(PENDING_RETRY_AFTER_MS), NOW), false, "exactly the window is not yet");
  assert.equal(isStuck("pending", ago(5_000), NOW), false, "a young pending row is unchanged");
  for (const status of ["processing", "ready", "failed", null, undefined]) assert.equal(isStuck(status, ago(10 * PENDING_RETRY_AFTER_MS), NOW), false, String(status));
  assert.equal(isStuck("pending", null, NOW), false);
  assert.equal(isStuck("pending", "not a date", NOW), false);
});

test("the label is Sam's words, and plain", () => {
  assert.equal(STUCK_LABEL, "Didn't finish");
});

test("the hour filter is gone from every list, and from the code", () => {
  assert.equal(existsSync(new URL("./stale-pending.ts", import.meta.url)), false);
  for (const f of ["../app/(app)/library/page.tsx", "../app/(app)/home/page.tsx", "../app/(app)/layout.tsx", "../app/(app)/sources/[id]/page.tsx"]) {
    assert.doesNotMatch(read(f), /visibleSourcesFilter|stale-pending|STALE_PENDING|\.or\(/, f);
  }
});

test("Library and Home select the status and mark a stuck row; the sidebar's list shows every source and says nothing", () => {
  const lib = read("../app/(app)/library/page.tsx");
  assert.match(lib, /"id, kind, title, status, size_bytes/);
  assert.match(lib, /stuck: isStuck\(status, row\.created_at\)/);
  const home = read("../app/(app)/home/page.tsx");
  assert.match(home, /"id, kind, title, status, size_bytes/);
  assert.match(home, /stuck=\{isStuck\(source\.status, source\.created_at\)\}/);
  const layout = read("../app/(app)/layout.tsx");
  assert.match(layout, /\.select\("id, title"\)\n    \.order\("created_at"/);
});

test("the label is neutral, never red, in the row and on the card", () => {
  const row = read("../components/LibraryRow.tsx");
  assert.match(row, /source\.stuck \? \[STUCK_LABEL, \.\.\.made\] : /);
  const card = read("../components/SourceCard.tsx");
  assert.match(card, /\{stuck \? <Chip>\{STUCK_LABEL\}<\/Chip> : null\}/);
  assert.match(card, /\{activities\.length > 0 \|\| stuck \|\| failed \? \(/, "a stuck or failed card with no activities still gets its chip row");
  const rowChips = row.slice(row.indexOf("const labels"), row.indexOf("const when"));
  assert.match(read("../components/Chip.tsx"), /tone = "neutral"/, "a chip with no tone is the neutral one");
  const cardChip = card.slice(card.indexOf("{stuck ?"), card.indexOf("{stuck ?") + 80);
  for (const src of [rowChips, cardChip]) assert.doesNotMatch(src, /state-error|text-red|bg-red|orange/);
});

test("the source page asks about the file only inside the stuck branch, after the row is read and before anything is built from it", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  const at = page.indexOf("isStuck(source.status, source.created_at)");
  assert.ok(at > page.indexOf("if (!source) notFound();"));
  assert.ok(at < page.indexOf("const quizInitial"));
  assert.match(page, /if \(isStuck\(source\.status, source\.created_at\)\) \{\n    const file = await sourceFileState/, "the check is inside the stuck branch and the branch has no other way in");
  assert.equal(page.split("sourceFileState(").length - 1, 1, "asked once, in that branch");
  assert.ok(page.indexOf("sourceFileState(") > at && page.indexOf("sourceFileState(") < page.indexOf("const quizInitial"));
  assert.match(page, /<UnfinishedSource sourceId=\{source\.id\} kind=\{source\.kind\} hasParts=\{Boolean\(source\.has_parts\)\} file=\{file\} \/>/);
  assert.match(page, /storage_path, transcribe_path, outline/);
});

test("starting a pending source calls the start its kind uses, and starts nothing for a row that is no longer pending", () => {
  const a = read("../app/(app)/actions.ts");
  const fn = a.slice(a.indexOf("export async function startPendingSource"), a.indexOf("/**\n * Links (14 Nov 2026). `previewLink`"));
  assert.match(fn, /const diedMidExtraction = source\.status === "processing" && source\.kind === "document" && !source\.has_parts;/);
  assert.match(fn, /if \(source\.status !== "pending" && !diedMidExtraction\) return \{ ok: true \};/);
  assert.match(fn, /source\.kind === "link"\) return startLinkIngest\(sourceId\)/);
  assert.match(fn, /isTimedKind\(source\.kind\)\) return startTranscription\(sourceId\)/);
  assert.match(fn, /source\.has_parts \? startTextIngest\(sourceId\) : startExtraction\(sourceId\)/);
});

// --- the failed label and the link wording (23 Nov 2026) ---------------------------------------------------------------------------

import { FAILED_LABEL, isFailed } from "./stuck-source.ts";
import { FAILURE_COPY, failureActions } from "./upload-failure.ts";

test("a failed source carries Sam's words in the same neutral chip, and a stuck one is never also failed", () => {
  assert.equal(FAILED_LABEL, "Couldn't read it");
  assert.equal(isFailed("failed"), true);
  for (const s of ["pending", "processing", "ready", null, undefined]) assert.equal(isFailed(s), false, String(s));
  for (const created of [ago(0), ago(10 * PENDING_RETRY_AFTER_MS)]) assert.equal(isStuck("failed", created, NOW), false);
});

test("Library, Home, the row and the card all carry it, and none of them makes it red", () => {
  assert.match(read("../app/(app)/library/page.tsx"), /failed: isFailed\(status\),/);
  assert.match(read("../app/(app)/home/page.tsx"), /failed=\{isFailed\(source\.status\)\}/);
  const row = read("../components/LibraryRow.tsx");
  assert.match(row, /source\.stuck \? \[STUCK_LABEL, \.\.\.made\] : source\.failed \? \[FAILED_LABEL, \.\.\.made\] : made/);
  const card = read("../components/SourceCard.tsx");
  assert.match(card, /\{failed \? <Chip>\{FAILED_LABEL\}<\/Chip> : null\}/);
  assert.match(card, /activities\.length > 0 \|\| stuck \|\| failed \? \(/);
  const slice = row.slice(row.indexOf("const labels"), row.indexOf("const when")) + card.slice(card.indexOf("{failed ?"), card.indexOf("{failed ?") + 70);
  assert.doesNotMatch(slice, /state-error|text-red|bg-red|orange/);
});

test("a link whose job never started: Sam's heading, NO body, and Try again only; a file keeps its sentence", () => {
  assert.deepEqual(FAILURE_COPY.link_not_started, { title: "Grasp couldn't start reading it", body: "" });
  assert.deepEqual(failureActions("link_not_started"), ["retry"]);
  assert.equal(FAILURE_COPY.not_started.body, "Your file is uploaded and safe.");
  assert.doesNotMatch(JSON.stringify(FAILURE_COPY.link_not_started), /saved|safe|uploaded|file/i, "no claim about what a link holds");
});

test("the failure screen leaves the paragraph out when there is no body", () => {
  assert.match(read("../components/UploadFailed.tsx"), /\{copy\.body \? <p className="text-body text-text-sub-600">\{copy\.body\}<\/p> : null\}/);
});

/**
 * "A screen must never show a working message for work that is not running" (Sam, 19 Nov 2026).
 *
 * Three defects from the failure-state audit, pinned where they are wired: the upload's job-start that could reject unseen, the summary's
 * Generate that could hang on a failed start, and `useWatchedRow` reporting a failed read to nobody. The watcher's own rules are in
 * lib/row-watcher-failure.test.mjs; these are the screens' use of them. No new copy and no new presentation: the existing Notice and
 * secondary Button, and a sentence the reset flow already shows.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectionLost } from "./ConnectionLost.tsx";
import { CONNECTION_LOST_COPY } from "../lib/connection.ts";
import { resetCopy } from "../lib/auth/reset.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const summary = read("./SummaryPanel.tsx");
const quiz = read("./QuizPanel.tsx");
const cards = read("./FlashcardPanel.tsx");
const upload = read("./DocumentUpload.tsx");
const link = read("./LinkBox.tsx");
const reader = read("./MediaReader.tsx");
const live = read("./MediaReaderLive.tsx");
const hook = read("../lib/use-watched-row.ts");

// --- no new copy, no new presentation -------------------------------------------------------------------------------

test("the sentence is the reset flow's own, imported, and the button is the label every retry carries", () => {
  assert.equal(CONNECTION_LOST_COPY.title, resetCopy.unreachable);
  assert.equal(CONNECTION_LOST_COPY.retry, "Try again");
  assert.match(read("../lib/connection.ts"), /import \{ resetCopy \} from "@\/lib\/auth\/reset"/);
});

test("it renders the existing Notice and the secondary Button, with nothing else in it", () => {
  const html = renderToStaticMarkup(createElement(ConnectionLost, { onRetry: () => {} }));
  assert.match(html, /We couldn&#x27;t reach the server\. Check your connection and try again\./);
  assert.match(html, /border-l-\[3px\] border-orange-500 bg-bg-weak-50/, "the Notice's own classes");
  assert.deepEqual([...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]), ["Try again"]);
  assert.doesNotMatch(html, /#[0-9a-fA-F]{3,6}/);
});

test("the component imports only the existing Notice and Button", () => {
  const src = read("./ConnectionLost.tsx");
  const imports = [...src.matchAll(/^import .* from "(.*)";$/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ["./Button", "./Notice", "@/lib/connection"].sort());
});

// --- defect 3: useWatchedRow surfaces the failure ---------------------------------------------------------------------

test("the hook passes the failure, the recovery and a failed start through to the caller, and still warns", () => {
  assert.match(hook, /onErrorRef\.current\?\.\(error\)/);
  // CHANGED ON PURPOSE (21 Nov 2026): the hook also reports the recovery to the connection monitor (the offline banner), so it is a block now.
  assert.match(hook, /onRecover: \(\) => \{[\s\S]*?onRecoverRef\.current\?\.\(\);\s*\}/);
  assert.match(hook, /onStartErrorRef\.current\?\.\(error\)/);
  assert.match(hook, /console\.warn\(`useWatchedRow: reading/);
  assert.match(hook, /reportAfter: FAILED_READS_BEFORE_REPORT/);
});

test("every screen that shows a working message listens for the failure AND the recovery", () => {
  for (const [name, src] of [["summary", summary], ["quiz", quiz], ["flashcards", cards], ["media reader", live]]) {
    assert.match(src, /onError: \(\) => setLost\(true\)/, `${name} sets lost`);
    assert.match(src, /onRecover: \(\) => setLost\(false\)/, `${name} clears it again`);
  }
  assert.match(upload, /onError: \(\) => setLostSource\(true\)/);
  assert.match(upload, /onRecover: \(\) => setLostSource\(false\)/);
  assert.match(upload, /onError: \(\) => setLostTranscript\(true\)/);
  assert.match(upload, /onRecover: \(\) => setLostTranscript\(false\)/);
});

test("the summary says it instead of 'Writing the summary...', 'stalled' or 'still writing'", () => {
  // Before the stalled note and before the first-batch spinner, so it wins over both.
  const lostAt = summary.indexOf("lost && state.sections.length === 0");
  const stalledAt = summary.indexOf("isStalled(state.status, state.updatedAt)");
  const spinnerAt = summary.indexOf('"Writing the summary..."');
  assert.ok(lostAt > 0 && lostAt < stalledAt && stalledAt < spinnerAt, "order: lost, stalled, spinner");
  assert.match(summary, /!lost && isStalled\(state\.status, state\.updatedAt\)/, "stalled never speaks over a lost connection");
  assert.match(summary, /lost && !starting \? \(\s*<ConnectionLost onRetry=\{refresh\} \/>/, "with sections on screen, it replaces 'still writing'");
});

test("quiz and flashcards put it in place of the generating screen only", () => {
  for (const src of [quiz, cards]) {
    assert.match(src, /\(screen === "generating" \|\| screen === "stalled"\) && lost \? \(\s*<ConnectionLost onRetry=\{refresh\} \/>/);
    // Everything else on those screens is as it was: the failure screens are reached the same way.
    assert.match(src, /screen === "failed" \? \(/);
  }
});

test("the upload screen shows it before any working screen, and starting over forgets the last watch", () => {
  const lostAt = upload.indexOf("if (lost && sourceId && status === \"processing\")");
  const recordingAt = upload.indexOf('if (kind === "recording" && recorded');
  const workingAt = upload.indexOf('if (status === "uploading" || status === "processing")');
  assert.ok(lostAt > 0 && lostAt < recordingAt && recordingAt < workingAt);
  assert.match(upload, /setLostSource\(false\);\s*setLostTranscript\(false\);/, "Try again clears both flags");
  assert.match(upload, /refreshSource\(\);\s*refreshTranscript\(\);/, "its Try again reads both rows now");
});

test("the media reader's empty tabs take a slot, used only while pending", () => {
  assert.equal([...reader.matchAll(/pending && waitLost \? \(\s*waitLost/g)].length, 2, "both the chapters and the transcript tab");
  assert.match(live, /waitLost=\{pending && lost \? <ConnectionLost onRetry=\{refreshTranscript\} \/> : undefined\}/);
  assert.match(live, /enabled: pending,/);
});

// --- defect 1: the upload's job-start --------------------------------------------------------------------------------

test("a job-start that rejects fails the upload visibly, the way every other upload failure here does", () => {
  const m = upload.match(/onStartError: \(e\) => \{([\s\S]*?)\n    \},/);
  assert.ok(m, "the source watcher has onStartError");
  assert.match(m[1], /setStatus\("failed"\)/);
  assert.match(m[1], /setError\(e instanceof Error \? e\.message : String\(e\)\)/, "the same text the other catch blocks in this file use");
  // The existing handling of a start that ANSWERS with an error is untouched.
  assert.match(upload, /if \(!started\.ok\) \{\s*setStatus\("failed"\);\s*setError\(started\.error \?\? "Could not start processing\."\);/);
});

test("the link box's start has the same guard and ends in the failure it already shows", () => {
  assert.match(link, /onStartError: \(\) => \{\s*setSourceId\(null\);\s*setState\(\(cur\) => \("url" in cur \? \{ s: "failed", url: cur\.url, reason: "service" \} : cur\)\);/);
  assert.match(link, /onError: \(\) => \{\s*setSourceId\(null\);\s*setState\(\(cur\) => \(cur\.s === "adding" \?/);
});

// --- defect 2: the summary's Generate ------------------------------------------------------------------------------

test("the summary's start is caught exactly as the quiz's and the flashcards' are, and falls through to the failure it already shows", () => {
  assert.match(summary, /try \{\s*res = await startSummary\(sourceId\);\s*\} catch \{\s*res = \{ ok: false, error: "request failed" \};\s*\}/);
  // Same shape and same message as the two it matches.
  assert.match(quiz, /\} catch \{\s*result = \{ ok: false, code: "failed", error: "request failed" \};/);
  assert.match(cards, /\} catch \{\s*result = \{ ok: false, code: "failed", error: "request failed" \};/);
  // `starting` clears after the catch, so a failed start cannot leave the panel working.
  assert.match(summary, /catch \{\s*res = \{ ok: false, error: "request failed" \};\s*\}[\s\S]*?setStarting\(false\);/);
  // The failure branch is the one that was already there.
  assert.match(summary, /if \(!res\.ok\) \{\s*setState\(\(prev\) => \(\{\s*\.\.\.prev,\s*status: "failed",\s*errorCode: "generation_failed"/);
});

test("OriginalNotice is deliberately NOT given the lost state: its message is bounded by its own upload and the clock", () => {
  const src = read("./OriginalNotice.tsx");
  assert.doesNotMatch(src, /onError|ConnectionLost/);
});

// --- found by the mutants: three things the first tests did not hold ---------------------------------------------------

test("the hook keeps all three callbacks current without resubscribing", () => {
  for (const name of ["onError", "onRecover", "onStartError"]) {
    assert.match(hook, new RegExp(`${name}Ref\\.current = ${name};`), `${name} is refreshed every render`);
  }
});

test("the summary does not say it while its own start is in flight (the optimistic blanking is not an outage)", () => {
  assert.match(summary, /if \(working && !starting && lost && state\.sections\.length === 0\) \{/);
  assert.match(summary, /lost && !starting \? \(/);
});

test("the retry button is wired to what the screen gave it", () => {
  assert.match(read("./ConnectionLost.tsx"), /<Button variant="secondary" onClick=\{onRetry\}>/);
});

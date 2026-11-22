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

test("the component imports only the existing Notice and Button, and the one module that holds every sentence", () => {
  const src = read("./ConnectionLost.tsx");
  const imports = [...src.matchAll(/^import .* from "(.*)";$/gm)].map((m) => m[1]);
  // CHANGED ON PURPOSE (22 Nov 2026): the screens keep WHY they lost the row (lib/lost.ts) instead of a boolean, so each says the true thing.
  assert.deepEqual(imports.sort(), ["./Button", "./Notice", "@/lib/lost"].sort());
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
  // CHANGED ON PURPOSE (22 Nov 2026): the screens keep WHY they lost the row (lib/lost.ts) instead of a boolean, so each says the true thing.
  for (const [name, src] of [["summary", summary], ["quiz", quiz], ["flashcards", cards], ["media reader", live]]) {
    assert.match(src, /onError: \(error\) => setLost\(lostFromError\(error\)\)/, `${name} keeps why it lost the row`);
    assert.match(src, /onRecover: \(\) => setLost\(null\)/, `${name} clears it again`);
  }
  assert.match(upload, /onError: \(error\) => setLostSource\(lostFromError\(error\)\)/);
  assert.match(upload, /onRecover: \(\) => setLostSource\(null\)/);
  assert.match(upload, /onError: \(error\) => setLostTranscript\(lostFromError\(error\)\)/);
  assert.match(upload, /onRecover: \(\) => setLostTranscript\(null\)/);
});

test("the summary says it instead of 'Writing the summary...', 'stalled' or 'still writing'", () => {
  // Before the stalled note and before the first-batch spinner, so it wins over both.
  const lostAt = summary.indexOf("lost && state.sections.length === 0");
  const stalledAt = summary.indexOf("isStalled(state.status, state.updatedAt)");
  const spinnerAt = summary.indexOf('"Writing the summary..."');
  assert.ok(lostAt > 0 && lostAt < stalledAt && stalledAt < spinnerAt, "order: lost, stalled, spinner");
  assert.match(summary, /!lost && isStalled\(state\.status, state\.updatedAt\)/, "stalled never speaks over a lost connection");
  assert.match(summary, /lost && !starting \? \(\s*<ConnectionLost reason=\{lost\} thing="summary" back="library" onRetry=\{refresh\} \/>/, "with sections on screen, it replaces 'still writing'");
});

test("quiz and flashcards put it in place of the generating screen only", () => {
  for (const src of [quiz, cards]) {
    assert.match(src, /\(screen === "generating" \|\| screen === "stalled"\) && lost \? \(\s*<ConnectionLost reason=\{lost\} thing="(quiz|flashcards)"( plural)? back="library" onRetry=\{refresh\} \/>/);
    // Everything else on those screens is as it was: the failure screens are reached the same way.
    assert.match(src, /screen === "failed" \? \(/);
  }
});

test("the upload screen shows it before any working screen, and starting over forgets the last watch", () => {
  const lostAt = upload.indexOf("if (lost && sourceId && status === \"processing\")");
  const recordingAt = upload.indexOf('if (kind === "recording" && recorded');
  const workingAt = upload.indexOf('if (status === "uploading" || status === "processing")');
  assert.ok(lostAt > 0 && lostAt < recordingAt && recordingAt < workingAt);
  assert.match(upload, /setLostSource\(null\);\s*setLostTranscript\(null\);/, "Try again clears both flags");
  assert.match(upload, /refreshSource\(\);\s*refreshTranscript\(\);/, "its Try again reads both rows now");
});

test("the media reader's empty tabs take a slot, used only while pending", () => {
  assert.equal([...reader.matchAll(/pending && waitLost \? \(\s*waitLost/g)].length, 2, "both the chapters and the transcript tab");
  assert.match(live, /waitLost=\{pending && lost \? <ConnectionLost reason=\{lost\} thing=\{reader\.noun\} back="library" onRetry=\{refreshTranscript\} \/> : undefined\}/);
  assert.match(live, /enabled: pending,/);
});

// --- defect 1: the upload's job-start --------------------------------------------------------------------------------

test("a job-start that rejects fails the upload visibly, the way every other upload failure here does", () => {
  const m = upload.match(/onStartError: \(e\) => ([^\n]*),\n/);
  assert.ok(m, "the source watcher has onStartError");
  // CHANGED ON PURPOSE (22 Nov 2026, Sam: the raw error never reaches the screen): both ways a start can fail now end in the one `not_started` failure
  // ("Grasp couldn't start reading it" / "Your file is uploaded and safe."), with the raw error going to the console through `failWith`.
  assert.match(m[1], /failWith\(\{ cause: "not_started" \}, e\)/);
  assert.match(upload, /if \(!started\.ok\) failWith\(\{ cause: "not_started" \}, started\.error\);/);
});

test("the link box's start has the same guard and ends in the failure it already shows", () => {
  assert.match(link, /onStartError: \(\) => \{\s*setSourceId\(null\);\s*setState\(\(cur\) => \("url" in cur \? \{ s: "failed", url: cur\.url, reason: "service" \} : cur\)\);/);
  // CHANGED ON PURPOSE (22 Nov 2026): a failed read still ends in that failure; a row that is gone or a session that ended now say so (lib/link-box.ts `failureFromLost`).
  assert.match(link, /onError: \(error\) => \{\s*setSourceId\(null\);\s*setState\(\(cur\) => \(cur\.s === "adding" \? \{ s: "failed", url: cur\.url, reason: failureFromLost\(lostFromError\(error\)\) \} : cur\)\);/);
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
  const src = read("./ConnectionLost.tsx");
  assert.match(src, /reason === "unreachable"\s*\? onRetry\s*:/, "a failed read's button is the retry the screen gave it");
  assert.match(src, /<Button variant="secondary" onClick=\{onPress\}>/);
});

// --- 22 Nov 2026: each screen names itself and says where it sits ---------------------------------------------------------------

test("each screen uses its own noun and its own way back: the source's panels go to the Library, the upload screen to Home", () => {
  assert.match(summary, /thing="summary" back="library"/);
  assert.match(quiz, /thing="quiz" back="library"/);
  assert.match(cards, /thing="flashcards" plural back="library"/, "flashcards are plural: These flashcards aren't here any more.");
  assert.match(live, /thing=\{reader\.noun\} back="library"/, "the source's own word: audio, video or recording");
  assert.match(upload, /reason=\{lost\}\s*thing=\{kind\}\s*back="home"/, "the upload screen sits under Home and names what is being added");
});

test("the upload screen says the more specific of its two watchers' reasons", () => {
  assert.match(upload, /const lost = mostSpecific\(lostSource, lostTranscript\);/);
});

test("the summary says it in BOTH places it can appear (instead of the first batch's spinner, and under sections already written), with the summary's own noun", () => {
  const all = [...summary.matchAll(/<ConnectionLost reason=\{lost\} thing="summary" back="library" onRetry=\{refresh\} \/>/g)];
  assert.equal(all.length, 2);
  assert.equal([...summary.matchAll(/<ConnectionLost /g)].length, 2, "and there is no third, spelled differently");
});

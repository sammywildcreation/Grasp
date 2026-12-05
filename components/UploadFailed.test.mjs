/**
 * "Upload failed — retry" (light 5624:6828, dark 5644:10987) and "Inline error — file too large" (5626:7058, 5644:11372), built 22 Nov 2026, and how the
 * upload screen and the source page are wired to them.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UploadFailed } from "./UploadFailed.tsx";
import { InlineError } from "./InlineError.tsx";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const apos = (s) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const html = (failure, props = {}) => apos(renderToStaticMarkup(createElement(UploadFailed, { failure, onRetry() {}, onChoose() {}, ...props })));
const buttons = (out) => [...out.matchAll(/<(?:button|a)[^>]*>([^<]*)<\/(?:button|a)>/g)].map((m) => m[1]);

test("each cause shows Sam's heading and sentence and the buttons that mean something", () => {
  const cases = [
    [{ cause: "connection" }, "Upload didn't finish", "The connection dropped. Your file is untouched.", ["Try again", "Choose another file"]],
    [{ cause: "refused" }, "Grasp couldn't store that file", "That one was refused. Another file should work.", ["Choose another file"]],
    [{ cause: "not_started" }, "Grasp couldn't start reading it", "Your file is uploaded and safe.", ["Try again", "Choose another file"]],
    [{ cause: "unreadable" }, "That file has moved", "Grasp can't open it any more — it may have been renamed, moved or changed.", ["Choose another file"]],
    [{ cause: "other" }, "Upload didn't finish", "Something went wrong on our side. Try again in a moment.", ["Try again", "Choose another file"]],
    [{ cause: "signed_out" }, "You've been signed out", "Sign in again and we'll take you back to where you were.", ["Sign in again"]],
    [{ cause: "known", sentence: "This audio is longer than two hours. Try a shorter one." }, "Upload didn't finish", "This audio is longer than two hours. Try a shorter one.", ["Choose another file"]],
  ];
  for (const [failure, title, body, expected] of cases) {
    const out = html(failure);
    assert.ok(out.includes(`>${title}</h1>`), `${failure.cause}: heading`);
    assert.ok(out.includes(`<p class="text-body text-text-sub-600">${body}</p>`), `${failure.cause}: sentence`);
    assert.deepEqual(buttons(out), expected, `${failure.cause}: buttons`);
  }
});

test("the screen is the frame's: the badge, the Cal Sans heading, one sentence and the buttons, with no hex and nothing the frame did not draw", () => {
  const out = html({ cause: "connection" });
  assert.match(out, /size-13 items-center justify-center rounded-full bg-bg-weak-50/, "the badge's disc is from tokens (state/error/lighter inverts in dark)");
  assert.match(out, /text-state-error-base/);
  assert.match(out, /text-cal-md font-display text-text-strong-950 sm:text-cal-2xl/);
  assert.doesNotMatch(out, /#[0-9a-fA-F]{3,6}/);
  assert.doesNotMatch(out, /62|%/, "the frame's 'dropped at 62%' cannot be built: there is no progress");
});

test("the buttons are the dark primary and the grey secondary, never the frame's orange (New source is the one orange button)", () => {
  const out = html({ cause: "connection" });
  assert.match(out, /bg-bg-strong-950[^"]*">Try again/);
  assert.match(out, /bg-bg-weak-50 text-text-strong-950[^"]*">Choose another file/);
  assert.doesNotMatch(out, /bg-fill-primary|bg-orange/);
  // A lone "Choose another file" is the primary: it is the only thing to do.
  assert.match(html({ cause: "refused" }), /bg-bg-strong-950[^"]*">Choose another file/);
});

test("Sign in again goes to the sign-in screen it is given, and to /login when it is given none", () => {
  assert.match(html({ cause: "signed_out" }, { signInHref: "/login?next=%2Fupload&session=ended" }), /href="\/login\?next=%2Fupload&session=ended"/);
  assert.match(html({ cause: "signed_out" }), /href="\/login"/);
});

test("no raw browser or database text can reach it: it takes a cause, not a message", () => {
  const src = strip(read("./UploadFailed.tsx"));
  assert.doesNotMatch(src, /\.message|\.error\b|\bmessage\b/, "it never reads an error's text");
  assert.match(src, /failure,\s+onRetry,\s+onChoose,\s+signInHref,\s+\}: \{\s+failure: Failure;/, "its inputs are the cause and the actions");
  const out = html({ cause: "other", sentence: "Failed to fetch" });
  assert.ok(!out.includes("Failed to fetch"), "a stray sentence is ignored for any cause but `known`");
});

test("the inline error is the frame's line: the alert mark and one sentence, on tokens, as an alert", () => {
  const out = apos(renderToStaticMarkup(createElement(InlineError, null, "impact-report.pdf is 78 MB. The limit is 50 MB — try a smaller file, or split it in two.")));
  assert.match(out, /role="alert"/);
  assert.ok(out.includes("impact-report.pdf is 78 MB. The limit is 50 MB — try a smaller file, or split it in two."));
  assert.match(out, /rounded-12 border border-state-error-base bg-bg-weak-50/, "state/error/lighter inverts to a solid block in dark: the ground is bg/weak-50");
  assert.match(out, /text-state-error-text/, "state/error/base is 3.35:1 and cannot carry 14px text");
  assert.doesNotMatch(out, /state-error-lighter|#[0-9a-fA-F]{3,6}/);
});

// --- the upload screen's wiring (source pins; the rules themselves are in lib/upload-transfer.test.mjs) ---------------------------------

const screen = strip(read("./DocumentUpload.tsx"));

test("no raw error text is ever put on the screen: nothing sets the error from a message, a thrown value or a server string", () => {
  // The one `.message` that reaches setError is `outcome.message`: a sentence WE own (`ticketVerdict` "inline"), never a raw error's.
  assert.deepEqual([...screen.matchAll(/setError\([^;\n]*\.message/g)].map((m) => m[0]), ["setError(outcome.message"]);
  assert.doesNotMatch(screen, /setError\([^)]*String\(e\)/);
  assert.doesNotMatch(screen, /setError\(ticket\.error\)/);
  assert.doesNotMatch(screen, /setError\(uploadError/);
  assert.doesNotMatch(screen, /setError\(started\.error/);
  assert.doesNotMatch(screen, /That upload did not work/, "the one generic screen is gone");
  // Every raw error goes through `failWith`, which logs it, or is logged where it is dropped.
  assert.match(screen, /if \(raw !== undefined\) console\.error\("\[upload\]", raw\);/);
});

test("the failed state renders the failure screen with Try again and Choose another file wired, and a sign-in address for this page", () => {
  assert.match(screen, /if \(status === "failed"\) \{\s*return \(\s*<UploadFailed\s+failure=\{failure \?\? \{ cause: "other" \}\}\s+onRetry=\{retry\}\s+onChoose=\{chooseAnother\}\s+signInHref=\{signInAgainHref\(/);
});

test("TRY AGAIN NEVER GOES BACK TO THE PICKER: with the file up it restarts the job on the same row, otherwise it retries the transfer with what is held", () => {
  const retry = screen.slice(screen.indexOf("const retry = useCallback"), screen.indexOf("const chooseAnother = useCallback"));
  assert.match(retry, /if \(sourceId\) \{\s*void restartJob\(\);\s*return;\s*\}/);
  assert.match(retry, /if \(h\.type === "doc"\) void sendDoc\(h\);\s*else void runAudio\(h\);/);
  assert.doesNotMatch(retry, /setSourceId\(null\)|held\.current = null/, "the held file is kept");
  const idle = retry.indexOf('setStatus("idle")');
  assert.ok(idle > retry.indexOf("if (!h)"), "idle only when there is nothing held at all (after a reload)");
});

test("a retry never squeezes again: the squeezed copy is held and made only when it is not there", () => {
  const audio = screen.slice(screen.indexOf("const runAudio = useCallback"), screen.indexOf("const sendDoc = useCallback"));
  assert.match(audio, /if \(!h\.squeezed\) \{[\s\S]*?h\.squeezed = await squeezeAudio\(/);
  assert.equal([...audio.matchAll(/await squeezeAudio\(/g)].length, 1);
  assert.match(audio, /if \(h\.picture === undefined\) h\.picture = /, "nor takes the picture again");
  assert.match(screen, /squeezed: SqueezedCopy \| null;/);
});

test("the ticket is made by the transfer only when none is held: both paths hand it the transfer, so a retry reuses the row", () => {
  assert.equal([...screen.matchAll(/await transfer\(/g)].length, 2, "documents and audio use the one rule");
  assert.doesNotMatch(screen, /await createUpload\(|await createAudioUpload\(.*\n[^]*?uploadWithProgress\(ticket\.squeezed/);
});

test("Choose another file deletes a row whose file never arrived and keeps one whose file is up", () => {
  const choose = screen.slice(screen.indexOf("const chooseAnother = useCallback"), screen.indexOf("const handleRecording"));
  assert.match(choose, /if \(h && !h\.fileUp\) dropRow\(h\);\s*held\.current = null;/);
  assert.match(screen, /abandon\(h as Transfer<\{ sourceId: string \}>, transferDeps\(\)\)/);
});

test("leaving the screen while a failed upload still holds a row with no file deletes it; only a FAILED one", () => {
  assert.match(screen, /const h = held\.current;\s*if \(h && h\.failed && !h\.fileUp\) dropRow\(h\);/);
});

test("the delete is retried until it works, for the life of the tab, and treats 'already gone' and 'signed out' as done", () => {
  assert.match(screen, /let orphans: ReturnType<typeof createOrphanQueue> \| null = null;/);
  assert.match(screen, /r\.error === "That source is not yours to delete\." \|\| r\.error === "Not signed in\." \? "done" : "retry"/);
  assert.match(screen, /window\.addEventListener\("online", fn\)/);
  assert.match(screen, /browserDeps\(\(id\) => void orphanQueue\(\)\.add\(id\)\)/);
});

test("over the limit is a red line under the picker between the format line and Browse files, never a screen", () => {
  assert.match(screen, /setTooLarge\(tooLargeMessage\(file\.name, file\.size, maxBytesForUpload\(upload\)\)\);\s*return;/);
  const fmt = screen.indexOf("DOCUMENT_FORMATS");
  const line = screen.indexOf("<InlineError>{tooLarge}</InlineError>");
  const browse = screen.indexOf("Browse files");
  assert.ok(fmt > 0 && fmt < line && line < browse, "the frame's order");
  assert.match(screen, /outcome\.kind === "too_large"[\s\S]*?setStatus\("idle"\);\s*setTooLarge\(tooLargeMessage\(name, size, limit\)\)/, "a 413 or a server size refusal ends in the same line");
});

test("choosing the same file again after a red line still fires: the input is reset", () => {
  assert.match(screen, /e\.target\.value = "";\s*if \(file\) void handleFile\(file\);/);
});

test("a job that failed after the file was up shows our own sentence or 'our side', and retries the JOB on the same row", () => {
  assert.match(screen, /const f = jobFailure\(row\.error_code, row\.error_message\);/);
  assert.match(screen, /select: "status, error_message, error_code, extract_cursor, page_count"/);
  const restart = screen.slice(screen.indexOf("const restartJob = useCallback"), screen.indexOf("const ticketFailed") > 0 ? screen.indexOf("const ticketFailed") : screen.indexOf("const applyOutcome"));
  assert.match(restart, /startTextIngest\(sourceId\)[\s\S]*startTranscription\(sourceId\)[\s\S]*startExtraction\(sourceId\)/);
  assert.match(restart, /refreshTranscript\(\);\s*refreshSource\(\);/);
});

test("the Record tab's own screens keep their own copy, and no raw error is passed to them", () => {
  const rec = screen.slice(screen.indexOf("const handleRecording"), screen.indexOf("const handlePaste"));
  assert.doesNotMatch(rec, /setError\([^)]*message/);
  assert.match(rec, /console\.error\("\[upload\] recording storage:", rawError\)/);
});

// --- the source page ------------------------------------------------------------------------------------------------------------------

test("the source page's retry is the same failure screen, starts the job on the row and uploads nothing", () => {
  const u = strip(read("./UnfinishedSource.tsx"));
  assert.match(u, /<UploadFailed failure=\{failure\} onRetry=\{\(\) => void start\(\)\} onChoose=\{\(\) => router\.push\("\/upload"\)\} \/>/);
  assert.match(u, /await startPendingSource\(sourceId\)/);
  assert.doesNotMatch(u, /uploadWithProgress|createUpload/);
  assert.match(u, /useState<Failure>\(notStarted\)/, "the words are the 'not started' ones: 'Your file is uploaded and safe.' (a link's own screen has no body: 23 Nov)");
  assert.match(u, /if \(row\.status === "ready"\) router\.refresh\(\);/);
});

// --- the buttons do what they say (the handlers, not only the markup) ----------------------------------------------------------------

function findButtons(node, out = []) {
  if (node === null || typeof node !== "object") return out;
  if (Array.isArray(node)) { node.forEach((n) => findButtons(n, out)); return out; }
  if (node.props) {
    if (typeof node.props.onClick === "function") out.push({ label: node.props.children, onClick: node.props.onClick, handlers: Object.keys(node.props).filter((k) => /^on[A-Z]/.test(k)) });
    findButtons(node.props.children, out);
  }
  return out;
}

test("Try again calls the retry and Choose another file calls the choose, and nothing is crossed", () => {
  const calls = [];
  const tree = UploadFailed({ failure: { cause: "connection" }, onRetry: () => calls.push("retry"), onChoose: () => calls.push("choose") });
  const found = findButtons(tree);
  assert.deepEqual(found.map((b) => b.label), ["Try again", "Choose another file"]);
  for (const b of found) b.onClick();
  assert.deepEqual(calls, ["retry", "choose"]);
  for (const b of found) assert.deepEqual(b.handlers, ["onClick"], `${b.label}: one handler, no second one riding along`);
  const lone = [];
  const refused = findButtons(UploadFailed({ failure: { cause: "refused" }, onRetry: () => lone.push("retry"), onChoose: () => lone.push("choose") }));
  assert.deepEqual(refused.map((b) => b.label), ["Choose another file"]);
  refused[0].onClick();
  assert.deepEqual(lone, ["choose"]);
});

test("a job failure's sentence is only ever the sorted one, never the row's raw message", () => {
  assert.match(screen, /setError\(f\.cause === "known" \? \(f\.sentence \?\? null\) : null\);/);
  assert.doesNotMatch(screen, /setError\(row\./);
});

test("the delete queue treats a THROWN delete as 'try again', and 'already gone' and 'signed out' as done", () => {
  assert.match(screen, /\} catch \{\s*return "retry";\s*\}\s*\},\s*setTimer/);
  assert.match(screen, /if \(r\.ok\) return "done";/);
});

test("the red line is rendered when there is one, and only then", () => {
  assert.match(screen, /\{tooLarge \? \(\s*<div className="mt-2 flex w-full max-w-150 justify-center sm:mt-1">\s*<InlineError>\{tooLarge\}<\/InlineError>/);
});

test("the never-arrived screen has its words and a single button, Choose another file, and no second way to delete (23 Nov 2026)", () => {
  const text = renderToStaticMarkup(createElement(UploadFailed, { failure: { cause: "never_arrived" }, onChoose() {}, onRetry() {} })).replaceAll("&#x27;", "'");
  assert.match(text, /Upload didn't finish/);
  assert.match(text, /The connection dropped\. Your file is untouched\./);
  assert.match(text, /Choose another file/);
  assert.doesNotMatch(text, /Try again|Delete|Remove|uploaded and safe/);
});

test("a stuck link renders a heading, no paragraph, and the one button Try again", () => {
  const html = renderToStaticMarkup(createElement(UploadFailed, { failure: { cause: "link_not_started" }, onRetry() {}, onChoose() {} })).replaceAll("&#x27;", "'");
  assert.match(html, /Grasp couldn't start reading it/);
  assert.doesNotMatch(html, /<p[ >]/, "no body at all");
  assert.match(html, /Try again/);
  assert.doesNotMatch(html, /Choose another file|uploaded and safe/);
});

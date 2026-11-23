/**
 * Upload failures (22 Nov 2026, Sam): every failure is sorted into one cause, the screen is a function of the cause, and the raw error never reaches it.
 * The words are Sam's table, verbatim.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  FAILURE_BUTTONS,
  FAILURE_COPY,
  KNOWN_FAILURE_CODES,
  failureActions,
  failureCopy,
  fileIsReadable,
  isKnownFailureCode,
  jobFailure,
  megabytes,
  storageVerdict,
  thrownCause,
  ticketVerdict,
  tooLargeMessage,
} from "./upload-failure.ts";
import { authCopy } from "./auth/messages.ts";

const MIB = 1024 * 1024;
const apiError = (status) => Object.assign(new Error("storage said no"), { status });

test("the words are Sam's table, verbatim", () => {
  assert.deepEqual(FAILURE_COPY.connection, { title: "Upload didn't finish", body: "The connection dropped. Your file is untouched." });
  assert.deepEqual(FAILURE_COPY.refused, { title: "Grasp couldn't store that file", body: "That one was refused. Another file should work." });
  assert.deepEqual(FAILURE_COPY.not_started, { title: "Grasp couldn't start reading it", body: "Your file is uploaded and safe." });
  assert.deepEqual(FAILURE_COPY.unreadable, { title: "That file has moved", body: "Grasp can't open it any more — it may have been renamed, moved or changed." });
  assert.deepEqual(FAILURE_COPY.other, { title: "Upload didn't finish", body: "Something went wrong on our side. Try again in a moment." });
  assert.equal(FAILURE_BUTTONS.retry, "Try again");
  assert.equal(FAILURE_BUTTONS.choose, "Choose another file");
});

test("a stuck source whose file never arrived: the connection's words, and ONE button, because there is nothing to retry (23 Nov 2026)", () => {
  assert.deepEqual(FAILURE_COPY.never_arrived, FAILURE_COPY.connection);
  assert.deepEqual(failureActions("never_arrived"), ["choose"]);
  assert.deepEqual(failureActions("connection"), ["retry", "choose"], "the upload screen's connection failure still offers Try again");
});

test("a dead session reuses the sign-in-again screen's own words, so the two cannot drift", () => {
  assert.deepEqual(FAILURE_COPY.signed_out, { title: authCopy.sessionEnded.title, body: authCopy.sessionEnded.body });
  assert.equal(FAILURE_COPY.signed_out.title, "You've been signed out");
  assert.equal(FAILURE_BUTTONS.sign_in, "Sign in again");
});

test("the sentence says what happened and never the 'at 62%' the frame had: there is no progress to quote", () => {
  for (const [cause, copy] of Object.entries(FAILURE_COPY)) {
    if (typeof copy === "string") continue;
    assert.doesNotMatch(copy.body, /\d+\s?%/, cause);
    // The sign-in screen's own sentence is reused as it is (Sam: "the existing sentence"), and it is that screen's, not this one's.
    if (cause === "signed_out") continue;
    assert.doesNotMatch(copy.body, /pick a different file|choose another file|sign in again/i, `${cause}: the sentence must not narrate the buttons`);
  }
});

test("which buttons each cause offers: a retry only where trying again can change the outcome", () => {
  assert.deepEqual(failureActions("connection"), ["retry", "choose"]);
  assert.deepEqual(failureActions("not_started"), ["retry", "choose"]);
  assert.deepEqual(failureActions("other"), ["retry", "choose"]);
  assert.deepEqual(failureActions("refused"), ["choose"]);
  assert.deepEqual(failureActions("unreadable"), ["choose"]);
  assert.deepEqual(failureActions("known"), ["choose"]);
  assert.deepEqual(failureActions("signed_out"), ["sign_in"]);
});

test("a known failure shows our own sentence; the screen never invents one for it", () => {
  assert.deepEqual(failureCopy({ cause: "known", sentence: "This audio is longer than two hours. Try a shorter one." }), {
    title: "Upload didn't finish",
    body: "This audio is longer than two hours. Try a shorter one.",
  });
});

// --- storage -----------------------------------------------------------------------------------------------------------------

test("storage: no HTTP status means the request never got an answer, which is the connection", () => {
  assert.deepEqual(storageVerdict(new Error("Failed to fetch"), false), { kind: "failure", cause: "connection" });
  assert.deepEqual(storageVerdict({ message: "x" }, false), { kind: "failure", cause: "connection" });
  assert.deepEqual(storageVerdict(null, false), { kind: "failure", cause: "connection" });
});

test("storage: 413 is the size problem, and only says 'too large' when the file is over OUR limit (we cannot name a limit that is not ours)", () => {
  assert.deepEqual(storageVerdict(apiError(413), true), { kind: "too_large" });
  assert.deepEqual(storageVerdict(apiError(413), false), { kind: "failure", cause: "refused" });
});

test("storage: 401 and 403 are a dead session; 400 and the rest are refused", () => {
  assert.deepEqual(storageVerdict(apiError(401), false), { kind: "failure", cause: "signed_out" });
  assert.deepEqual(storageVerdict(apiError(403), false), { kind: "failure", cause: "signed_out" });
  for (const s of [400, 404, 409, 422, 500, 503]) assert.deepEqual(storageVerdict(apiError(s), false), { kind: "failure", cause: "refused" }, String(s));
});

test("a thrown error is the connection when the browser says offline, when it is a fetch TypeError, or when the text says so; otherwise our side", () => {
  assert.equal(thrownCause(new Error("anything"), false), "connection");
  assert.equal(thrownCause(new TypeError("x"), true), "connection");
  assert.equal(thrownCause(new Error("Failed to fetch"), true), "connection");
  assert.equal(thrownCause(new Error("NetworkError when attempting to fetch resource."), undefined), "connection");
  assert.equal(thrownCause(new Error("Load failed"), true), "connection");
  assert.equal(thrownCause(new Error("An unexpected response was received from the server."), true), "other");
  assert.equal(thrownCause("a string", true), "other");
});

// --- the actions' own answers --------------------------------------------------------------------------------------------------

test("a refused ticket: 'Not signed in.' is a dead session, a size sentence is too large, a sentence we own is inline, anything else is our side", () => {
  assert.deepEqual(ticketVerdict("Not signed in."), { kind: "failure", cause: "signed_out" });
  assert.deepEqual(ticketVerdict("That file is over 50MB."), { kind: "too_large" });
  assert.deepEqual(ticketVerdict("That file is over 5MB."), { kind: "too_large" });
  assert.equal(ticketVerdict("That file type isn't supported yet.").kind, "inline");
  assert.equal(ticketVerdict("This audio is longer than two hours. Try a shorter one.").kind, "inline");
  // Raw database and server text never becomes a sentence.
  for (const raw of ['duplicate key value violates unique constraint "sources_pkey"', "Could not create source.", "Could not sign upload.", "JWT expired", ""]) {
    assert.deepEqual(ticketVerdict(raw), { kind: "failure", cause: "other" }, raw);
  }
});

test("a job that failed: only our own coded sentences are shown; everything else is 'other'", () => {
  assert.deepEqual(jobFailure("no_speech", "Grasp couldn't hear any speech in this file."), { cause: "known", sentence: "Grasp couldn't hear any speech in this file." });
  assert.deepEqual(jobFailure("link_unreachable", "The page may be private."), { cause: "known", sentence: "The page may be private." });
  // The codes whose message can carry a parser's or a database's own text.
  for (const code of ["download_failed", "extract_failed", "transcription_failed", "no_api_key", "unsupported_file", "transcription_unreadable", null, undefined, ""]) {
    assert.deepEqual(jobFailure(code, 'duplicate key value violates unique constraint "x"'), { cause: "other" }, String(code));
  }
  assert.deepEqual(jobFailure("no_speech", null), { cause: "other" }, "a known code with no sentence has nothing to show");
  assert.deepEqual(jobFailure("no_speech", "   "), { cause: "other" });
});

test("every known code is one our functions write with a sentence, and the list matches them", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
  const fns = ["extract-document", "ingest-text", "transcribe-source"].map((n) => read(`../supabase/functions/${n}/index.ts`)).join("\n");
  // ingest-text builds three of them as `text_${reason}`; the rest are literals.
  const templated = /^text_(too_short|too_long|no_letters)$/;
  for (const code of KNOWN_FAILURE_CODES) assert.ok(fns.includes(`"${code}"`) || (templated.test(code) && fns.includes("`text_${")), `${code} is written by one of the functions`);
  assert.equal(isKnownFailureCode("link_too_little"), true);
  assert.equal(isKnownFailureCode("linked"), false, "the prefix is link_ with the underscore");
});

// --- too large -----------------------------------------------------------------------------------------------------------------

test("too large: the frame's sentence with this file's name, its size and the limit for its kind", () => {
  assert.equal(tooLargeMessage("impact-report.pdf", 78 * MIB, 50 * MIB), "impact-report.pdf is 78 MB. The limit is 50 MB — try a smaller file, or split it in two.");
  assert.equal(tooLargeMessage("notes.docx", 31 * MIB, 20 * MIB), "notes.docx is 31 MB. The limit is 20 MB — try a smaller file, or split it in two.");
  assert.equal(tooLargeMessage("log.txt", 9 * MIB, 5 * MIB), "log.txt is 9 MB. The limit is 5 MB — try a smaller file, or split it in two.");
});

test("a file a little over the limit does not read as the limit itself", () => {
  assert.equal(megabytes(50.4 * MIB, 50 * MIB), "50.4");
  assert.equal(megabytes(50 * MIB + 1, 50 * MIB), "50.0");
  assert.equal(megabytes(78 * MIB, 50 * MIB), "78");
  assert.match(tooLargeMessage("a.pdf", 50.4 * MIB, 50 * MIB), /^a\.pdf is 50\.4 MB\. The limit is 50 MB/);
});

// --- the file on disk ----------------------------------------------------------------------------------------------------------

test("a file the browser can no longer read is found out by reading a byte of it", async () => {
  assert.equal(await fileIsReadable(new Blob(["hello"])), true);
  const gone = { slice: () => ({ arrayBuffer: () => Promise.reject(new DOMException("moved", "NotFoundError")) }) };
  assert.equal(await fileIsReadable(gone), false);
  const throws = { slice: () => { throw new Error("x"); } };
  assert.equal(await fileIsReadable(throws), false);
});

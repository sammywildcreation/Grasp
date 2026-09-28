import { strict as assert } from "node:assert";
import test from "node:test";
import {
  deletableKinds,
  deletionSentence,
  deletionTitle,
} from "./source-delete.ts";

test("the frame's own sentence comes back verbatim for the frame's own case", () => {
  assert.equal(
    deletionSentence(["quiz", "flashcards", "summary"]),
    "The quiz, the flashcards and the summary made from this file are deleted " +
      "with it. Nothing here can be recovered afterwards.",
  );
});

test("one activity takes a singular verb", () => {
  assert.equal(
    deletionSentence(["summary"]),
    "The summary made from this file is deleted with it. Nothing here can be " +
      "recovered afterwards.",
  );
});

test("flashcards alone is still plural — one activity, plural name", () => {
  assert.equal(
    deletionSentence(["flashcards"]),
    "The flashcards made from this file are deleted with it. Nothing here can " +
      "be recovered afterwards.",
  );
});

test("two activities join with and, no comma", () => {
  assert.equal(
    deletionSentence(["quiz", "summary"]),
    "The quiz and the summary made from this file are deleted with it. " +
      "Nothing here can be recovered afterwards.",
  );
});

test("all four read in the frame's order with transcript in front", () => {
  assert.equal(
    deletionSentence(["transcript", "quiz", "flashcards", "summary"]),
    "The transcript, the quiz, the flashcards and the summary made from this " +
      "file are deleted with it. Nothing here can be recovered afterwards.",
  );
});

test("nothing made replaces both sentences, not just the first", () => {
  const s = deletionSentence([]);
  assert.equal(
    s,
    "Nothing has been made from this file yet. It cannot be recovered afterwards.",
  );
  // The reason the second sentence changes: two openings of "Nothing" read
  // badly, and "It" points at the file.
  assert.equal(s.includes("Nothing here"), false);
});

test("every sentence promises that nothing comes back", () => {
  for (const kinds of [
    [],
    ["summary"],
    ["quiz", "summary"],
    ["transcript", "quiz", "flashcards", "summary"],
  ]) {
    assert.match(deletionSentence(kinds), /recovered afterwards\.$/);
  }
});

test("deletableKinds sorts into the sentence's order, not the database's", () => {
  assert.deepEqual(
    deletableKinds([{ kind: "summary" }, { kind: "quiz" }]),
    ["quiz", "summary"],
  );
  assert.deepEqual(
    deletableKinds([{ kind: "summary" }, { kind: "transcript" }]),
    ["transcript", "summary"],
  );
});

test("deletableKinds survives null, undefined and kinds it has never heard of", () => {
  assert.deepEqual(deletableKinds(null), []);
  assert.deepEqual(deletableKinds(undefined), []);
  assert.deepEqual(deletableKinds([]), []);
  // An unknown kind must not become an empty string in the sentence.
  assert.deepEqual(deletableKinds([{ kind: "podcast" }]), []);
});

test("a transcript is named even though it is not an activity", () => {
  // activities.kind allows only summary, quiz and flashcards; transcripts is
  // keyed to the source. Without the second argument a recording's transcript
  // would be deleted and never mentioned.
  assert.deepEqual(deletableKinds([], true), ["transcript"]);
  assert.deepEqual(deletableKinds([{ kind: "summary" }], true), [
    "transcript",
    "summary",
  ]);
  assert.equal(
    deletionSentence(deletableKinds([{ kind: "summary" }], true)),
    "The transcript and the summary made from this file are deleted with it. " +
      "Nothing here can be recovered afterwards.",
  );
});

test("no transcript is the default, and says so", () => {
  assert.deepEqual(deletableKinds([{ kind: "summary" }]), ["summary"]);
  assert.deepEqual(deletableKinds([], false), []);
});

test("deletableKinds does not repeat a kind that appears twice", () => {
  assert.deepEqual(
    deletableKinds([{ kind: "summary" }, { kind: "summary" }]),
    ["summary"],
  );
});

test("the title names the source in curly quotes, question mark outside", () => {
  assert.equal(
    deletionTitle("Measuring Social Impact: A Practical Guide"),
    "Delete “Measuring Social Impact: A Practical Guide”?",
  );
});

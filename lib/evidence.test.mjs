import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { displayEvidence } from "./evidence.ts";

test("line breaks and runs of whitespace collapse to single spaces for display", () => {
  assert.equal(
    displayEvidence("When a section doesn’t land there’s\nnobody to ask, and no way to check\nthey’ve understood it."),
    "When a section doesn’t land there’s nobody to ask, and no way to check they’ve understood it.",
  );
  assert.equal(displayEvidence("  a \t b\r\n\r\n c  "), "a b c");
});

test("it changes nothing about the words, the punctuation or the typography", () => {
  const s = "It’s “plain” text – really… 1,200 books.";
  assert.equal(displayEvidence(s), s);
});

test("collapsing is display-only: the quiz stores the evidence exactly as it matched, and nothing in the generator collapses it", () => {
  const quiz = readFileSync(new URL("../supabase/functions/_shared/quiz.ts", import.meta.url), "utf8");
  // The stored text is the trimmed sentence that matched; matchEvidence may fold
  // to COMPARE, but what is pushed onto the list is `sentence`, unmodified.
  assert.match(quiz, /evidence\.push\(\{ text: sentence, match \}\);/);
  const run = readFileSync(new URL("../supabase/functions/generate-quiz/index.ts", import.meta.url), "utf8");
  assert.doesNotMatch(run, /displayEvidence|replace\(\/\\s\+\/g/);
});

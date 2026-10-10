/**
 * The waiting screen (the last card was brought back for a minute): "Finish for now" is the
 * PRIMARY action, the black full-width button, and the countdown is a quiet line. There is
 * no "show it now": it would sell back the interval the reader just chose.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlashcardWaiting } from "./FlashcardWaiting.tsx";

const html = renderToStaticMarkup(createElement(FlashcardWaiting, { owed: 1, count: 1, secondsUntilNext: 42 }));

test("the header holds the count and the line counts down", () => {
  assert.match(html, /1 card left/);
  assert.match(html, /You(’|&#x27;|')re waiting on one card/);
  assert.match(html, /It comes back in 0:42\./);
});

test("Finish for now is the primary button, and it is the only button", () => {
  const buttons = html.match(/<button[^>]*>/g) ?? [];
  assert.equal(buttons.length, 1);
  assert.match(buttons[0], /bg-bg-strong-950/, "primary, the same black as Got it");
  assert.match(html, /Finish for now/);
});

test("there is no way to skip the wait, and no spinner", () => {
  assert.doesNotMatch(html, /show it now|skip|spinner|animate-spin/i);
});

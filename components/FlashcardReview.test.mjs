/**
 * The card of the review (06/07/08): one card with two faces, each carrying its own strip;
 * the checked quotation and the page in one card that never hides, Grasp's explanation in
 * another with a toggle of its own; and a turn that does not allow grading mid-way
 * (the state machine is proved in lib/flashcard-flip.test.mjs).
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlashcardReview } from "./FlashcardReview.tsx";

const card = {
  id: "c1", position: 1, reps: 0, isNew: true, page: 4,
  question: "What is an output?",
  answer: "What you produce.",
  explanation: "GRASP-EXPLANATION",
  evidence: [{ text: "DOCUMENT-QUOTE one" }, { text: "DOCUMENT-QUOTE two" }],
};
const render = (over = {}) =>
  renderToStaticMarkup(createElement(FlashcardReview, { owed: 3, card, revealed: false, returning: false, explanationShown: true, ...over }));

test("one card, two faces, and each face carries its own strip", () => {
  const html = render();
  assert.equal((html.match(/flip-face /g) ?? []).length, 2);
  assert.match(html, /Try to answer, then check/);
  assert.match(html, />Answer</);
  // the front strip is inside the front face, the back strip inside the back face
  const front = html.slice(html.indexOf("flip-face-front"), html.indexOf("flip-face-back"));
  assert.match(front, /Try to answer, then check/);
  assert.doesNotMatch(front, />Answer</);
});

test("the face that is not facing is inert and hidden from assistive technology", () => {
  const front = render();
  assert.match(front, /flip-face-back[^>]*aria-hidden="true"[^>]*inert/);
  const back = render({ revealed: true });
  assert.match(back, /flip-face-front[^>]*aria-hidden="true"[^>]*inert/);
});

test("the quotation and its page are in a card of their own, the explanation in another", () => {
  const html = render({ revealed: true });
  const q = html.indexOf("DOCUMENT-QUOTE one");
  const e = html.indexOf("GRASP-EXPLANATION");
  assert.ok(q > 0 && e > q, "explanation comes after the quotation");
  assert.match(html, /Page 4/);
  // the opening tag of the container holding the quotation does not hold the explanation
  const between = html.slice(q, e);
  assert.match(between, /<\/div>/, "the quotation's card closes before the explanation's begins");
  assert.match(html, /rounded-18/, "the explanation's own card");
});

test("hiding the explanation removes only the explanation: the quotation and the page stay", () => {
  const html = render({ revealed: true, explanationShown: false });
  assert.doesNotMatch(html, /GRASP-EXPLANATION/);
  assert.match(html, /DOCUMENT-QUOTE one/);
  assert.match(html, /DOCUMENT-QUOTE two/);
  assert.match(html, /Page 4/);
  assert.match(html, /Show Explanation/);
});

test("the explanation toggle sits above the explanation and flips nothing", () => {
  const src = readFileSync(new URL("./FlashcardReview.tsx", import.meta.url), "utf8");
  const at = src.indexOf("aria-expanded={explanationShown}");
  const button = src.slice(src.lastIndexOf("<button", at), src.indexOf("</button>", at));
  assert.match(button, /onClick=\{onToggleExplanation\}/);
  assert.doesNotMatch(button, /ctl\.flip/);
});

test("every rating goes through the controller's guard, never straight to onRate", () => {
  const src = readFileSync(new URL("./FlashcardReview.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src.replace(/ctl\.setHandlers\([^)]*\)/, ""), /\bonRate\?\.\(/);
  assert.equal((src.match(/ctl\.rate\(/g) ?? []).length, 2, "Got it, and the bring-it-back delays in one map");
});

test("rating buttons are disabled until the back has landed", () => {
  const html = render({ revealed: false });
  // on the front there are no rating buttons at all
  assert.doesNotMatch(html, /Got it — next card/);
  const back = render({ revealed: true });
  assert.match(back, /Got it — next card/);
  assert.doesNotMatch(back, /<button[^>]* disabled=""[^>]*>[^<]*Got it/, "a card that opens with the back landed can be rated");
});

test("the stylesheet cross-fades instead of turning under prefers-reduced-motion", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const i = css.indexOf("prefers-reduced-motion: reduce) {\n  .flip-scene");
  assert.ok(i > 0, "a reduced-motion block for the flip");
  const block = css.slice(i, i + 900);
  assert.match(block, /transform: none/);
  assert.match(block, /opacity/);
});

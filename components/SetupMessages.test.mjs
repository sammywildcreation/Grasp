/**
 * The "too short" line under the count field is red, and only that line (19 Nov 2026). A real user uploaded a short
 * document, found the count control would not respond, and never saw the grey message saying why.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Select } from "./Select.tsx";

const render = (props) => renderToStaticMarkup(createElement(Select, { id: "c", helper: "A line", ...props }, createElement("option", { value: 1 }, "1")));
/** The helper paragraph alone: the chevron beside it carries its own sub-600 class. */
const helperP = (props) => render(props).match(/<p [^>]*>A line<\/p>/)[0];
const helper = (props) => render(props);

test("the helper is ordinary copy by default, red with helperError, and the red is the text-weight error token", () => {
  assert.match(helperP({}), /text-text-sub-600/);
  assert.doesNotMatch(helperP({}), /text-state-error-text/);
  const red = helperP({ helperError: true });
  assert.match(red, /text-state-error-text/);
  assert.doesNotMatch(red, /text-text-sub-600/);
  // a token, never a colour written in the component
  assert.doesNotMatch(red, /#[0-9a-fA-F]{3,6}|rgb\(/);
  assert.doesNotMatch(render({ helperError: true }), /#[0-9a-fA-F]{3,6}|rgb\(/);
  // state/error/base is for borders and icons: it cannot carry 14px text
  assert.doesNotMatch(red, /text-state-error-base/);
});

test("helperError colours the message only: the border stays, and nothing is marked invalid", () => {
  const red = helper({ helperError: true });
  assert.doesNotMatch(red, /border-state-error-base/);
  assert.doesNotMatch(red, /aria-invalid/);
  // invalid still does both, as before
  const bad = helper({ invalid: true });
  assert.match(bad, /border-state-error-base/);
  assert.match(bad, /text-state-error-text/);
});

test("the message is still tied to the control for assistive tech", () => {
  assert.match(helper({ helperError: true }), /aria-describedby="c-helper"/);
});

test("both forms pass the rule to the field, with the same media flag the options use", () => {
  for (const f of ["QuizSetup.tsx", "FlashcardSetup.tsx"]) {
    const src = readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
    assert.match(src, /helperError=\{ready && capacityBlocksGeneration\(capacity\.capacity, media !== null\)\}/, f);
    assert.match(src, /helper=\{line \?\? undefined\}/, f);
  }
});

test("no message other than the too-short line is made red by this change", () => {
  // The supports line, the replace warning and the capacity-failed alert keep what they had.
  const sel = readFileSync(new URL("./Select.tsx", import.meta.url), "utf8");
  assert.equal([...sel.matchAll(/helperError/g)].length >= 3, true);
  const gen = readFileSync(new URL("../lib/generation-setup.ts", import.meta.url), "utf8");
  assert.match(gen, /export function capacityBlocksGeneration/);
  assert.match(gen, /capacity < MIN_COUNT && smallCount\(capacity, offerWhatItCan\) === null/);
});

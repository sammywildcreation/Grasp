/**
 * The selection menu's items, as the frame draws them and as the build decided.
 *
 * Markup only — placing it over a selection needs a DOM and a layout engine. What
 * this guards is the content of the menu: three items, in order, with "Ask about
 * this" absent until the composer exists (Phase 3), and the two read items
 * withdrawn when a selection cannot be placed in the text.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SelectionMenuView } from "./SelectionMenu.tsx";

const noop = () => {};

function render(props = {}) {
  return renderToStaticMarkup(
    createElement(SelectionMenuView, {
      canRead: true,
      speechSupported: true,
      onReadFromHere: noop,
      onReadSelection: noop,
      onCopy: noop,
      ...props,
    }),
  );
}

const labels = (html) =>
  [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]);

test("the menu has the three items, in the frame's order", () => {
  assert.deepEqual(labels(render()), ["Read from here", "Read selection", "Copy"]);
});

test("Ask about this is not in the menu", () => {
  // It returns with Phase 3, when the composer it would talk to exists.
  assert.doesNotMatch(render(), /Ask about this/);
});

test("a selection that cannot be placed keeps Copy and loses both read items", () => {
  assert.deepEqual(labels(render({ canRead: false })), ["Copy"]);
});

test("without a speech engine the read items stay and say why", () => {
  const html = render({ speechSupported: false });
  assert.match(html, /title="This browser has no speech engine"/);
  assert.equal([...html.matchAll(/disabled=""/g)].length, 2);
});

test("the ground and the lead item are semantic tokens, not hex", () => {
  const html = render();
  assert.match(html, /bg-bg-strong-950/);
  assert.match(html, /bg-fill-primary/);
  assert.match(html, /text-onest-medium-xs/);
  assert.doesNotMatch(html, /#[0-9a-fA-F]{3,6}/);
});

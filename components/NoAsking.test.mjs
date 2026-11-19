/**
 * 19 Nov 2026, Sam's ruling: Grasp does not answer questions about a source, and nothing in the product offers to.
 * No ask box, no "Analyze for insights", nothing that promises either. See CLAUDE.md, "The ask box is removed".
 * If asking ever returns it is narrower (select a passage, ask about that) and gets its own ruling; this test
 * failing is the prompt to ask Sam, not to edit the pattern.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WelcomePanel } from "./WelcomePanel.tsx";
import { UploadPanel } from "./UploadPanel.tsx";
import { SelectionMenuView } from "./SelectionMenu.tsx";

const OFFER = /ask (me |us )?(anything|a question|about this|about your)|analy[sz]e for insights|insights?\b.*\bsource|chat with|send a message|your question/i;

test("the welcome panel, with and without a source, offers no asking", () => {
  for (const noSource of [false, true]) {
    const h = renderToStaticMarkup(createElement(WelcomePanel, { noSource }));
    assert.doesNotMatch(h, OFFER);
    assert.doesNotMatch(h, /<textarea|<input|type="text"|aria-label="Send/i);
  }
  assert.match(renderToStaticMarkup(createElement(WelcomePanel, {})), /Pick a tool to generate from this source\./);
});

test("the upload panel offers no asking", () => {
  const h = renderToStaticMarkup(createElement(UploadPanel, { tab: "document" }));
  assert.doesNotMatch(h, OFFER);
  assert.doesNotMatch(h, /<textarea|<input/i);
});

test("the selection menu has no Ask item", () => {
  const h = renderToStaticMarkup(createElement(SelectionMenuView, { canRead: true, speechSupported: true, onReadFromHere() {}, onReadSelection() {}, onCopy() {} }));
  assert.doesNotMatch(h, OFFER);
});

/** Every shipped source file, comments removed, so only what can reach a reader is read. */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (/fixtures|styleguide/.test(p)) continue;
      walk(p, out);
    } else if (/\.(tsx?|css)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
  }
  return out;
}
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

test("no shipped source offers asking or insights in a string a reader can see", () => {
  const root = new URL("../", import.meta.url).pathname;
  const hits = [];
  for (const dir of ["app", "components", "lib", "supabase/functions"]) {
    for (const f of walk(path.join(root, dir))) {
      const code = stripComments(fs.readFileSync(f, "utf8"));
      code.split("\n").forEach((line, i) => {
        if (OFFER.test(line)) hits.push(`${path.relative(root, f)}:${i + 1}: ${line.trim().slice(0, 100)}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});

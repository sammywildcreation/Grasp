/**
 * The auth screens' header (7 Dec 2026, Sam): the logo and the name take a signed-out visitor back to the landing page.
 *
 * Pinned: the mark and the name are ONE link to `/`, it is named by the word "Grasp" (no second label to drift), and it is the
 * only link in the header. `/` is the landing page for a visitor with no session, which lib/route-gate.test.mjs holds.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthShell } from "./AuthShell.tsx";
import { rootDestination } from "../lib/route-gate.ts";

const html = renderToStaticMarkup(createElement(AuthShell, null, createElement("form", { id: "the-form" })));

test("the logo and the name are one link to the landing page", () => {
  const header = html.slice(0, html.indexOf('id="the-form"'));
  const links = [...header.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 1);
  assert.match(links[0], /href="\/"/);
  const link = header.slice(header.indexOf("<a"), header.indexOf("</a>"));
  assert.match(link, /<svg|<img/); // the mark
  assert.match(link, />\s*Grasp\s*</); // the name, which is also what a screen reader says
  assert.doesNotMatch(links[0], /aria-label/);
});

test("that address is the landing page for someone who is not signed in, and Home for someone who is", () => {
  assert.equal(rootDestination(false), null);
  assert.equal(rootDestination(true), "/home");
});

test("the form is still inside the shell, after the header", () => {
  assert.ok(html.indexOf("</a>") < html.indexOf('id="the-form"'));
});

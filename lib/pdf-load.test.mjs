/** The Document view's load states (23 Nov 2026, Sam; frame "Document — half loaded"). */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PDF_LOAD_COPY, isConnectionError, partialBody, partialTitle, viewOf } from "./pdf-load.ts";
import { PdfLoadNotice, PdfSkeleton } from "../components/PdfLoadNotice.tsx";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const txt = (html) => html.replaceAll("&#x27;", "'");

test("the words are Sam's, and the false sentence is replaced by the fact", () => {
  assert.equal(partialTitle(40, 192), "Only 40 of 192 pages loaded");
  assert.equal(partialBody(true), "The connection dropped while the rest was downloading. Summary, quiz and flashcards still cover the whole document.");
  assert.equal(PDF_LOAD_COPY.loadRest, "Load the rest");
  assert.equal(PDF_LOAD_COPY.tryAgain, "Try again");
  const all = JSON.stringify([PDF_LOAD_COPY, partialBody(true), partialBody(false)]);
  assert.doesNotMatch(all, /only cover what you can see|until it finishes/i, "the frame's untrue sentence is gone");
});

test("the connection is only claimed when the failure looks like one", () => {
  assert.equal(partialBody(false), "Summary, quiz and flashcards still cover the whole document.");
  assert.doesNotMatch(partialBody(false), /connection/i);
  assert.equal(isConnectionError(new Error("x"), false), true, "a browser that says it is offline");
  assert.equal(isConnectionError(new TypeError("x"), true), true);
  assert.equal(isConnectionError({ name: "UnexpectedResponseException", status: 0 }, true), true);
  assert.equal(isConnectionError({ name: "NetworkError" }, true), true);
  assert.equal(isConnectionError(new Error("Failed to fetch"), true), true);
  assert.equal(isConnectionError({ name: "UnexpectedResponseException", status: 404 }, true), false, "a missing file is not a dropped connection");
  assert.equal(isConnectionError({ name: "InvalidPDFException", message: "Invalid PDF structure" }, true), false, "a page that will not parse is not the network");
  assert.equal(isConnectionError(null, undefined), false);
});

test("which notice follows a finished load: complete, half loaded, or nothing", () => {
  assert.deepEqual(viewOf({ failed: false, opened: 192, total: 192, connection: false }), { kind: "complete" });
  assert.deepEqual(viewOf({ failed: true, opened: 40, total: 192, connection: true }), { kind: "partial", opened: 40, total: 192, connection: true });
  assert.deepEqual(viewOf({ failed: true, opened: 0, total: 192, connection: true }), { kind: "failed" }, "no page opened is nothing loaded");
  assert.deepEqual(viewOf({ failed: true, opened: 0, total: 0, connection: false }), { kind: "failed" }, "the document itself did not open");
});

test("the notice: a heading, the body when there is one, one button; the failed shape has no body", () => {
  const partial = txt(renderToStaticMarkup(createElement(PdfLoadNotice, { title: partialTitle(40, 192), body: partialBody(true), action: "Load the rest" })));
  assert.match(partial, /Only 40 of 192 pages loaded/);
  assert.match(partial, /Summary, quiz and flashcards still cover the whole document\./);
  assert.match(partial, /Load the rest/);
  const failed = txt(renderToStaticMarkup(createElement(PdfLoadNotice, { title: PDF_LOAD_COPY.failedTitle, action: "Try again" })));
  assert.match(failed, /The PDF could not be rendered/);
  assert.match(failed, /Try again/);
  assert.equal((failed.match(/<p[ >]/g) ?? []).length, 1, "the heading only, no body paragraph");
  assert.equal((failed.match(/<button/g) ?? []).length, 1);
});

test("the notice follows the other inline errors: neutral ground, error on the border and mark, text-weight red, never the frame's tint or base-red text", () => {
  const src = read("../components/PdfLoadNotice.tsx");
  assert.match(src, /border border-state-error-base bg-bg-weak-50/);
  assert.match(src, /text-state-error-text/);
  assert.match(src, /text-state-error-base"/, "the mark");
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ""), /state-error-lighter|text-state-error-base[^"]*">\s*\{title|bg-state-error/);
});

test("the busy button is disabled and says so, with no new words", () => {
  const html = renderToStaticMarkup(createElement(PdfLoadNotice, { title: "t", action: "Load the rest", busy: true }));
  assert.match(html, /<button[^>]* disabled=""/, "the attribute, not the disabled: class");
  assert.match(html, /aria-busy="true"/);
  const idle = renderToStaticMarkup(createElement(PdfLoadNotice, { title: "t", action: "Load the rest" }));
  assert.doesNotMatch(idle, /<button[^>]* disabled=""/);
  assert.doesNotMatch(idle, /aria-busy/);
  assert.match(html, /Load the rest/);
});

test("the skeleton has page-shaped blocks and no words at all", () => {
  const html = renderToStaticMarkup(createElement(PdfSkeleton));
  assert.match(html, /aria-hidden="true"/);
  assert.equal((html.match(/aspect-\[1\/1\.414\]/g) ?? []).length, 2);
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ""), /\S/, "no text node anywhere");
  assert.match(html, /motion-safe:animate-pulse/, "it only moves for people who have not asked for less motion");
});

test("the viewer: the raw error goes to the console, a partial load keeps its pages, and the buttons retry", () => {
  const src = read("../components/PdfDocument.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.match(src, /console\.error\("\[pdf\] the document did not load completely:", e\);/);
  assert.doesNotMatch(src, /\{error\}|e instanceof Error \? e\.message/, "no raw error text reaches the screen");
  assert.match(src, /measured\.push\(\{ width, height \}\);/);
  assert.match(src, /setResult\(\{\s*attempt,\s*doc: loaded,\s*sizes: measured,\s*total,\s*failed: true,/, "the pages measured before the stop are kept");
  assert.match(src, /const retry = \(\) => setAttempt\(\(n\) => n \+ 1\);/);
  assert.match(src, /\}, \[url, attempt\]\);/, "a retry runs the load again");
  assert.match(src, /action=\{PDF_LOAD_COPY\.tryAgain\} busy=\{loading\} onAction=\{retry\}/);
  assert.match(src, /action=\{PDF_LOAD_COPY\.loadRest\}\s*busy=\{loading\}\s*onAction=\{retry\}/);
  assert.match(src, /\{!result \? <PdfSkeleton \/> : null\}/, "the skeleton shows only before the first load finishes");
  assert.match(src, /title=\{partialTitle\(shown\.opened, shown\.total\)\}/);
  assert.match(src, /body=\{partialBody\(shown\.connection\)\}/);
});

/**
 * The dead-promises rule (11 Nov 2026): nothing in the product offers what it cannot deliver. A "Not available yet" must be TRUE.
 * These pin Home and New source against the three lies that were there: two working features labelled unavailable, a formats line naming
 * types that are refused, and a sample document that does not exist.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { SourceBox } from "./SourceBox.tsx";

const home = readFileSync(new URL("../app/(app)/home/page.tsx", import.meta.url), "utf8");
const upload = readFileSync(new URL("../app/(app)/upload/page.tsx", import.meta.url), "utf8");
const du = readFileSync(new URL("./DocumentUpload.tsx", import.meta.url), "utf8");
const body = home.slice(home.indexOf("export default async function HomePage"));

test("all three Home boxes lead somewhere, each to its own tab", () => {
  assert.match(body, /title="Documents"[\s\S]*?href="\/upload"/);
  assert.match(body, /title="Audio &amp; video"[\s\S]*?href="\/upload\?tab=audio"/);
  assert.match(body, /title="Record"[\s\S]*?href="\/upload\?tab=record"/);
  const live = renderToStaticMarkup(React.createElement(SourceBox, { icon: "mic-02", title: "Record", formats: "x", href: "/upload?tab=record" }));
  assert.match(live, /href="\/upload\?tab=record"/);
  assert.doesNotMatch(live, /Not available yet|aria-disabled/);
});

test("a box with nothing behind it still says so, in words", () => {
  const dead = renderToStaticMarkup(React.createElement(SourceBox, { icon: "link-05", title: "Link", formats: "x" }));
  assert.match(dead, /Not available yet/);
  assert.match(dead, /aria-disabled="true"/);
});

// CHANGED ON PURPOSE (14 Nov 2026, links): the link row was the last "Not available yet" on Home and was true. Links are built, so it is live and there is no dead label left.
test("Home has no 'Not available yet' at all: the link row is live", () => {
  assert.equal((body.match(/Not available yet/g) ?? []).length, 0);
  assert.match(body, /<LinkBox \/>/);
  assert.ok(!/aria-disabled/.test(body), "nothing on Home is a disabled stand-in any more");
});

// CHANGED ON PURPOSE (13 Nov 2026, DOCX and TXT): the box named PDF alone because that was all that was accepted; Word and text files are accepted now
// (`lib/upload.ts`, `ingest-text`), so it names all three again. The rule it pins is unchanged: it names exactly what is accepted.
test("the Documents box names only what is accepted", () => {
  assert.match(body, /title="Documents"\s+formats="PDF, DOCX, TXT"/);
  assert.doesNotMatch(body, /\.doc\b|RTF|Pages/);
});

test("there is no sample document to offer, so none is offered", () => {
  assert.doesNotMatch(body, /sample document|First time here/i);
});

test("New source opens on the tab Home asked for, and Paste text is now a real pill (CHANGED ON PURPOSE 13 Nov 2026: it is built)", () => {
  assert.match(upload, /tab === "audio" \|\| tab === "record"/);
  // CHANGED ON PURPOSE (14 Nov 2026): the page renders the shell (the upload and the disabled panel beside it), which renders DocumentUpload with the same tab.
  // CHANGED ON PURPOSE (1 Dec 2026): the shell also takes `sample` (only ever true for `?sample=1` from an account with no sources).
  assert.match(upload, /<UploadShell initialTab=\{initialTab\} sample=\{sample\} \/>/);
  assert.match(du, /useState<SourceTab>\(initialTab\)/);
  assert.ok(!/Not available yet/.test(du.slice(du.indexOf("Paste text"))), "the pill is no longer a dead label");
  assert.match(du, /<DocPills mode=\{docMode\}/);
  assert.match(du, /PASTE_COPY\.pillPaste/);
});

/**
 * DOCX and TXT uploads (13 Nov 2026), the browser and server-action halves: the Documents box takes a PDF, a Word file and a text file; only a PDF goes to
 * the PDF extractor; a Word or text file has PARTS and goes to `ingest-text`. Source pins, in the project's pattern for screens that need a session: the
 * decisions themselves are pure and tested in `lib/upload.test.mjs`; these hold that the screen and the action USE them.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const screen = read("./DocumentUpload.tsx");
const actions = read("../app/(app)/actions.ts");
const home = read("../app/(app)/home/page.tsx");

test("the picker accepts all three, the box says so with the real limits, and a file it cannot read is told what it CAN take", () => {
  assert.match(screen, /accept=\{tab === "audio" \? \(pill === "video" \? VIDEO_ACCEPT : AUDIO_ACCEPT\) : DOCUMENT_ACCEPT\}/);
  assert.match(screen, /\{tab === "audio" \? PILL_COPY\[pill\]\.formats : DOCUMENT_FORMATS\}/);
  assert.match(screen, /setError\(tab === "document" \? DOCUMENT_UNSUPPORTED : SQUEEZE_COPY\.unreadable\)/);
  assert.ok(!/"PDF, up to 50MB\."/.test(screen), "the old PDF-only line is gone");
});

test("a Word or text file is ingested as TEXT: the screen marks it kind text, which starts ingest-text and never the PDF extractor", () => {
  assert.match(screen, /setKind\(documentHasParts\(upload\) \? "text" : upload\.kind\)/);
  assert.match(screen, /kind === "text" \? await startTextIngest\(sourceId\)/);
  // The PDF extractor is started only for a plain document, as before.
  assert.match(screen, /: await startExtraction\(sourceId\)/);
  // The Word and text file go through the same upload as a PDF (createUpload, one file, the signed token); nothing is read in the browser.
  // CHANGED ON PURPOSE (22 Nov 2026): the ticket is made by a held `makeTicket` and the bytes sent from the held blob, so Try again retries the upload with the
  // same row and token. The call and the file are the same.
  assert.match(screen, /makeTicket: \(\) => createUpload\(file\.name, file\.size, file\.type\)/);
  assert.match(screen, /blob: file,/);
  assert.match(screen, /uploadWithProgress\(t\.path, t\.token, h\.blob, \{ \.\.\.h\.options/);
});

test("the size ceiling is the document's own, by its kind, and the message names the number enforced", () => {
  assert.match(screen, /upload\.kind === "document" && file\.size > maxBytesForUpload\(upload\)/);
  // CHANGED ON PURPOSE (22 Nov 2026, the frame "Inline error — file too large"): over the limit is a red line with the file's name, its size and the limit
  // for its kind, not the old one-line "That file is over 50MB."; the server's own refusal keeps `documentOverSizeMessage`.
  assert.match(screen, /setTooLarge\(tooLargeMessage\(file\.name, file\.size, maxBytesForUpload\(upload\)\)\)/);
  assert.match(actions, /size > maxBytesForUpload\(upload\)/);
  assert.match(actions, /documentOverSizeMessage\(upload\)/);
});

test("createUpload marks a Word or text file as a source with parts, from the one decision, and a PDF as not", () => {
  const fn = actions.slice(actions.indexOf("export async function createUpload"), actions.indexOf("export type AudioUploadTicket"));
  assert.match(fn, /has_parts: documentHasParts\(upload\)/);
  assert.match(fn, /kind: upload\.kind,/);
  assert.match(fn, /original\.\$\{upload\.ext\}/, "the stored object keeps the server's extension, which is what ingest-text reads the format from");
});

test("Home's Documents box names exactly the three", () => {
  assert.match(home, /title="Documents"\s+formats="PDF, DOCX, TXT"/);
});

test("nothing about a PDF's path moved: extract-document is not mentioned by the new code and the PDF still goes down startExtraction", () => {
  const ext = read("../supabase/functions/extract-document/index.ts");
  assert.ok(!/has_parts|docx|mammoth|text-decode/.test(ext), "extract-document knows nothing of parts, Word or text");
  assert.match(actions, /invoke\("extract-document"/);
});

test("no sentence a reader can be shown for a Word or text file says page, or says pasted", () => {
  const copy = read("../lib/upload.ts");
  const doc = copy.slice(copy.indexOf("export const DOCUMENT_FORMATS"), copy.indexOf("/** The same question about a stored"));
  assert.ok(!/\bpag(e|es)\b|pasted/i.test(doc.replace(/\/\*\*[\s\S]*?\*\//g, "")), doc);
});

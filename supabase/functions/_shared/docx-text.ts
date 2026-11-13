/**
 * Reading the words out of a .docx (13 Nov 2026).
 *
 * A .docx is a zip of XML, and it is read by a LIBRARY, not by hand: `mammoth` (BSD-2, `extractRawText`), which returns the document's text
 * with one blank line between paragraphs. That is the shape `cutParts` already wants, so a Word file becomes the same numbered PARTS pasted
 * text becomes and nothing downstream knows the difference. Neither a .docx nor a .txt has pages (Word computes pagination at render time
 * and does not store it); only a PDF does.
 *
 * THE VERSION IS PINNED EXACTLY, and it is 1.12.3 on purpose: mammoth 1.13.0 (the newest when this was written) FAILS under Deno 2.9.7 with
 * "ExternalPromise.resolve is not a function" (its promise layer assigns to `Object.prototype.__proto__`, which Deno disables); 1.8.0 to 1.12.3
 * all run. Bump it only by running `npm run test:glue` on the new version first. Same discipline as `npm:unpdf` in extract-document.
 *
 * `fflate` is used for ONE thing, the guard below, never to read the document: mammoth's memory is about 100 bytes per byte of
 * `word/document.xml` (measured: a 1 MB document.xml, about 620,000 characters of text, costs about 120 MB over the runtime's own), and a 92 KB
 * file can unpack to a 4 MB document.xml. The zip's own directory says how big that will be BEFORE any of it is unpacked, so a file that
 * would not fit in memory is refused up front instead of killing the function and leaving the source on "processing" for ever.
 *
 * WHAT IS AND IS NOT READ (measured on real files, `_testing/fixtures`): the body, including headings, list items and the text of table cells,
 * each as its own paragraph. NOT read: headers, footers, text boxes, footnotes and endnotes, and anything inside an image. Nothing is
 * invented for them.
 */
import { Buffer } from "node:buffer";
import mammoth from "npm:mammoth@1.12.3";
import { unzipSync } from "npm:fflate@0.8.2";
import { sniffContainer } from "./text-decode.ts";

/**
 * The most `word/document.xml` Grasp will unpack: the REAL limit on a Word file, from memory. Measured: about 100 bytes of memory per byte of body (1 MB of body, about
 * 620,000 characters of light markup, costs about 120 MB over the runtime's own; a 3.9 MB body 293 MB in all). 2 MiB is about 1.2 million characters of light markup,
 * about 500,000 of ordinary Word markup (about 4 bytes of XML a character) and about 240,000 of very heavy markup (a textutil-made file runs 9).
 */
export const MAX_DOCUMENT_XML_BYTES = 2 * 1024 * 1024;

export type DocxRead =
  | { ok: true; text: string }
  | { ok: false; reason: "not_docx" | "old_word" | "docx_empty" | "too_big" };

export async function readDocx(bytes: Uint8Array): Promise<DocxRead> {
  const container = sniffContainer(bytes);
  // An older (.doc) or password-protected Word file is an OLE container, not a zip: a different, known thing, with its own sentence.
  if (container === "ole") return { ok: false, reason: "old_word" };
  if (container !== "zip") return { ok: false, reason: "not_docx" };

  // The directory only: nothing is unpacked here (the filter refuses every entry), it just reads each entry's declared size.
  let mainSize: number | null = null;
  try {
    unzipSync(bytes, {
      filter: (f) => {
        if (f.name === "word/document.xml") mainSize = f.originalSize;
        return false;
      },
    });
  } catch {
    return { ok: false, reason: "not_docx" };
  }
  if (mainSize === null) return { ok: false, reason: "not_docx" };
  if (mainSize > MAX_DOCUMENT_XML_BYTES) return { ok: false, reason: "too_big" };

  let raw: string;
  try {
    raw = (await mammoth.extractRawText({ buffer: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) })).value;
  } catch {
    // A zip that is not a Word file ("Could not find main document part"), or one the reader cannot open.
    return { ok: false, reason: "not_docx" };
  }
  if (!/\p{L}|\p{N}/u.test(raw)) return { ok: false, reason: "docx_empty" };
  return { ok: true, text: raw };
}

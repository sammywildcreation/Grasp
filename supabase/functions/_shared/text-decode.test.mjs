/**
 * Reading the bytes of a .txt file as text (13 Nov 2026), against REAL files: text written by real editors' encodings (UTF-8, UTF-8 with a mark, CRLF, UTF-16 both
 * ways, Windows-1252 as an old Notepad "ANSI" file writes it), and files that are not text under a .txt name. The fixtures are in `_testing/fixtures` and were
 * made with `iconv`, `sed` and macOS `textutil`, not typed into the test.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decodeText, sniffContainer, MAX_CONTROL_RATIO } from "./text-decode.ts";
import { checkText, normaliseText, FILE_REFUSALS, TEXT_REFUSALS, refusalFor, MAX_TXT_BYTES, MAX_DOCX_BYTES } from "./text-parts.ts";

const fx = (n) => new Uint8Array(fs.readFileSync(new URL(`../_testing/fixtures/${n}`, import.meta.url)));
const ok = (n) => {
  const r = decodeText(fx(n));
  assert.equal(r.ok, true, `${n} should read as text`);
  return r;
};

const HEAD = "Measuring Social Impact";
const CAFE = "A café in Lagos, a naïve baseline, and “quoted” words — ";

test("UTF-8 is read as UTF-8, with its accents and curly quotes", () => {
  const r = ok("utf8.txt");
  assert.equal(r.encoding, "utf-8");
  assert.ok(r.text.startsWith(HEAD));
  assert.ok(r.text.includes(CAFE));
  assert.ok(r.text.includes("Ẹ káàbọ̀ from Yorùbá"), "Yoruba with its tone marks survives");
});

test("a UTF-8 byte-order mark is removed, not left as a stray character", () => {
  const r = ok("utf8-bom.txt");
  assert.equal(r.encoding, "utf-8");
  assert.ok(r.text.startsWith(HEAD), JSON.stringify(r.text.slice(0, 6)));
  assert.equal(r.text.charCodeAt(0) === 0xfeff, false);
});

test("UTF-16 is read by its mark, in both byte orders, to the same text", () => {
  const le = ok("utf16le-bom.txt");
  const be = ok("utf16be-bom.txt");
  assert.equal(le.encoding, "utf-16le");
  assert.equal(be.encoding, "utf-16be");
  assert.equal(le.text, ok("utf8.txt").text);
  assert.equal(be.text, ok("utf8.txt").text);
});

test("an old Windows-1252 file (Notepad's ANSI) is read as Windows-1252, and its accents and curly quotes come out right", () => {
  const bytes = fx("cp1252.txt");
  // The proof it is NOT valid UTF-8, so the fallback is what is being tested:
  assert.throws(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const r = ok("cp1252.txt");
  assert.equal(r.encoding, "windows-1252");
  assert.ok(r.text.includes(CAFE.trim()), JSON.stringify(r.text.slice(100, 160)));
});

test("CRLF line endings read as text and are tidied by the normaliser, not by the decoder", () => {
  const r = ok("utf8-crlf.txt");
  assert.ok(r.text.includes("\r\n"), "the decoder does not touch the text");
  assert.ok(!normaliseText(r.text).includes("\r"));
  assert.equal(normaliseText(r.text), normaliseText(ok("utf8.txt").text));
});

test("the encodings all give the SAME text once tidied, and it passes the checks as one document", () => {
  const same = normaliseText(ok("utf8.txt").text);
  for (const n of ["utf8-bom.txt", "utf16le-bom.txt", "utf16be-bom.txt", "utf8-crlf.txt"]) assert.equal(normaliseText(ok(n).text), same, n);
  assert.equal(checkText(same).ok, true);
});

test("a .txt that is not text is refused: random bytes, a picture, a PDF, a zip, an old Word file, UTF-32", () => {
  assert.equal(decodeText(fx("binary.txt")).ok, false, "random bytes");
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64"));
  assert.equal(decodeText(png).ok, false, "a PNG");
  assert.equal(decodeText(new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>")).ok, false, "a PDF, though every byte of its first lines is ASCII");
  assert.equal(decodeText(fx("docx-lib.docx")).ok, false, "a real .docx (a zip)");
  assert.equal(decodeText(fx("renamed-legacy.docx")).ok, false, "a real old Word file");
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0, 0, 0x41, 0, 0, 0])).ok, false, "UTF-32 little-endian is refused, not misread as UTF-16");
  assert.equal(decodeText(new Uint8Array([0, 0, 0xfe, 0xff, 0, 0, 0, 0x41])).ok, false, "UTF-32 big-endian");
});

test("the one tolerance is a few stray control characters: over one percent is binary, under is text", () => {
  const body = "Ordinary words. ".repeat(100);
  const fewer = body + "\u0001".repeat(10); // 10 of 1610 = 0.6%
  assert.equal(decodeText(new TextEncoder().encode(fewer)).ok, true);
  const more = body + "\u0001".repeat(40); // 40 of 1640 = 2.4%
  assert.equal(decodeText(new TextEncoder().encode(more)).ok, false);
  assert.ok(MAX_CONTROL_RATIO === 0.01);
  // Tabs, newlines, returns and form feeds are text.
  assert.equal(decodeText(new TextEncoder().encode("a\tb\nc\r\nd\fe".repeat(50))).ok, true);
});

test("a NUL byte is binary, and an empty file is empty text (the checks then refuse it for what it is)", () => {
  assert.equal(decodeText(new Uint8Array([0x68, 0x69, 0x00, 0x21])).ok, false);
  const e = decodeText(new Uint8Array(0));
  assert.equal(e.ok, true);
  assert.deepEqual(checkText(e.text), { ok: false, reason: "no_letters" });
});

test("sniffContainer tells a zip (what a .docx is) and an OLE file (older or password-protected Word) from anything else", () => {
  assert.equal(sniffContainer(fx("docx-lib.docx")), "zip");
  assert.equal(sniffContainer(fx("apple-textutil.docx")), "zip");
  assert.equal(sniffContainer(fx("renamed-legacy.docx")), "ole");
  assert.equal(sniffContainer(fx("utf8.txt")), "other");
  assert.equal(sniffContainer(new Uint8Array(0)), "other");
});

test("the refusals for a FILE never say pasted or page, and each has its own sentence", () => {
  for (const [k, v] of Object.entries(FILE_REFUSALS)) {
    assert.ok(!/\bpag(e|es)\b/i.test(v), `${k}: ${v}`);
    assert.ok(!/\bpaste (it|that)\b|too long to paste|\bAdd a few more\b/i.test(v) || k === "not_docx" || k === "old_word", `${k}: ${v}`);
  }
  assert.equal(new Set(Object.values(FILE_REFUSALS)).size, Object.keys(FILE_REFUSALS).length);
  // The cap's number is the one enforced.
  assert.match(FILE_REFUSALS.too_long, /1,000,000 characters/);
  assert.ok(!/100,000/.test(FILE_REFUSALS.too_long) && !/PDF/.test(FILE_REFUSALS.too_long + FILE_REFUSALS.too_big), "no escape hatch into another format");
  assert.ok(!/as a PDF/.test(TEXT_REFUSALS.too_long) && /Upload it as a file instead\./.test(TEXT_REFUSALS.too_long));
  // Paste keeps its words exactly; a file gets its own through `via`.
  assert.equal(refusalFor("too_long"), TEXT_REFUSALS.too_long);
  assert.equal(refusalFor("too_long", "file"), FILE_REFUSALS.too_long);
  assert.equal(refusalFor("too_short", "paste"), TEXT_REFUSALS.too_short);
  assert.equal(refusalFor("no_letters", "file"), FILE_REFUSALS.no_letters);
  assert.ok(MAX_TXT_BYTES === 5242880 && MAX_DOCX_BYTES === 20971520, "text 5MB (14 Nov: 20MB peaked near 247MB of memory), Word 20MB");
});

test("each kind of non-text file is refused by its FIRST BYTES alone, even when everything after them is plain ASCII (so no later check is what stops it)", () => {
  const plain = new TextEncoder().encode(" and then ordinary words follow for a good while, with nothing odd in them at all.".repeat(8));
  const heads = { pdf: "%PDF-1.7", zip: "PK\x03\x04", "empty zip": "PK\x05\x06", png: "\x89PNG", jpeg: "\xff\xd8\xff", gif: "GIF8", gzip: "\x1f\x8b", ole: "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" };
  for (const [name, head] of Object.entries(heads)) {
    const h = Uint8Array.from(head, (c) => c.charCodeAt(0));
    const bytes = new Uint8Array(h.length + plain.length);
    bytes.set(h); bytes.set(plain, h.length);
    assert.equal(decodeText(bytes).ok, false, name);
  }
});

test("a single NUL byte in an otherwise ordinary text file means binary, even though it is far under the control-character tolerance", () => {
  const bytes = new TextEncoder().encode("Ordinary words that go on for a long while. ".repeat(100) + "\u0000" + " And more words after it. ".repeat(20));
  assert.equal(decodeText(bytes).ok, false);
});

test("the control-character tolerance is exactly one percent: at one percent it is text, over it is not", () => {
  const exactly = "x".repeat(99) + "\u0001"; // 1 of 100
  assert.equal(decodeText(new TextEncoder().encode(exactly)).ok, true);
  const over = "x".repeat(98) + "\u0001\u0001"; // 2 of 100
  assert.equal(decodeText(new TextEncoder().encode(over)).ok, false);
});

test("a UTF-16 file cut in the middle of a character, and a UTF-8 file with a mark and then invalid bytes, are refused, not read with replacement characters", () => {
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x42])).ok, false);
  assert.equal(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x41, 0xff, 0xfe, 0x42])).ok, false);
});

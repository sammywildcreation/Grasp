/**
 * Reading the bytes of a text FILE as text (13 Nov 2026). Pasted text never needs this (the browser stores what it holds as UTF-8); a file a
 * reader brings does, because a file named ".txt" can be in any of several encodings and can also not be text at all.
 *
 * Pure: no imports, only the platform's TextDecoder, so the function, the tests and any browser code agree on one reading.
 *
 * THE ORDER, and why each step is not a guess:
 *  1. A byte-order mark SAYS the encoding (UTF-8, UTF-16 LE or BE). UTF-32 is refused: it is rare, the BOM is ambiguous with UTF-16 LE, and a wrong
 *     reading would be text that looks plausible and is not.
 *  2. A file that is plainly something else (a PDF, a zip such as a .docx, an image, an old Word file) is refused by its first bytes, whatever
 *     it is called. "A file that claims to be text may not be."
 *  3. A NUL byte, in a file with no UTF-16 mark, means binary. Text does not contain NUL.
 *  4. Valid UTF-8 is read as UTF-8: this is nearly every text file made today, and invalid UTF-8 is a reliable signal that it is not UTF-8
 *     (a legacy file has bytes that cannot form a sequence), so the test is strict (`fatal`).
 *  5. Anything else is read as WINDOWS-1252, the encoding the web itself uses for "latin1", and the one an old Notepad "ANSI" file is in.
 *     It is the one fallback, stated here so it is not mistaken for detection: every byte maps to a character, so this step alone can never
 *     fail, which is why step 6 exists.
 *  6. Whatever was read must LOOK like text: control characters (other than tab, newline, return, form feed) may be at most 1% of it.
 *     A binary file that slipped through every other step is full of them.
 * Nothing here mutates the text. Line endings and blank-line runs are tidied afterwards, once, by `normaliseText`.
 */

export type DecodedText =
  | { ok: true; text: string; encoding: "utf-8" | "utf-16le" | "utf-16be" | "windows-1252" }
  | { ok: false; reason: "not_text" };

/** The first bytes of files that are not text, whatever their name says. */
const NOT_TEXT_MAGIC: { name: string; bytes: number[] }[] = [
  { name: "pdf", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { name: "zip", bytes: [0x50, 0x4b, 0x03, 0x04] },
  { name: "zip-empty", bytes: [0x50, 0x4b, 0x05, 0x06] },
  { name: "ole", bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] },
  { name: "png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { name: "jpeg", bytes: [0xff, 0xd8, 0xff] },
  { name: "gif", bytes: [0x47, 0x49, 0x46, 0x38] },
  { name: "gzip", bytes: [0x1f, 0x8b] },
];

const startsWith = (b: Uint8Array, magic: number[]) => magic.every((v, i) => b[i] === v);

/** What a file is, from its first bytes alone: "zip" (a .docx is one), "ole" (an older or password-protected Word file is one), or neither. */
export function sniffContainer(bytes: Uint8Array): "zip" | "ole" | "other" {
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])) return "zip";
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "ole";
  return "other";
}

/** A fraction of characters that are control characters a text file would not contain. */
function controlRatio(text: string): number {
  if (text.length === 0) return 0;
  let bad = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if ((c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d && c !== 0x0c) || c === 0x7f) bad++;
  }
  return bad / text.length;
}

export const MAX_CONTROL_RATIO = 0.01;

export function decodeText(bytes: Uint8Array): DecodedText {
  // 1. A mark that says what the encoding is.
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xfe && bytes[2] === 0x00 && bytes[3] === 0x00) return { ok: false, reason: "not_text" };
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0xfe && bytes[3] === 0xff) return { ok: false, reason: "not_text" };
  let encoding: "utf-8" | "utf-16le" | "utf-16be" | "windows-1252";
  let body = bytes;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    encoding = "utf-8";
    body = bytes.subarray(3);
  } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    encoding = "utf-16le";
    body = bytes.subarray(2);
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    encoding = "utf-16be";
    body = bytes.subarray(2);
  } else {
    // 2. Plainly something else. (Only without a text mark: a UTF-16 file starts with FF FE, which is not any of these.)
    for (const m of NOT_TEXT_MAGIC) if (startsWith(bytes, m.bytes)) return { ok: false, reason: "not_text" };
    // 3. A NUL byte is binary.
    if (bytes.indexOf(0) !== -1) return { ok: false, reason: "not_text" };
    // 4. Valid UTF-8, strictly; otherwise 5. the one fallback.
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      encoding = "utf-8";
      return finish(text, encoding);
    } catch {
      encoding = "windows-1252";
    }
  }

  let text: string;
  try {
    text = new TextDecoder(encoding, { fatal: encoding !== "windows-1252" }).decode(body);
  } catch {
    // A UTF-16 or BOM-marked UTF-8 file whose bytes are not valid in the encoding it declared.
    return { ok: false, reason: "not_text" };
  }
  return finish(text, encoding);
}

function finish(text: string, encoding: "utf-8" | "utf-16le" | "utf-16be" | "windows-1252"): DecodedText {
  // 6. It has to look like text.
  if (controlRatio(text) > MAX_CONTROL_RATIO) return { ok: false, reason: "not_text" };
  return { ok: true, text, encoding };
}

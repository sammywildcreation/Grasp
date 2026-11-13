/**
 * Pasted text has PARTS, not pages (12 Nov 2026). A part is a run of whole paragraphs (`supabase/functions/_shared/text-parts.ts`); a
 * citation into pasted text reads "Part 3" and a page number must never reach a reader of one.
 *
 * Every sentence the document path builds says "page". Rather than fork each of those builders (a second copy of every sentence is a second
 * thing to drift), a sentence that is about to be shown for a pasted source passes through `partWords`, which says the same thing with the
 * other word. It is a function of the string and nothing else, so it is tested on its own, and a sweep (`components/PastedText.test.mjs`)
 * renders the real components for a pasted source and fails on any "page" that is left.
 *
 * ONE PHRASE IS NOT ABOUT A PAGE OF THE SOURCE: "leave the page" (the browser's page, in the generating screens). It is kept.
 */
const KEEP = "leave the page";

const MARK = "\u0000";

export function partWords(text: string): string {
  const kept = text.replace(new RegExp(KEEP, "gi"), (m) => `${MARK}${m}${MARK}`);
  return kept
    .split(MARK)
    .map((chunk, i) =>
      i % 2 === 1
        ? chunk
        : chunk
            .replace(/\bPAGES\b/g, "PARTS")
            .replace(/\bPAGE\b/g, "PART")
            .replace(/\bPages\b/g, "Parts")
            .replace(/\bpages\b/g, "parts")
            .replace(/\bPage\b/g, "Part")
            .replace(/\bpage\b/g, "part"),
    )
    .join("");
}

/** The words for a source: `parts` is `sources.pasted`. For anything else this is the identity, so a document's sentences are untouched. */
export function wordsFor(parts: boolean): (text: string) => string {
  return parts ? partWords : (t) => t;
}

/**
 * Finding a phrase in the reader's own document.
 *
 * Client-side, over text the server already shipped — the same reasoning as
 * Library's search. The page carries every page's text for the Text view
 * regardless, so a round trip per keystroke would buy nothing and cost
 * everything on mobile data.
 *
 * **Matching is whitespace-insensitive, and that is the whole difficulty.** A
 * PDF text layer breaks lines wherever the page broke them, so "impact
 * measurement" is stored as "impact\nmeasurement" about as often as not. A
 * plain `indexOf` misses every phrase that happens to straddle a line, which
 * is roughly one in ten — and misses it silently, which is worse, because a
 * search that quietly finds nothing is indistinguishable from a document that
 * does not contain the phrase.
 *
 * So the text is normalised before searching and the offsets are mapped back,
 * rather than searching the normalised text and losing where the match was.
 *
 * **Deliberately NOT de-hyphenated.** PDFs break words across lines as
 * "measure-\nment", and joining those would let "measurement" match. It would
 * also turn "well-\nknown" into "wellknown" and stop "well-known" matching at
 * all. Guessing which hyphens are real is the same class of invention as
 * guessing at headings, so it is left alone and written down.
 */

/** `headings` is the extractor's judgement for this page (see `parsePageText`); absent or null means nobody judged it. */
export type PageText = { page: number; text: string; headings?: number[] | null };

/** A hit: which page, and where in that page's original text. */
export type Match = {
  page: number;
  /** Offsets into the page's raw text, so the matched string can be recovered. */
  start: number;
  end: number;
};

/**
 * Lowercased, with every run of whitespace collapsed to one space, plus a map
 * from each normalised index back to the original.
 *
 * The map is the point. Without it a match can be found and not located.
 */
export function normalise(text: string): { text: string; map: number[] } {
  const out: string[] = [];
  const map: number[] = [];
  let inWhitespace = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (/\s/.test(char)) {
      // One space stands for any run, and it points at the run's first
      // character so a match starting there lands in the right place.
      if (!inWhitespace) {
        out.push(" ");
        map.push(i);
        inWhitespace = true;
      }
      continue;
    }
    inWhitespace = false;
    out.push(char.toLowerCase());
    map.push(i);
  }

  return { text: out.join(""), map };
}

/** The same normalisation a page gets, for the thing being looked for. */
export function normaliseQuery(query: string): string {
  return query.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Every occurrence of `query` across the pages, in reading order.
 *
 * Overlapping matches are not returned — after a hit the scan resumes at its
 * end, so searching "aa" in "aaaa" gives two matches rather than three. That
 * is what a reader stepping through hits expects.
 */
export function findMatches(
  pages: PageText[],
  query: string,
  limit = 500,
): Match[] {
  const needle = normaliseQuery(query);
  if (needle.length === 0) return [];

  const matches: Match[] = [];

  for (const { page, text } of [...pages].sort((a, b) => a.page - b.page)) {
    const { text: hay, map } = normalise(text);
    let from = 0;

    while (matches.length < limit) {
      const at = hay.indexOf(needle, from);
      if (at === -1) break;

      matches.push({
        page,
        start: map[at],
        // The last matched character's original index, plus itself. Not
        // map[at + needle.length], which would be the start of whatever
        // follows and would swallow a trailing space.
        end: map[at + needle.length - 1] + 1,
      });
      from = at + needle.length;
    }

    if (matches.length >= limit) break;
  }

  return matches;
}

/**
 * How a hit reads in the results list: the match with a little of its sentence
 * either side, and where the match sits inside that snippet.
 */
export type Snippet = { text: string; start: number; end: number };

export function snippetFor(
  text: string,
  match: Match,
  context = 40,
): Snippet {
  const from = Math.max(0, match.start - context);
  const to = Math.min(text.length, match.end + context);

  // Collapse the whitespace in the snippet too, or a match that straddles a
  // line break renders with the break still in it.
  const lead = text.slice(from, match.start).replace(/\s+/g, " ");
  const hit = text.slice(match.start, match.end).replace(/\s+/g, " ");
  const tail = text.slice(match.end, to).replace(/\s+/g, " ");

  const prefix = from > 0 ? "…" : "";
  const suffix = to < text.length ? "…" : "";

  return {
    text: `${prefix}${lead}${hit}${tail}${suffix}`,
    start: prefix.length + lead.length,
    end: prefix.length + lead.length + hit.length,
  };
}

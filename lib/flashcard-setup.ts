/**
 * What the flashcard setup form decides that only flashcards decide: its words,
 * its "Generate cards about" select, and the exact request it sends. The rules it
 * shares with the quiz (counts, capacity, topics, when Generate may be pressed,
 * what the server's refusals mean) are in `generation-setup.ts`.
 *
 * From "Master Memory with Smart Flashcards" (380:17637, 380:19701), as corrected
 * in Figma on 6 Oct 2026: a required Title ("Name this deck"), Topics,
 * "Generate cards about" as a SELECT with "Whole document" first, and a count.
 */
import type { IndexEntry } from "./outline";
import type { GenerationScope, TopicOption } from "./generation-setup";

/** Sam's words, from the frames and his rulings (6 Oct 2026), except where noted. */
export const FLASHCARD_SETUP_COPY = {
  heading: "Master Memory with Smart Flashcards",
  subtitle: "Cards written from this document, each one showing the page it came from.",
  getStarted: "Get Started",
  titleLabel: "Title",
  titlePlaceholder: "Name this deck",
  topicsLabel: "Topics",
  aboutLabel: "Generate cards about",
  countLabel: "How Many Cards?",
  countPlaceholder: "Select",
  count: (n: number) => `${n} Cards`,
  generate: "Generate Flashcards",
  /** While the start request is in flight. A button that is disabled with no word
      is how a second press happens (Sam). */
  starting: "Starting…",
  /** The quiz's two sentences with the noun changed. MINE: the frames do not draw them. */
  tooShort: "This document is too short for flashcards",
  supports: (n: number) => `This document supports ${n} cards`,
  capacityFailed: "Couldn't check how many cards this document supports.",
  /** Approved by Sam, 6 Oct 2026. */
  replaces:
    "Generating a new deck replaces the one you have, even if the new one comes out shorter. The old one can't be brought back.",
  /** Why the "about" select is disabled: the index's own line for "no sections". */
  noHeadings: "No sections found in this document.",
} as const;

/** The tool's history card, drawn on 380:17895 (lowercase "flashcards": Sam). */
export const FLASHCARDS_HISTORY_COPY = {
  title: "Flashcards History",
  subtitle: "View your previously generated flashcards",
} as const;

/** "Whole document", first and selected by default in "Generate cards about". */
export const WHOLE_DOCUMENT: TopicOption = {
  id: "document",
  label: "Whole document",
  scope: { kind: "document" },
};

/**
 * "Whole document", then the document's OWN headings, each resolving to the
 * existing section scope (Sam, 6 Oct 2026, Option A). **Never a free-text field and
 * never anything the index did not find:** a heading that is not there is not
 * offered, so nothing is typed that the generator cannot honour.
 *
 * Every level is offered, not only the chapters (Topics offers those). A heading
 * runs from its own page to the page before the next heading at the same or a
 * shallower level, and the last runs to the end. A heading that shares its start
 * page with the next at its level has no range of its own and is dropped; one past
 * the last page is dropped. With no headings the list is just "Whole document", and
 * the select renders disabled (`aboutAvailable`).
 */
export function headingOptions(entries: IndexEntry[], pageCount: number | null): TopicOption[] {
  const options: TopicOption[] = [WHOLE_DOCUMENT];
  if (!pageCount || pageCount < 1) return options;

  // Entries past the last page are dropped FIRST: left in, one would end the
  // heading before it as "up to page 98" in a five-page document.
  const inRange = entries.filter((e) => e.page >= 1 && e.page <= pageCount);
  const used = new Set<string>();
  for (let i = 0; i < inRange.length; i++) {
    const e = inRange[i];
    const next = inRange.slice(i + 1).find((n) => n.level <= e.level);
    const to = next ? next.page - 1 : pageCount;
    if (to < e.page) continue;

    const id = `heading:${e.page}-${to}`;
    if (used.has(id)) continue;
    used.add(id);
    options.push({
      id,
      label: e.title,
      scope: { kind: "section", title: e.title, from_page: e.page, to_page: to },
    });
  }
  return options;
}

/** The select is live only when the document has headings to offer. */
export function aboutAvailable(options: TopicOption[]): boolean {
  return options.length > 1;
}

/**
 * The scope the generator is asked for. "Generate cards about" narrows when a
 * heading is chosen; left on "Whole document" it changes nothing, and Topics
 * decides. So with the defaults this is `{ kind: "document" }`, exactly what the
 * generator has always been sent.
 */
export function effectiveScope(topic: TopicOption, about: TopicOption): GenerationScope {
  return about.id === WHOLE_DOCUMENT.id ? topic.scope : about.scope;
}

/** What the setup form hands its caller. */
export type FlashcardForm = {
  title: string;
  count: number;
  scope: GenerationScope;
};

/**
 * The exact body sent to `generate-flashcards`. Pure so the one thing that must
 * never happen — an "about" string, an empty one included, reaching the
 * generator — can be tested. The generator takes a scope and nothing about topics.
 */
export function startBody(
  sourceId: string,
  form: FlashcardForm,
  replace: boolean,
): Record<string, unknown> {
  return {
    sourceId,
    title: form.title.trim(),
    count: form.count,
    scope: form.scope,
    replace,
  };
}

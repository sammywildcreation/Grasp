/**
 * Is there ENOUGH text on a page to be worth adding (14 Nov 2026, Sam's ruling 1): a link is a source only when Grasp can read enough words from it. A source nothing can be
 * generated from is a bookmark, not a source, and it is refused AT THE PREVIEW so nothing dead lands in the Library.
 *
 * "Enough" is not a number picked for the purpose. It is what the generators themselves need: the smallest question count the quiz and the flashcards offer is five, and
 * each question needs its own askable chunk (`allocateSlots` cuts one slice per question and drops chunks of `EMPTY_PAGE_MAX_CHARS` or fewer). So a page is enough when it
 * cuts into at least `MIN_LINK_CHUNKS` = 5 askable chunks by the very same functions the generators use (`cutParts`, `chunkPages`): then a summary, a quiz and a deck can all
 * be made from it. No YouTube rule, no paywall rule: a video page, a login wall and a page that needs JavaScript each have a title and nothing readable, and fail here by themselves.
 *
 * Pure, so the browser and the tests use the same rule the function does.
 */
import { chunkPages, EMPTY_PAGE_MAX_CHARS } from "./citations.ts";
import { cutParts } from "./text-parts.ts";

/** The smallest number of questions the quiz or the flashcards will make. One askable chunk is owed to each. */
export const MIN_LINK_CHUNKS = 5;

export type LinkTextVerdict = { enough: boolean; chunks: number; words: number; chars: number };

export function linkTextVerdict(text: string): LinkTextVerdict {
  const parts = cutParts(text);
  const chunks = chunkPages(parts.map((p) => ({ page: p.part, text: p.text }))).filter((c) => c.text.length > EMPTY_PAGE_MAX_CHARS).length;
  const words = (text.match(/\p{L}[\p{L}\p{N}'’-]*/gu) ?? []).length;
  return { enough: chunks >= MIN_LINK_CHUNKS, chunks, words, chars: text.length };
}

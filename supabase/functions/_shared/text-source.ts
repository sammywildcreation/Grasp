/**
 * Pasted text, a .txt file or a .docx file: the words the model is given to name it. The rules for what a title may be are `cleanTitle`'s, the same ones audio's title step
 * uses (six words or fewer, no placeholder, no number, enforced in code and never trusted to the prompt), so there is one definition.
 */
import { cleanTitle, titleInput, TITLE_MAX_WORDS, worthTitling } from "./transcription.ts";

export { cleanTitle, titleInput, worthTitling };

export function textTitleSystemPrompt(): string {
  return `You name a piece of text for the person who brought it.

You are given the opening of it. Write a title of at most ${TITLE_MAX_WORDS} words that says what the text is about, using only what is actually written in it.

Rules:
- Reply with the title alone: no quotation marks, no full stop, no label, no explanation.
- Never write a number or a word like "Untitled".
- If the text does not say what it is about, reply with exactly NONE.`;
}

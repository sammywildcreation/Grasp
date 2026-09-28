/**
 * What the delete confirm says, composed from what actually exists.
 *
 * The frame (5636:7376) writes the sentence out in full: "The quiz, the
 * flashcards and the summary made from this file are deleted with it." That is
 * true of a source with all three and untrue of every source in the database
 * today, because quiz and flashcards are Phase 3 and have never been generated.
 *
 * Naming things that were never made is the same failure as telling a reader
 * page 15 was empty — a claim on screen the data does not support — and a
 * destructive confirm is the worst place to keep one. It is also the wrong way
 * round practically: a confirm that always says the same three things stops
 * being read, and one that varies gets read. The specificity is the mechanism.
 *
 * So the sentence shape is the frame's and only the list moves.
 */

export type ActivityKind = "transcript" | "quiz" | "flashcards" | "summary";

/**
 * The frame's order — quiz, flashcards, summary — with transcript at the
 * front, because it is made first and the other three are made from it.
 * A source with all of quiz, flashcards and summary therefore reads exactly as
 * the frame draws it.
 */
const ORDER: ActivityKind[] = ["transcript", "quiz", "flashcards", "summary"];

const LABELS: Record<ActivityKind, string> = {
  transcript: "transcript",
  quiz: "quiz",
  flashcards: "flashcards",
  summary: "summary",
};

/**
 * The same four, Title case, for the Library row's chips.
 *
 * The row and the confirm must agree about what exists: a row that shows no
 * Transcript chip beside a confirm that promises to delete the transcript is
 * two screens disagreeing about the reader's own data. They share
 * `deletableKinds` for that reason — only the casing differs.
 */
export const CHIP_LABELS: Record<ActivityKind, string> = {
  transcript: "Transcript",
  quiz: "Quiz",
  flashcards: "Flashcards",
  summary: "Summary",
};

function isActivityKind(kind: string): kind is ActivityKind {
  return kind in LABELS;
}

/**
 * Whatever came back from the database, in the order the sentence wants it.
 *
 * `hasTranscript` is separate because a transcript is not an activity:
 * `activities.kind` allows only summary, quiz and flashcards, and the
 * transcripts table is keyed to the source. Reading `activities` alone would
 * therefore delete a recording's transcript without ever naming it.
 */
export function deletableKinds(
  activities: { kind: string }[] | null | undefined,
  hasTranscript = false,
): ActivityKind[] {
  const present = new Set((activities ?? []).map((a) => a.kind));
  if (hasTranscript) present.add("transcript");
  return ORDER.filter((kind) => present.has(kind));
}

/**
 * "quiz", "quiz and the summary", "quiz, the flashcards and the summary".
 *
 * Each item after the first carries its own "the", because the sentence opens
 * with "The" and the frame repeats it: "The quiz, the flashcards and the
 * summary". Not `formatPageSentence` — that joins bare numbers, and an article
 * per item is the whole difference.
 */
function joinWithThe(labels: string[]): string {
  if (labels.length === 1) return labels[0];
  const rest = labels.slice(1).map((l) => `the ${l}`);
  const last = rest.pop()!;
  return [labels[0], ...rest].join(", ") + ` and ${last}`;
}

/**
 * The dialog's body copy.
 *
 * Both sentences change when nothing has been made. Two sentences opening with
 * "Nothing" read badly, and "It" then points at the file — which in that case
 * is the only thing at stake.
 */
export function deletionSentence(kinds: ActivityKind[]): string {
  if (kinds.length === 0) {
    return "Nothing has been made from this file yet. It cannot be recovered afterwards.";
  }

  // "The flashcards ... are deleted" even when flashcards is the only one:
  // it is a single activity with a plural name.
  const plural = kinds.length > 1 || kinds[0] === "flashcards";
  const list = joinWithThe(kinds.map((k) => LABELS[k]));

  return (
    `The ${list} made from this file ${plural ? "are" : "is"} deleted with it. ` +
    "Nothing here can be recovered afterwards."
  );
}

/** The dialog's title. Curly quotes and the question mark outside them. */
export function deletionTitle(title: string): string {
  return `Delete “${title}”?`;
}

export { isActivityKind };

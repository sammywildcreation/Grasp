/**
 * The words for a link that cannot be added (14 Nov 2026), one place for the function (which stores them when an add fails) and the screen.
 *
 * SAM'S, verbatim: the title "Couldn't reach this link" (frame `Link failed — cannot fetch`). His body, "The video may be private or removed. Check the address and
 * try again.", is written for a video, and Grasp has no video logic, so it is not used as written: the unreachable body below keeps its shape with "page" for "video" and one
 * clause added ("or it may not let Grasp in": many sites refuse a program, and that is the commonest reason a page cannot be reached).
 * EVERYTHING ELSE HERE IS MINE, and flagged in CLAUDE.md: the other titles and bodies.
 *
 * A link that cannot be read is a normal outcome, not a fault: the screen says so plainly and offers Try again, nothing more.
 */
export type LinkReason = "invalid" | "not_public" | "unreachable" | "unreadable" | "too_little";

export const LINK_REASON_COPY: Record<LinkReason, { title: string; body: string }> = {
  unreachable: {
    title: "Couldn't reach this link",
    body: "The page may be private or removed, or it may not let Grasp in. Check the address and try again.",
  },
  not_public: {
    title: "Couldn't reach this link",
    body: "Grasp can only read public web pages.",
  },
  unreadable: {
    title: "Couldn't read this link",
    body: "This address isn't a web page Grasp can read. It may be a file, or too large.",
  },
  too_little: {
    title: "Not enough to read here",
    body: "This page has too little text to make anything from. A page that is mostly video or pictures, or that needs a sign-in or JavaScript to show its words, can't be read.",
  },
  invalid: {
    title: "That isn't a web address",
    body: "Check that it starts with https:// and try again.",
  },
};

/** How a fetch refusal reads to a person. */
export function reasonForFetch(why: string): LinkReason {
  switch (why) {
    case "invalid":
      return "invalid";
    case "not_public":
      return "not_public";
    case "not_a_page":
    case "too_big":
      return "unreadable";
    default:
      return "unreachable"; // unreachable, too_many_redirects
  }
}

export const isLinkReason = (v: unknown): v is LinkReason => typeof v === "string" && v in LINK_REASON_COPY;

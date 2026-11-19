import { resetCopy } from "@/lib/auth/reset";

/**
 * What a waiting screen says when it can no longer read how its work is going (19 Nov 2026).
 *
 * NO NEW COPY. The sentence is the one the reset flow already shows when a request never reaches the server
 * (`resetCopy.unreachable`), imported so the two cannot drift, and the button is the label every other retry in the
 * product carries. The presentation is the existing `Notice` with the existing secondary `Button`
 * (`components/ConnectionLost.tsx`), the same shape as the quiz's "Still loading" and "That didn't work" notes.
 *
 * Why it exists: a screen that says "Writing the summary..." for work it can no longer see is a spinner that lies. A person who
 * sees an error retries; a person who sees a spinner waits (Sam's ruling, 19 Nov 2026).
 */
export const CONNECTION_LOST_COPY = {
  title: resetCopy.unreachable,
  retry: "Try again",
} as const;

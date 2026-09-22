/**
 * Upload limits.
 *
 * These live outside app/(app)/actions.ts deliberately. That file is
 * "use server", and such a file may only export async functions — exporting a
 * constant from it does not fail that one export, it breaks the entire module,
 * so every action in the file returns 500. That is what happened here, and it
 * looked like a hung upload rather than a broken import.
 *
 * Anything shared between the client and a server action belongs in a plain
 * module like this one.
 */

/** The upload screen says "PDF, up to 50MB." */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** DOCX and TXT go back when they work. */
export const ACCEPTED_MIME_TYPES = new Set(["application/pdf"]);

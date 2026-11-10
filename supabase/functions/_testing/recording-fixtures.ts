/**
 * A recording to run the generators against: a transcript of ten-second segments, seeded the way a finished
 * transcription leaves it. Shared by the summary's and the quiz's recording tests, so both read the same recording.
 */
import type { PGlite } from "npm:@electric-sql/pglite@0.5.8";
import { seedUser, USER_A } from "./harness.ts";

/** A segment is ten seconds and about 260 characters: twelve to a unit, three chunks to a unit. */
export const SEGMENT_MS = 10_000;
export const LINE =
  "The speaker explains how an output is what a programme produces and an outcome is what changes for the people it reaches, and why the two must be measured apart.";

export function transcriptOf(
  count: number,
  quiet: (i: number) => boolean = () => false,
  /** Segments a fake model writes a page number about (marker "[pagey]"). */
  pagey: (i: number) => boolean = () => false,
) {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    text: `${quiet(i) ? "[quiet] " : ""}${pagey(i) ? "[pagey] " : ""}Segment ${i} ${LINE}`,
    start_ms: i * SEGMENT_MS,
    end_ms: (i + 1) * SEGMENT_MS,
  }));
}

export async function seedRecording(db: PGlite, segments: unknown[], durationMs: number | null, status = "ready", kind = "audio"): Promise<string> {
  await seedUser(db, USER_A);
  const id = (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, title, status, storage_path, duration_ms)
     values ($1, $5, 'Interview', $2, $4, $3) returning id`,
    [USER_A, status, durationMs, `${USER_A}/audio/original.m4a`, kind],
  )).rows[0].id;
  await db.query(
    `insert into public.transcripts (source_id, provider, status, full_text, segments) values ($1, 'groq', 'ready', 'x', $2::jsonb)`,
    [id, JSON.stringify(segments)],
  );
  return id;
}

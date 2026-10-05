"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ACCEPTED_MIME_TYPES, MAX_UPLOAD_BYTES } from "@/lib/upload";
import {
  interpretCapacity,
  interpretStart,
  type CapacityResult,
  type QuestionTypeChoice,
  type LevelChoice,
  type QuizScope,
  type StartQuizResult,
} from "@/lib/quiz-setup";

// Nothing but async functions may be exported from this file. The limits it
// enforces live in @/lib/upload for that reason — see the note there.

export type UploadTicket =
  | { ok: true; sourceId: string; path: string; token: string }
  | { ok: false; error: string };

/**
 * Creates the source row and a signed upload URL. The file itself never comes
 * through here — serverless bodies cap around 4.5MB and a real document is
 * bigger, so the client uploads straight to Storage with this token.
 */
export async function createUpload(
  name: string,
  size: number,
  mimeType: string,
): Promise<UploadTicket> {
  if (!ACCEPTED_MIME_TYPES.has(mimeType)) {
    return { ok: false, error: "Only PDF is supported so far." };
  }
  if (size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "That file is over 50MB." };
  }

  const supabase = await createClient();

  // Local verification, same as the proxy and the app layout. Cryptographically
  // equivalent to asking the Auth server, and RLS enforces ownership at the
  // database regardless — so the round trip bought nothing but a second of
  // latency on the slowest thing a user does.
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;
  if (!user) return { ok: false, error: "Not signed in." };

  const { data: source, error: insertError } = await supabase
    .from("sources")
    .insert({
      user_id: String(user.sub),
      kind: "document",
      title: name.replace(/\.[^.]+$/, ""),
      original_name: name,
      mime_type: mimeType,
      size_bytes: size,
      status: "pending",
    })
    .select("id")
    .single();

  if (insertError || !source) {
    return { ok: false, error: insertError?.message ?? "Could not create source." };
  }

  // sources/{user_id}/{source_id}/original.pdf — the owner is the first path
  // segment, which is what the storage policy checks.
  const path = `${String(user.sub)}/${source.id}/original.pdf`;
  const { data: signed, error: signError } = await supabase.storage
    .from("sources")
    .createSignedUploadUrl(path);

  if (signError || !signed) {
    await supabase.from("sources").delete().eq("id", source.id);
    return { ok: false, error: signError?.message ?? "Could not sign upload." };
  }

  await supabase.from("sources").update({ storage_path: path }).eq("id", source.id);

  return { ok: true, sourceId: source.id, path, token: signed.token };
}

/**
 * Hands the source to the extraction function. That function answers 202 and
 * keeps working, so this returns as soon as the job is accepted rather than
 * waiting for a 192-page PDF to finish.
 */
export async function startExtraction(
  sourceId: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke("extract-document", {
    body: { sourceId },
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Same shape, for the generation stage.
 *
 * A 409 is not a failure. The function refuses to start a second generation
 * while one is alive, and the right response is to attach to the one that is
 * running — so it comes back as `ok` with `alreadyRunning`, carrying the
 * activity to watch. Reporting it as an error told the reader their summary had
 * failed while it was being written.
 */
export async function startSummary(sourceId: string): Promise<{
  ok: boolean;
  error?: string;
  alreadyRunning?: boolean;
  activityId?: string;
}> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke("generate-summary", {
    body: { sourceId },
  });
  if (!error) return { ok: true };

  const response = (error as { context?: Response }).context;
  if (response && response.status === 409) {
    const body = await response.json().catch(() => null);
    const activityId =
      body && typeof body.activityId === "string" && body.activityId
        ? body.activityId
        : undefined;
    return { ok: true, alreadyRunning: true, activityId };
  }
  return { ok: false, error: error.message };
}

/**
 * How many questions this source — or one section of it — can support. Free: the
 * function answers it without a model call, which is what lets the form disable
 * the counts the text cannot carry before anything is spent.
 */
export async function getQuizCapacity(
  sourceId: string,
  scope: QuizScope,
): Promise<CapacityResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: { sourceId, action: "capacity", scope },
  });
  if (!error) return interpretCapacity(200, data);

  const response = (error as { context?: Response }).context;
  if (response) {
    const body = await response.json().catch(() => null);
    return interpretCapacity(response.status, body);
  }
  return { ok: false, error: error.message };
}

/**
 * Starts a quiz. The refusals about the reader's own state come back as codes,
 * not as errors (see `interpretStart`): a run already going is a thing to attach
 * to, and a quiz that would be replaced is a question for the reader.
 */
export async function startQuiz(
  sourceId: string,
  form: {
    title: string;
    count: number;
    questionType: QuestionTypeChoice;
    level: LevelChoice;
    scope: QuizScope;
  },
  replace: boolean,
): Promise<StartQuizResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      sourceId,
      title: form.title.trim(),
      count: form.count,
      questionType: form.questionType,
      difficulty: form.level,
      scope: form.scope,
      replace,
    },
  });
  if (!error) return interpretStart(202, data);

  const response = (error as { context?: Response }).context;
  if (response) {
    const body = await response.json().catch(() => null);
    return interpretStart(response.status, body);
  }
  return { ok: false, code: "failed", error: error.message };
}

/**
 * Stops a quiz that is being written, for real: the function flips the activity,
 * restores the reader's older quiz if there is one and deletes only what this run
 * wrote; the worker stops at its next call. `not_running` is not a failure — the
 * run ended on its own a moment before the press — so it comes back as `ok` and
 * the caller reads the row to see how it ended.
 */
export async function cancelQuiz(
  sourceId: string,
): Promise<{ ok: true; status?: "ready" | "partial" | "failed"; wasRunning: boolean } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: { sourceId, action: "cancel" },
  });
  if (!error) {
    const status =
      data && typeof data.status === "string" ? (data.status as "ready" | "partial" | "failed") : undefined;
    return { ok: true, status, wasRunning: true };
  }
  const response = (error as { context?: Response }).context;
  if (response && response.status === 409) return { ok: true, wasRunning: false };
  return { ok: false, error: error.message };
}

/**
 * Deletes a source and everything made from it.
 *
 * **The row goes first, then the object.** Weighed by what the reader sees
 * when half of it fails. Row gone and storage failing leaves an invisible
 * orphan: it costs a little storage, nobody notices, a sweep collects it.
 * Storage gone and the row failing leaves a source still in their Library that
 * opens to nothing — visible, and it reads as data loss even though deleting
 * was what they asked for. So the visible failure is the one designed out.
 *
 * **The Postgres cascade does the rest, and it is real.** Every child FK is
 * `on delete cascade` from the Phase 1 migrations, so `source_pages`,
 * `activities` and — through activities — `summaries`, `quiz_questions` and
 * `flashcards` all go with the row. Nothing here deletes them one by one.
 *
 * The deliberate exception is `generation_runs`, which is `on delete set null`
 * and survives. Those rows hold counts, durations and error codes about our
 * own process, not the reader's work.
 *
 * **A delete that RLS refuses succeeds with zero rows**, which is why this
 * counts them instead of trusting the absence of an error. Returning ok on a
 * delete that did not happen is the one outcome worse than failing.
 */
export async function deleteSource(
  sourceId: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();

  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };

  // Read the path before the row is gone: it is the only pointer to the file,
  // and after the delete there is no way to find it again.
  const { data: source } = await supabase
    .from("sources")
    .select("storage_path")
    .eq("id", sourceId)
    .maybeSingle();

  const { error, count } = await supabase
    .from("sources")
    .delete({ count: "exact" })
    .eq("id", sourceId);

  if (error) return { ok: false, error: error.message };
  if (!count) return { ok: false, error: "That source is not yours to delete." };

  if (source?.storage_path) {
    const { error: storageError } = await supabase.storage
      .from("sources")
      .remove([source.storage_path]);

    // Recorded and moved past, on purpose. The reader asked for the source to
    // be gone and it is gone; an orphaned object is our problem, not theirs,
    // and failing here would report a delete that did happen as one that did
    // not.
    if (storageError) {
      console.error(
        `[delete] orphaned object ${source.storage_path}: ${storageError.message}`,
      );
    }
  }

  revalidatePath("/library");
  revalidatePath("/home");
  return { ok: true };
}

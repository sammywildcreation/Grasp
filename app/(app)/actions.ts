"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { classifyUpload, documentHasParts, documentOverSizeMessage, isTimedKind, isTimedUpload, maxBytesForUpload, MAX_AUDIO_BYTES } from "@/lib/upload";
import { LISTEN, MAX_AUDIO_DURATION_MS, SQUEEZE, SQUEEZE_COPY } from "@/lib/squeeze";
import type { OriginalState } from "@/lib/original-state";
import { checkRange } from "@/lib/media-range";
import { AVATAR_BUCKET, AVATAR_MAX_BYTES, AVATAR_URL_SECONDS, checkName, isAvatarPath } from "@/lib/profile";
import { MAX_TEXT_CHARS, MIN_TEXT_CHARS, refusalFor } from "../../supabase/functions/_shared/text-parts";
import { cleanSubject, extensionForMime, RECORDING_MAX_MS } from "@/lib/recording";
import {
  FLASHCARDS_START,
  interpretCapacity,
  interpretStart,
  type CapacityResult,
  type GenerationScope,
  type StartResult,
} from "@/lib/generation-setup";
import { startBody, type FlashcardForm } from "@/lib/flashcard-setup";
import type { QuestionTypeChoice, LevelChoice } from "@/lib/quiz-setup";
import { parseLinkUrl } from "../../supabase/functions/_shared/link-guard";
import type { LinkReason } from "../../supabase/functions/_shared/link-copy";
import type { LinkPreview } from "@/lib/link-box";
import { changePassword, type ChangeOutcome } from "@/lib/change-password";
import { deleteResultFrom, type DeleteResult } from "@/lib/delete-account";
import type { DeckSummary } from "@/lib/flashcard-deck";
import { applyTimes, idsNeedingTimes, lastRatings, parseQueue, parseSummary, type ReviewCard } from "@/lib/flashcard-review";

// Nothing but async functions may be exported from this file. The limits it
// enforces live in @/lib/upload for that reason — see the note there.

export type UploadTicket =
  | { ok: true; sourceId: string; path: string; token: string }
  | { ok: false; error: string };

/**
 * The sidebar's Recent list is fetched by the app LAYOUT, and a layout is not re-rendered when you navigate (measured on this Next: a push leaves it as it
 * was). So a new or deleted source did not reach it until a reload. Revalidating the layout from a server action re-renders it inside that action's own
 * response: no extra request (measured), the page stays where it is. Called wherever a source is created or removed (23 Nov 2026).
 */
function revalidateRecent() {
  revalidatePath("/", "layout");
}

/**
 * Called when a source becomes ready, just before the screen navigates to it: the job may have written a better title (audio, text, Word and text
 * files are named from their content, seconds after the row was made), and the sidebar should say it by the time the source opens. Done as an
 * action BEFORE the navigation, not a `router.refresh()` after it, because push-then-refresh fetches the source page twice and swaps the sidebar's
 * title a moment after the page appears (measured).
 */
export async function refreshRecent(): Promise<void> {
  revalidateRecent();
}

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
  // The server decides what an upload is, from what it was told; the client's own check is a courtesy.
  const upload = classifyUpload(name, mimeType);
  // A video never comes this way: it is never uploaded (only its sound and a thumbnail are), and `createAudioUpload` is the one door.
  if (!upload || upload.kind === "video") {
    return { ok: false, error: "That file type isn't supported yet." };
  }
  // The audio path through the browser's squeezer is `createAudioUpload`, which has no byte limit. This one is a document's, and the
  // old single-file route for audio, which keeps Groq's cap because the file it takes is what gets transcribed.
  if (upload.kind === "audio" ? size > MAX_AUDIO_BYTES : size > maxBytesForUpload(upload)) {
    return {
      ok: false,
      error: upload.kind === "audio" ? "That file is over 25MB." : documentOverSizeMessage(upload),
    };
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
      kind: upload.kind,
      // A Word or text file has PARTS, not pages (13 Nov 2026), exactly as pasted text does; a PDF is the one document with pages.
      has_parts: documentHasParts(upload),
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

  // sources/{user_id}/{source_id}/original.{ext} — the owner is the first path
  // segment, which is what the storage policy checks. A document's is always
  // original.pdf; an audio file keeps its own extension, which is what Groq
  // reads the format from.
  const path = `${String(user.sub)}/${source.id}/original.${upload.ext}`;
  const { data: signed, error: signError } = await supabase.storage
    .from("sources")
    .createSignedUploadUrl(path);

  if (signError || !signed) {
    await supabase.from("sources").delete().eq("id", source.id);
    return { ok: false, error: signError?.message ?? "Could not sign upload." };
  }

  await supabase.from("sources").update({ storage_path: path }).eq("id", source.id);

  revalidateRecent();
  return { ok: true, sourceId: source.id, path, token: signed.token };
}

export type AudioUploadTicket =
  | {
      ok: true;
      sourceId: string;
      /** The squeezed copy: uploaded first, and transcribed. */
      squeezed: { path: string; token: string };
      /** The LISTENING copy the browser makes for the player (`LISTEN`): made and uploaded after, in the background. Not the reader's original. */
      original: { path: string; token: string };
      /** A video's thumbnail, when the browser took one: a few kilobytes, uploaded before transcription starts. Never the video itself. */
      thumbnail: { path: string; token: string } | null;
      /** What the source was stored as. A file that said "video" and has no picture is stored as audio, because that is what it is. */
      kind: "audio" | "video";
    }
  | { ok: false; error: string };

/**
 * An audio upload is TWO files (audio slice two): the browser squeezes the audio to a speech-bitrate copy and sends that first so
 * transcription can start at once, then makes a LISTENING copy of its own and sends that in the background for the player (it used to
 * send the reader's original, which the storage plan caps at 50 MB). There is no size limit here: the limit a reader meets is length,
 * which the browser measured (`durationMs`) and which is checked again here. `size_bytes` stays the size of the reader's own file: it is
 * how "choose the file again" recognises the file they brought.
 *
 * VIDEO (10 Nov 2026) comes through the same door and is the same two files: the video itself is NEVER uploaded (Sam's ruling; it plays from
 * the reader's own file, `lib/local-media.ts`). What is added is a THUMBNAIL ticket when the browser took a frame. `video` says what the
 * browser found: a file classified as video that has no picture at all is stored as audio.
 */
export async function createAudioUpload(
  name: string,
  originalBytes: number,
  mimeType: string,
  durationMs: number,
  video: { hasPicture: boolean; withThumbnail: boolean } = { hasPicture: true, withThumbnail: false },
): Promise<AudioUploadTicket> {
  const upload = classifyUpload(name, mimeType);
  if (!upload || !isTimedUpload(upload.kind)) return { ok: false, error: "That file type isn't supported yet." };
  const kind: "audio" | "video" = upload.kind === "video" && video.hasPicture ? "video" : "audio";
  if (!Number.isFinite(durationMs) || durationMs <= 0) return { ok: false, error: SQUEEZE_COPY.unreadable };
  if (durationMs > MAX_AUDIO_DURATION_MS) return { ok: false, error: kind === "video" ? SQUEEZE_COPY.tooLongVideo : SQUEEZE_COPY.tooLong };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;
  if (!user) return { ok: false, error: "Not signed in." };

  const { data: source, error: insertError } = await supabase
    .from("sources")
    .insert({
      user_id: String(user.sub),
      kind,
      title: name.replace(/\.[^.]+$/, ""),
      original_name: name,
      mime_type: mimeType,
      size_bytes: originalBytes,
      status: "pending",
      original_state: "uploading",
      original_state_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (insertError || !source) return { ok: false, error: insertError?.message ?? "Could not create source." };

  const base = `${String(user.sub)}/${source.id}`;
  const squeezedPath = `${base}/squeezed.${SQUEEZE.extension}`;
  const originalPath = `${base}/listen.${LISTEN.extension}`;
  const thumbnailPath = `${base}/thumbnail.jpg`;
  const wantsThumbnail = kind === "video" && video.withThumbnail;
  const [squeezed, original, thumb] = await Promise.all([
    supabase.storage.from("sources").createSignedUploadUrl(squeezedPath, { upsert: true }),
    supabase.storage.from("sources").createSignedUploadUrl(originalPath, { upsert: true }),
    wantsThumbnail ? supabase.storage.from("sources").createSignedUploadUrl(thumbnailPath, { upsert: true }) : Promise.resolve(null),
  ]);
  if (squeezed.error || !squeezed.data || original.error || !original.data) {
    await supabase.from("sources").delete().eq("id", source.id);
    return { ok: false, error: squeezed.error?.message ?? original.error?.message ?? "Could not sign upload." };
  }
  await supabase.from("sources").update({ storage_path: originalPath, transcribe_path: squeezedPath }).eq("id", source.id);

  revalidateRecent();
  return {
    ok: true,
    sourceId: source.id,
    squeezed: { path: squeezedPath, token: squeezed.data.token },
    original: { path: originalPath, token: original.data.token },
    // A thumbnail that could not be signed is a source without a picture, never a failed upload.
    thumbnail: thumb && !thumb.error && thumb.data ? { path: thumbnailPath, token: thumb.data.token } : null,
    kind,
  };
}

export type RecordingUploadTicket =
  | {
      ok: true;
      sourceId: string;
      /** The recording EXACTLY AS IT WAS MADE: uploaded FIRST, before anything is done to it, so a failure later never loses it. Null only for a type Grasp cannot name an extension for. */
      raw: { path: string; token: string } | null;
      /** What transcription reads: the squeezed copy. Null when the recording as made IS the transcription copy (`from: "raw"`, the switch that is off), where `raw` is that object. */
      transcribe: { path: string; token: string } | null;
      /** The LISTENING copy the browser makes for the player, exactly as an uploaded audio file has one. */
      original: { path: string; token: string };
    }
  | { ok: false; error: string };

/**
 * A RECORDING (Record, 11 Nov 2026) becomes a source of kind "recording" and then takes the path uploaded audio takes: transcribe-source, the title, the chapters, the
 * player, trim, summary, quiz, flashcards. This is the whole of what is new on the server for it: one source row and its signed uploads.
 *
 * - `subject` is the "what is this about?" field, the first thing that has ever filled `sources.subject_hint` (it reaches Groq as its prompt, where
 *   transcription goes wrong: proper nouns and technical words). It is optional; empty is stored as null.
 * - THREE objects, in the order they are uploaded: `raw` (the recording as made: the locked rule that raw audio is saved before transcription starts), `transcribe`
 *   (the squeezed copy transcription reads) and `original` (the listening copy). `from` says whether transcription reads a squeezed copy (the default) or the raw
 *   recording itself, decided in the browser on the REAL blob (`planTranscription`).
 * - The length was measured by the browser's own clock (a recorder pauses without a gap, so it is the recorded time) and is held to the same two hours.
 * - `size_bytes` is the recording's size; `title` is the reader's own words or the moment (`defaultRecordingTitle`), until Grasp writes a better one.
 */
export async function createRecordingUpload(input: {
  title: string;
  subject: string;
  durationMs: number;
  bytes: number;
  mimeType: string;
  from: "raw" | "squeezed";
}): Promise<RecordingUploadTicket> {
  const { durationMs, bytes, mimeType, from } = input;
  if (!Number.isFinite(durationMs) || durationMs <= 0) return { ok: false, error: "That recording has no length." };
  if (durationMs > RECORDING_MAX_MS + 2000) return { ok: false, error: SQUEEZE_COPY.tooLong.replace("This audio", "This recording") };
  if (!Number.isFinite(bytes) || bytes <= 0) return { ok: false, error: "That recording is empty." };
  const ext = extensionForMime(mimeType);
  if (from === "raw" && !ext) return { ok: false, error: "That recording is in a format Grasp cannot read." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;
  if (!user) return { ok: false, error: "Not signed in." };

  const title = input.title.replace(/\s+/g, " ").trim().slice(0, 120) || "Recording";
  const subject = cleanSubject(input.subject);
  const { data: source, error: insertError } = await supabase
    .from("sources")
    .insert({
      user_id: String(user.sub),
      kind: "recording",
      title,
      original_name: `${title}.${ext ?? "webm"}`,
      mime_type: mimeType || null,
      size_bytes: bytes,
      subject_hint: subject || null,
      status: "pending",
      original_state: "uploading",
      original_state_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (insertError || !source) return { ok: false, error: insertError?.message ?? "Could not create source." };

  const base = `${String(user.sub)}/${source.id}`;
  const rawPath = ext ? `${base}/recording.${ext}` : null;
  const squeezedPath = `${base}/squeezed.${SQUEEZE.extension}`;
  const listenPath = `${base}/listen.${LISTEN.extension}`;
  const transcribePath = from === "raw" ? (rawPath as string) : squeezedPath;
  const sign = (path: string) => supabase.storage.from("sources").createSignedUploadUrl(path, { upsert: true });
  const [raw, squeezed, original] = await Promise.all([
    rawPath ? sign(rawPath) : Promise.resolve(null),
    from === "squeezed" ? sign(squeezedPath) : Promise.resolve(null),
    sign(listenPath),
  ]);
  const failed = (r: Awaited<ReturnType<typeof sign>> | null) => r !== null && (r.error || !r.data);
  if (failed(raw) || failed(squeezed) || original.error || !original.data) {
    await supabase.from("sources").delete().eq("id", source.id);
    return { ok: false, error: raw?.error?.message ?? squeezed?.error?.message ?? original.error?.message ?? "Could not sign upload." };
  }
  await supabase
    .from("sources")
    .update({ storage_path: listenPath, transcribe_path: transcribePath, raw_path: from === "squeezed" ? rawPath : null })
    .eq("id", source.id);
  revalidateRecent();
  return {
    ok: true,
    sourceId: source.id,
    raw: raw?.data ? { path: rawPath as string, token: raw.data.token } : null,
    transcribe: squeezed?.data ? { path: squeezedPath, token: squeezed.data.token } : null,
    original: { path: listenPath, token: original.data.token },
  };
}

/**
 * Is the recording REALLY on the server? The screen says "Recording saved ... it cannot be lost from here" (Sam's words), and that sentence is only
 * true if the object is there and is exactly the size the browser sent, so this looks before the screen says it. A size that cannot be read is not
 * verified, for the reason `finishOriginalUpload` gives: a false "not saved" costs the reader one more try with the recording still in their tab, and a
 * false "saved" is a recording they believe is safe and is not.
 */
export async function confirmRecordingSaved(sourceId: string, bytes: number): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims || !Number.isFinite(bytes) || bytes <= 0) return { ok: false };
  const { data: source } = await supabase.from("sources").select("raw_path, transcribe_path, kind").eq("id", sourceId).maybeSingle();
  // The object that is the recording: the raw one, or (when the recording as made IS the transcription copy) the transcription copy.
  const path = source?.raw_path ?? source?.transcribe_path ?? null;
  if (!path || source?.kind !== "recording") return { ok: false };
  const slash = path.lastIndexOf("/");
  const name = path.slice(slash + 1);
  const { data: listed } = await supabase.storage.from("sources").list(path.slice(0, slash), { search: name });
  const object = listed?.find((o) => o.name === name);
  const size = (object?.metadata as { size?: number } | null | undefined)?.size;
  return { ok: Boolean(object) && typeof size === "number" && size === bytes };
}

/**
 * The thumbnail has been sent. `thumbnail_path` is set only when the object is really there and exactly the size the browser says it sent,
 * so a row never points at nothing; anything else leaves the source without a picture, which is a complete, working source.
 */
export async function finishThumbnailUpload(sourceId: string, bytes: number): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false };
  const { data: source } = await supabase.from("sources").select("storage_path, kind").eq("id", sourceId).maybeSingle();
  if (!source?.storage_path || source.kind !== "video" || !Number.isFinite(bytes) || bytes <= 0) return { ok: false };
  const folder = source.storage_path.slice(0, source.storage_path.lastIndexOf("/"));
  const { data: listed } = await supabase.storage.from("sources").list(folder, { search: "thumbnail.jpg" });
  const object = listed?.find((o) => o.name === "thumbnail.jpg");
  const size = (object?.metadata as { size?: number } | null | undefined)?.size;
  if (!object || size !== bytes) return { ok: false };
  const { data, error } = await supabase
    .from("sources")
    .update({ thumbnail_path: `${folder}/thumbnail.jpg` })
    .eq("id", sourceId)
    .select("id");
  return { ok: !error && Boolean(data && data.length > 0) };
}

/**
 * The background making and upload of the listening copy has ended, one way or the other. The row is the record the page reads: 'ready'
 * only when the object is really there and exactly the size the browser says it sent; otherwise 'failed', and the source goes on working
 * without playback. (The column keeps its original name, `original_state`; it now describes the playback file.)
 */
export async function finishOriginalUpload(
  sourceId: string,
  uploaded: boolean,
  bytes: number,
): Promise<{ ok: true; state: "ready" | "failed" } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };
  const { data: source } = await supabase.from("sources").select("storage_path").eq("id", sourceId).maybeSingle();
  if (!source?.storage_path) return { ok: false, error: "Not found." };

  let state: "ready" | "failed" = "failed";
  if (uploaded && Number.isFinite(bytes) && bytes > 0) {
    const slash = source.storage_path.lastIndexOf("/");
    const { data: listed } = await supabase.storage
      .from("sources")
      .list(source.storage_path.slice(0, slash), { search: source.storage_path.slice(slash + 1) });
    const object = listed?.find((o) => o.name === source.storage_path!.slice(slash + 1));
    const size = (object?.metadata as { size?: number } | null | undefined)?.size;
    // A size we cannot read is not verified, and an unverified copy is not called ready: a false "failed" costs the reader one more
    // choosing of the file, a false "ready" is a player with nothing to play.
    if (object && typeof size === "number" && size === bytes) state = "ready";
  }
  const { error } = await supabase
    .from("sources")
    .update({ original_state: state satisfies Exclude<OriginalState, null>, original_state_at: new Date().toISOString() })
    .eq("id", sourceId);
  if (error) return { ok: false, error: error.message };
  return { ok: true, state };
}

/**
 * A fresh signed URL to upload the listening copy again, for a source whose copy never arrived. The row goes back to 'uploading'.
 *
 * An audio source made before 9 Nov 2026 has the reader's ORIGINAL at its path (`original.m4a`): a listening copy is WebM and must not
 * be written under another format's name, so the source is pointed at `listen.webm` in the same folder. Nothing else reads the path.
 */
export async function createOriginalTicket(
  sourceId: string,
): Promise<{ ok: true; path: string; token: string; bytes: number | null } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };
  const { data: source } = await supabase.from("sources").select("storage_path, size_bytes, kind").eq("id", sourceId).maybeSingle();
  if (!source?.storage_path || !isTimedKind(source.kind)) return { ok: false, error: "Not found." };
  const folder = source.storage_path.slice(0, source.storage_path.lastIndexOf("/"));
  const path = `${folder}/listen.${LISTEN.extension}`;
  const { data: signed, error } = await supabase.storage.from("sources").createSignedUploadUrl(path, { upsert: true });
  if (error || !signed) return { ok: false, error: error?.message ?? "Could not sign upload." };
  await supabase
    .from("sources")
    .update({ storage_path: path, original_state: "uploading", original_state_at: new Date().toISOString() })
    .eq("id", sourceId);
  return { ok: true, path, token: signed.token, bytes: (source.size_bytes as number | null) ?? null };
}

/**
 * Remember (or forget) the part of an audio source the reader chose: "Select Part" and "Clear" (AUDIO-VIDEO-UI.md 2.6).
 *
 * It SCOPES GENERATION and nothing else (read by summary, quiz and flashcards in part two): the file is not cut, nothing is
 * re-encoded, no source is made, and the transcript and chapters stay whole. Checked here against the length stored on the row, with
 * the same function the screen uses, and again by the table's own constraint: a range that is not after its start, or runs past the end,
 * is refused here and could not be stored anyway. `null` clears it.
 */
export async function setSourceRange(
  sourceId: string,
  range: { startMs: number; endMs: number } | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };

  const { data: source } = await supabase.from("sources").select("kind, duration_ms").eq("id", sourceId).maybeSingle();
  if (!source || !isTimedKind(source.kind)) return { ok: false, error: "Not found." };

  if (range !== null) {
    const checked = checkRange(range.startMs, range.endMs, (source.duration_ms as number | null) ?? null);
    if (!checked.ok) return { ok: false, error: "That part can't be used." };
  }

  const { data, error } = await supabase
    .from("sources")
    .update({ range_start_ms: range?.startMs ?? null, range_end_ms: range?.endMs ?? null })
    .eq("id", sourceId)
    .select("id");
  if (error) return { ok: false, error: error.message };
  // A write RLS refused succeeds with zero rows; saying "saved" over it is the one wrong answer.
  if (!data || data.length === 0) return { ok: false, error: "That source is not yours to change." };
  return { ok: true };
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

export type TextTicket =
  | { ok: true; sourceId: string; path: string; token: string }
  | { ok: false; error: string };

/**
 * Pasted text (12 Nov 2026): the Document tab's "Paste text". Same shape as `createUpload`: the source row and a signed upload URL, and the
 * text itself goes straight to Storage as `original.txt` (a server action's body is small and the browser has the text already). The kind is
 * "document" and `pasted` is true: to the reader and to every function downstream it IS a document, and `pasted` only decides that its
 * places are called parts. `chars` is the browser's own count, checked here as a courtesy; `ingest-text` checks the real text again.
 */
export async function createTextUpload(title: string, chars: number): Promise<TextTicket> {
  if (!Number.isFinite(chars) || chars > MAX_TEXT_CHARS) return { ok: false, error: refusalFor("too_long") };
  if (chars < MIN_TEXT_CHARS) return { ok: false, error: refusalFor("too_short") };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;
  if (!user) return { ok: false, error: "Not signed in." };

  const { data: source, error: insertError } = await supabase
    .from("sources")
    .insert({
      user_id: String(user.sub),
      kind: "document",
      has_parts: true,
      title: (title.trim() || "Pasted text").slice(0, 80),
      mime_type: "text/plain",
      size_bytes: Math.floor(chars),
      status: "pending",
    })
    .select("id")
    .single();
  if (insertError || !source) return { ok: false, error: insertError?.message ?? "Could not create source." };

  const path = `${String(user.sub)}/${source.id}/original.txt`;
  const { data: signed, error: signError } = await supabase.storage.from("sources").createSignedUploadUrl(path);
  if (signError || !signed) {
    await supabase.from("sources").delete().eq("id", source.id);
    return { ok: false, error: signError?.message ?? "Could not sign upload." };
  }
  await supabase.from("sources").update({ storage_path: path }).eq("id", source.id);
  revalidateRecent();
  return { ok: true, sourceId: source.id, path, token: signed.token };
}

/** Hands a pasted text to `ingest-text`, which answers 202 and keeps working, as the other starts do. */
export async function startTextIngest(sourceId: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke("ingest-text", { body: { sourceId } });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Start the job of a source whose file is up and whose job never began (22 Nov 2026, Sam): the source page offers this for a `pending` row that is
 * old enough not to be an upload still arriving (`lib/stuck-source.ts`). It reads what the source IS and calls the start that kind uses, the same
 * ones the upload screen calls; nothing is uploaded. A row that is no longer `pending` (the job started meanwhile) has nothing to start and is not
 * an error.
 */
export async function startPendingSource(sourceId: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { data: source } = await supabase.from("sources").select("kind, has_parts, status").eq("id", sourceId).maybeSingle();
  if (!source) return { ok: false, error: "Source not found." };
  // A document read in batches can die between them and sit on "processing" for good (5 Dec 2026): its retry is the same start, which the function refuses if a run is
  // really going and otherwise resumes from the page it reached. Nothing else is restarted from here.
  const diedMidExtraction = source.status === "processing" && source.kind === "document" && !source.has_parts;
  if (source.status !== "pending" && !diedMidExtraction) return { ok: true };
  if (source.kind === "link") return startLinkIngest(sourceId);
  if (isTimedKind(source.kind)) return startTranscription(sourceId);
  return source.has_parts ? startTextIngest(sourceId) : startExtraction(sourceId);
}

/**
 * Links (14 Nov 2026). `previewLink`: ask `ingest-link` to fetch the page and say whether there is enough text to be worth adding. A refusal is a normal outcome, returned as a
 * reason, not thrown; a failure of the CHECK itself (the function could not be reached) is `service`, which the screen does not blame on the link. Writes nothing.
 */
export async function previewLink(
  url: string,
): Promise<{ ok: true; preview: LinkPreview } | { ok: false; reason: LinkReason | "service" }> {
  const parsed = parseLinkUrl(url);
  if (!parsed.ok) return { ok: false, reason: parsed.reason };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("ingest-link", { body: { action: "preview", url: parsed.url.href } });
  if (error || !data) return { ok: false, reason: "service" };
  if (data.ok === true && data.preview) return { ok: true, preview: data.preview as LinkPreview };
  const reason = data.reason;
  return { ok: false, reason: ["invalid", "not_public", "unreachable", "unreadable", "too_little"].includes(reason) ? reason : "service" };
}

export type LinkTicket = { ok: true; sourceId: string } | { ok: false; error: string };

/**
 * "Add as source": the row for a link the preview accepted. A link is a source of kind `link` with PARTS; the function reads the page again and fills it in (the same checks, so
 * a page that changed since the preview fails honestly). The address is validated here too, and again by the function at fetch time: this is only a courtesy, the guard is there.
 */
export async function createLinkSource(url: string, title: string): Promise<LinkTicket> {
  const parsed = parseLinkUrl(url);
  if (!parsed.ok) return { ok: false, error: "That isn't a web address." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;
  if (!user) return { ok: false, error: "Not signed in." };
  const host = parsed.url.hostname.replace(/^www\./, "");
  const { data: source, error } = await supabase
    .from("sources")
    .insert({
      user_id: String(user.sub),
      kind: "link",
      has_parts: true,
      title: (title.trim() || host).slice(0, 120),
      original_name: host,
      source_url: parsed.url.href,
      mime_type: "text/html",
      status: "pending",
    })
    .select("id")
    .single();
  if (error || !source) return { ok: false, error: error?.message ?? "Could not create source." };
  revalidateRecent();
  return { ok: true, sourceId: source.id };
}

/** Hands a link source to `ingest-link`, which answers 202 and keeps working, as the other starts do. */
export async function startLinkIngest(sourceId: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke("ingest-link", { body: { sourceId } });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Hands an audio source to the transcription function. Same shape as the other starts: it answers 202 and keeps
 * working, and a 409 is not a failure. A run already going is something to attach to, and a retry after a pause lands
 * here too, since a restart is exactly this call.
 */
export async function startTranscription(
  sourceId: string,
): Promise<{ ok: boolean; error?: string; alreadyRunning?: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke("transcribe-source", {
    body: { sourceId },
  });
  if (!error) return { ok: true };

  const response = (error as { context?: Response }).context;
  if (response && response.status === 409) {
    const body = await response.json().catch(() => null);
    if (body?.error === "already_running") return { ok: true, alreadyRunning: true };
  }
  return { ok: false, error: error.message };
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

/** The two generators, by the function that runs them. */
type GeneratorFn = "generate-quiz" | "generate-flashcards";

/**
 * How many questions or cards this source — or one section of it — can support.
 * Free: the function answers it without a model call, which is what lets the form
 * disable the counts the text cannot carry before anything is spent. One copy for
 * both generators.
 */
async function capacityFor(
  fn: GeneratorFn,
  sourceId: string,
  scope: GenerationScope,
): Promise<CapacityResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke(fn, {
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

export async function getQuizCapacity(
  sourceId: string,
  scope: GenerationScope,
): Promise<CapacityResult> {
  return capacityFor("generate-quiz", sourceId, scope);
}

export async function getFlashcardsCapacity(
  sourceId: string,
  scope: GenerationScope,
): Promise<CapacityResult> {
  return capacityFor("generate-flashcards", sourceId, scope);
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
    scope: GenerationScope;
  },
  replace: boolean,
): Promise<StartResult> {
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
 * Stops a run that is being written, for real: the function flips the activity,
 * restores the reader's older quiz or deck if there is one and deletes only what
 * this run wrote; the worker stops at its next call. `not_running` is not a
 * failure — the run ended on its own a moment before the press — so it comes back
 * as `ok` and the caller reads the row to see how it ended. One copy for both
 * generators.
 */
async function cancelFor(
  fn: GeneratorFn,
  sourceId: string,
): Promise<{ ok: true; status?: "ready" | "partial" | "failed"; wasRunning: boolean } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke(fn, {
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

export async function cancelQuiz(sourceId: string) {
  return cancelFor("generate-quiz", sourceId);
}

export async function cancelFlashcards(sourceId: string) {
  return cancelFor("generate-flashcards", sourceId);
}

/**
 * Starts a flashcard deck. Same shape as `startQuiz`: the refusals about the
 * reader's own state come back as codes, not errors. The request body is built by
 * `startBody` (pure and tested): a title, a count, a scope and `replace`, and
 * nothing about a topic — the generator takes none.
 */
export async function startFlashcards(
  sourceId: string,
  form: FlashcardForm,
  replace: boolean,
): Promise<StartResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("generate-flashcards", {
    body: startBody(sourceId, form, replace),
  });
  if (!error) return interpretStart(202, data, FLASHCARDS_START);

  const response = (error as { context?: Response }).context;
  if (response) {
    const body = await response.json().catch(() => null);
    return interpretStart(response.status, body, FLASHCARDS_START);
  }
  return { ok: false, code: "failed", error: error.message };
}

/* -------------------------------------------------------------- taking a quiz */

type AttemptResult<T> = ({ ok: true } & T) | { ok: false; error: string; locked?: boolean };

/**
 * Records one answer, creating the attempt on the first one.
 *
 * Called in the BACKGROUND: the screen reveals an answer the instant it is chosen
 * and does not wait for this, which on mobile data would be a round trip before
 * every reveal. The correctness stored is computed here from the stored right
 * answer, never taken from the client. A failure is not shown — `finishAttempt`
 * re-sends the whole list, so the record heals itself — but it must never be the
 * only copy: nothing here is trusted to have arrived.
 *
 * The first answer wins. Choosing an option grades it, and an answer that has been
 * recorded is not changed by a second call.
 */
export async function recordAnswer(input: {
  activityId: string;
  runId: string;
  attemptId: string | null;
  questionId: string;
  chosen: string;
}): Promise<AttemptResult<{ attemptId: string }>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };

  let attemptId = input.attemptId;
  if (!attemptId) {
    const { data: attempt, error } = await supabase
      .from("quiz_attempts")
      .insert({
        activity_id: input.activityId,
        user_id: String(claims.claims.sub),
        run_id: input.runId,
      })
      .select("id")
      .single();
    if (error || !attempt) {
      // 55000 is the database refusing an attempt while a run is being written.
      return { ok: false, error: error?.message ?? "Could not start the attempt.", locked: error?.code === "55000" };
    }
    attemptId = attempt.id as string;
  }

  const { data: question } = await supabase
    .from("quiz_questions")
    .select("correct_option, options")
    .eq("id", input.questionId)
    .eq("run_id", input.runId)
    .maybeSingle();
  if (!question) return { ok: false, error: "That question is not in this quiz." };
  const options = (question.options as { id: string }[]) ?? [];
  if (!options.some((o) => o.id === input.chosen)) {
    return { ok: false, error: "That is not one of the options." };
  }

  const { error } = await supabase.from("quiz_answers").upsert(
    {
      attempt_id: attemptId,
      question_id: input.questionId,
      chosen: input.chosen,
      correct: input.chosen === question.correct_option,
    },
    { onConflict: "attempt_id,question_id", ignoreDuplicates: true },
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true, attemptId };
}

/**
 * Finishes the attempt, and says so only when it is true.
 *
 * It re-sends every answer (so a background write that failed earlier is repaired
 * here), checks that every question of the quiz has one, reads the stored answers
 * BACK and scores from them, and only then marks the attempt finished. **A failure
 * here must never be silent**: the score is lost and the attempt stays open, and an
 * open attempt blocks the next quiz at the database. The caller shows "Couldn't
 * save your results." with a retry and does not show a score it has not saved.
 */
export async function finishAttempt(input: {
  attemptId: string;
  runId: string;
  answers: { questionId: string; chosen: string }[];
}): Promise<AttemptResult<{ correct: number; total: number }>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };

  const { data: questions, error: qError } = await supabase
    .from("quiz_questions")
    .select("id, correct_option, options")
    .eq("run_id", input.runId);
  if (qError || !questions?.length) return { ok: false, error: qError?.message ?? "No questions." };
  const byId = new Map(questions.map((q) => [q.id as string, q]));

  const rows = [];
  for (const a of input.answers) {
    const q = byId.get(a.questionId);
    if (!q) continue;
    const options = (q.options as { id: string }[]) ?? [];
    if (!options.some((o) => o.id === a.chosen)) continue;
    rows.push({
      attempt_id: input.attemptId,
      question_id: a.questionId,
      chosen: a.chosen,
      correct: a.chosen === q.correct_option,
    });
  }
  if (rows.length > 0) {
    const { error } = await supabase
      .from("quiz_answers")
      .upsert(rows, { onConflict: "attempt_id,question_id", ignoreDuplicates: true });
    if (error) return { ok: false, error: error.message };
  }

  // Score from what the database now holds, not from what the client sent.
  const { data: stored, error: readError } = await supabase
    .from("quiz_answers")
    .select("question_id, correct")
    .eq("attempt_id", input.attemptId);
  if (readError) return { ok: false, error: readError.message };
  const answered = new Set((stored ?? []).map((r) => r.question_id as string));
  if (![...byId.keys()].every((id) => answered.has(id))) {
    return { ok: false, error: "Not every question has an answer." };
  }
  const correct = (stored ?? []).filter((r) => r.correct).length;

  const { data: done, error: finishError } = await supabase
    .from("quiz_attempts")
    .update({ finished_at: new Date().toISOString(), score: correct })
    .eq("id", input.attemptId)
    .select("id");
  if (finishError) return { ok: false, error: finishError.message };
  if (!done?.length) return { ok: false, error: "That attempt is not yours to finish." };
  return { ok: true, correct, total: byId.size };
}

/** Deletes the reader's own attempt, and its answers with it. Nothing else. */
export async function discardAttempt(attemptId: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };
  const { error, count } = await supabase
    .from("quiz_attempts")
    .delete({ count: "exact" })
    .eq("id", attemptId);
  if (error) return { ok: false, error: error.message };
  if (!count) return { ok: false, error: "That attempt is not yours to discard." };
  return { ok: true };
}

/** How many questions an open attempt has answered, for the open-attempt screen. */
export async function getAttemptProgress(
  attemptId: string,
): Promise<{ ok: true; answered: number } | { ok: false }> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("quiz_answers")
    .select("question_id", { count: "exact", head: true })
    .eq("attempt_id", attemptId);
  return error ? { ok: false } : { ok: true, answered: count ?? 0 };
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
    .select("storage_path, transcribe_path, thumbnail_path, raw_path")
    .eq("id", sourceId)
    .maybeSingle();

  const { error, count } = await supabase
    .from("sources")
    .delete({ count: "exact" })
    .eq("id", sourceId);

  if (error) return { ok: false, error: error.message };
  if (!count) return { ok: false, error: "That source is not yours to delete." };

  // An audio source can hold TWO objects (the original and the squeezed copy); a document holds one.
  // A video adds a third, its thumbnail (the video itself was never stored).
  // A recording adds a fourth, the recording exactly as it was made (`raw_path`).
  const paths = [source?.storage_path, source?.transcribe_path, source?.thumbnail_path, source?.raw_path].filter((p): p is string => typeof p === "string" && p.length > 0);
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from("sources").remove(paths);

    // Recorded and moved past, on purpose. The reader asked for the source to
    // be gone and it is gone; an orphaned object is our problem, not theirs,
    // and failing here would report a delete that did happen as one that did
    // not.
    if (storageError) {
      console.error(
        `[delete] orphaned object ${paths.join(", ")}: ${storageError.message}`,
      );
    }
  }

  revalidatePath("/library");
  revalidatePath("/home");
  // The sidebar's Recent list is the app layout's, which a navigation does not re-render: without this a deleted source sits there until it 404s.
  revalidateRecent();
  return { ok: true };
}

/* ---------------------------------------------------------------------------
 * Flashcard review (8 Oct 2026). Each is one round trip from the browser; the
 * database does the arithmetic (migration 20261008100000): what is due, the
 * ladder, and the counts the deck home shows. Nothing here decides a due date.
 */

type FlashcardsActivity = { id: string };

async function flashcardsActivity(
  supabase: Awaited<ReturnType<typeof createClient>>,
  sourceId: string,
): Promise<FlashcardsActivity | null> {
  const { data } = await supabase
    .from("activities")
    .select("id")
    .eq("source_id", sourceId)
    .eq("kind", "flashcards")
    .maybeSingle();
  return (data as FlashcardsActivity | null) ?? null;
}

/** The deck home's data: the counts, and whether the deck has ever been studied. */
export async function getFlashcardDeck(
  sourceId: string,
  tz: string,
): Promise<{ ok: true; summary: DeckSummary; hasSessions: boolean } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };
  const act = await flashcardsActivity(supabase, sourceId);
  if (!act) return { ok: false, error: "No flashcards for this source." };
  const [summary, sessions] = await Promise.all([
    supabase.rpc("flashcard_deck_summary", { p_activity: act.id, p_tz: tz }),
    supabase.from("flashcard_sessions").select("id", { count: "exact", head: true }).eq("activity_id", act.id),
  ]);
  if (summary.error) return { ok: false, error: summary.error.message };
  const parsed = parseSummary((summary.data as Record<string, unknown>[] | null)?.[0]);
  if (!parsed) return { ok: false, error: "No summary." };
  return { ok: true, summary: parsed, hasSessions: (sessions.count ?? 0) > 0 };
}

/**
 * Begin a review: close any session left open (a closed tab leaves one, and nothing
 * expires), open a new one, and return the cards. `early` is Review early: exactly the
 * cards due on the next day the deck has anything due.
 */
export async function startFlashcardReview(
  sourceId: string,
  tz: string,
  early: boolean,
): Promise<{ ok: true; sessionId: string; cards: ReviewCard[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { ok: false, error: "Not signed in." };
  const act = await flashcardsActivity(supabase, sourceId);
  if (!act) return { ok: false, error: "No flashcards for this source." };

  await supabase
    .from("flashcard_sessions")
    .update({ finished_at: new Date().toISOString() })
    .eq("activity_id", act.id)
    .is("finished_at", null);

  const [session, queue] = await Promise.all([
    supabase.from("flashcard_sessions").insert({ activity_id: act.id, user_id: userId }).select("id").single(),
    supabase.rpc("flashcard_review_queue", { p_activity: act.id, p_tz: tz, p_early: early }),
  ]);
  if (session.error || !session.data) return { ok: false, error: session.error?.message ?? "Could not start." };
  if (queue.error) return { ok: false, error: queue.error.message };
  let cards = parseQueue(queue.data);
  // A card of timed media has no page (the queue returns it null): read its times from the table. Nothing is read for a deck of a
  // document, whose cards all have one, so the document path makes exactly the calls it always did.
  const needing = idsNeedingTimes(queue.data);
  if (needing.length > 0) {
    const { data: times, error: timesError } = await supabase.from("flashcards").select("id, start_ms, end_ms").in("id", needing);
    if (timesError) return { ok: false, error: timesError.message };
    cards = applyTimes(cards, times);
  }
  return { ok: true, sessionId: session.data.id as string, cards };
}

/** One rating. The schedule is applied by `rate_flashcard` in the same transaction. */
export async function rateFlashcard(input: {
  sessionId: string;
  cardId: string;
  rating: "got_it" | "bring_back";
  delay: number | null;
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };
  const { error } = await supabase.rpc("rate_flashcard", {
    p_session: input.sessionId,
    p_card: input.cardId,
    p_rating: input.rating,
    p_delay: input.delay,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function finishFlashcardReview(sessionId: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false };
  const { error } = await supabase
    .from("flashcard_sessions")
    .update({ finished_at: new Date().toISOString() })
    .eq("id", sessionId)
    .is("finished_at", null);
  return { ok: !error };
}

export type DeckCard = {
  id: string;
  position: number;
  question: string;
  answer: string;
  explanation: string;
  page: number;
  /** A card of timed media cites its moment, as real times; its `page` is then 0 and never shown. */
  time?: { startMs: number; endMs: number } | null;
  dueAt: string | null;
  /** How the reader last rated it, from the event log; null if never rated. */
  lastRating: "got_it" | "bring_back" | null;
};

/** Every card of the deck, with when it comes back, for the all-cards screen (read-only). */
export async function listFlashcardDeck(
  sourceId: string,
): Promise<{ ok: true; cards: DeckCard[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "Not signed in." };
  const { data: act } = await supabase
    .from("activities")
    .select("id, live_set_run_id")
    .eq("source_id", sourceId)
    .eq("kind", "flashcards")
    .maybeSingle();
  if (!act?.live_set_run_id) return { ok: true, cards: [] };
  const { data: rows, error } = await supabase
    .from("flashcards")
    .select("id, position, question, answer, explanation, page, start_ms, end_ms, flashcard_card_state(due_at)")
    .eq("run_id", act.live_set_run_id)
    .order("position");
  if (error) return { ok: false, error: error.message };
  // The last rating of each card, from the event log: what the reader ASKED FOR, which the badge
  // reports. Two reads on the server, one response to the browser. (The log grows with every
  // review; a view or a column on the state row is the move if this ever shows up as slow.)
  const ids = (rows ?? []).map((r) => r.id as string);
  const { data: rated, error: ratedError } = ids.length
    ? await supabase.from("flashcard_ratings").select("card_id, rating, rated_at").in("card_id", ids)
    : { data: [], error: null };
  if (ratedError) return { ok: false, error: ratedError.message };
  const last = lastRatings(rated ?? []);
  const cards = (rows ?? []).map((r) => {
    const st = r.flashcard_card_state as { due_at: string } | { due_at: string }[] | null;
    const row = Array.isArray(st) ? st[0] : st;
    const due = row?.due_at;
    return {
      id: r.id as string,
      position: r.position as number,
      question: r.question as string,
      answer: r.answer as string,
      explanation: r.explanation as string,
      page: typeof r.page === "number" ? r.page : 0,
      time:
        typeof r.start_ms === "number" && typeof r.end_ms === "number"
          ? { startMs: r.start_ms as number, endMs: r.end_ms as number }
          : null,
      dueAt: due ?? null,
      lastRating: last.get(r.id as string) ?? null,
    };
  });
  return { ok: true, cards };
}


/**
 * The Profile section (Settings slice 2, 25 Nov 2026). Two actions: a ticket to upload the picture, and the save.
 *
 * The picture goes browser to Storage like every other file (the 512 square the browser prepared, tens of kilobytes), to a path that is new every
 * time (`{user}/{time}.jpg`), so a replaced picture can never be served from a cache of the old one. `profiles.avatar_url` holds the object PATH, never
 * a URL: the bucket is private and a URL would expire.
 */
export type AvatarTicket = { ok: true; path: string; token: string } | { ok: false; error: string };

export async function createAvatarTicket(): Promise<AvatarTicket> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { ok: false, error: "Not signed in." };
  const path = `${userId}/${Date.now()}.jpg`;
  const { data: signed, error } = await supabase.storage.from(AVATAR_BUCKET).createSignedUploadUrl(path);
  if (error || !signed) return { ok: false, error: error?.message ?? "Could not sign upload." };
  return { ok: true, path, token: signed.token };
}

export type SaveProfileInput = {
  fullName: string;
  /** A picture just uploaded (its path and exact size), `"remove"` to clear it, or null to leave it as it is. */
  avatar: { path: string; bytes: number } | "remove" | null;
};
export type SaveProfileResult =
  | { ok: true; fullName: string; avatarUrl: string | null }
  | { ok: false; error: "signed_out" | "name" | "picture" | "failed" };

/**
 * Save the name and, if it changed, the picture. The name is checked HERE as well as in the form (a form can be bypassed): trimmed, not empty, at
 * most `NAME_MAX`. A new picture is accepted only if its object is really in the bucket under this user's own folder at exactly the size the browser says
 * it sent (the same check the thumbnail and the listening copy get), so the row never points at nothing. The previous picture's object is then deleted
 * (best effort: a leftover file is a little storage, a failed save is a person told "couldn't save" for no reason). The layout is revalidated so the
 * sidebar and the account menu show the change at once, inside this action's own response.
 */
export async function saveProfile(input: SaveProfileInput): Promise<SaveProfileResult> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { ok: false, error: "signed_out" };
  const name = checkName(input?.fullName);
  if (!name.ok) return { ok: false, error: "name" };

  const { data: current } = await supabase.from("profiles").select("avatar_url").eq("id", userId).maybeSingle();
  const before = (current?.avatar_url as string | null | undefined) ?? null;
  const update: { full_name: string; avatar_url?: string | null } = { full_name: name.ok ? name.name : "" };

  if (input.avatar && input.avatar !== "remove") {
    const { path, bytes } = input.avatar;
    if (!isAvatarPath(path, userId) || !Number.isFinite(bytes) || bytes <= 0 || bytes > AVATAR_MAX_BYTES) return { ok: false, error: "picture" };
    const slash = path.lastIndexOf("/");
    const file = path.slice(slash + 1);
    const { data: listed } = await supabase.storage.from(AVATAR_BUCKET).list(path.slice(0, slash), { search: file });
    const object = listed?.find((o) => o.name === file);
    const size = (object?.metadata as { size?: number } | null | undefined)?.size;
    if (!object || size !== bytes) return { ok: false, error: "picture" };
    update.avatar_url = path;
  } else if (input.avatar === "remove") {
    update.avatar_url = null;
  }

  const { data: saved, error } = await supabase.from("profiles").update(update).eq("id", userId).select("full_name, avatar_url");
  if (error || !saved || saved.length === 0) return { ok: false, error: "failed" };

  const after = (saved[0].avatar_url as string | null) ?? null;
  if (before && before !== after) await supabase.storage.from(AVATAR_BUCKET).remove([before]).catch(() => undefined);
  revalidateRecent();

  let avatarUrl: string | null = null;
  if (after) {
    const { data: signed } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(after, AVATAR_URL_SECONDS);
    avatarUrl = signed?.signedUrl ?? null;
  }
  return { ok: true, fullName: (saved[0].full_name as string | null) ?? name.name, avatarUrl };
}


/**
 * Change Password (Settings, 1 Dec 2026). `lib/change-password.ts` decides; this only supplies the signed-in person's email (from the verified token,
 * never from the form) and the auth client. The current password is verified with a real sign-in there, the new one must follow the one rule, and every
 * other session is ended. The layout is revalidated because the sign-in inside it refreshes the session.
 */
export async function changeMyPassword(input: { current: string; next: string; confirm: string }): Promise<ChangeOutcome> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const email = typeof claims?.claims?.email === "string" ? claims.claims.email : null;
  const result = await changePassword(
    supabase,
    { email, current: String(input?.current ?? ""), next: String(input?.next ?? ""), confirm: String(input?.confirm ?? "") },
    (line) => console.warn(`[password] ${line}`),
  );
  if (result.ok) revalidatePath("/", "layout");
  return result;
}


/**
 * Delete the signed-in person's account (Settings slice four, 1 Dec 2026). The work is in the `delete-account` function (it needs the service role, which never reaches the
 * browser): their files first, then the auth user, which takes every row. No password is asked for, by ruling. This only asks it, turns its answer into a result, and on success ends this
 * browser's session (the session is already invalid once the user is gone; clearing the cookies is what makes the next page load a signed-out one). It does NOT redirect: the screen
 * does a full page load to the sign-in page, so nothing of the signed-in app is left in memory, and a failure is returned as a failure.
 */
export async function deleteMyAccount(): Promise<DeleteResult> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { ok: false, error: "signed_out" };
  const { error } = await supabase.functions.invoke("delete-account", { body: {} });
  let result: DeleteResult;
  if (!error) {
    result = { ok: true };
  } else {
    const response = (error as { context?: Response }).context;
    if (response && typeof response.status === "number") {
      result = deleteResultFrom(response.status, await response.json().catch(() => null));
    } else {
      // No HTTP answer at all (the function could not be reached), or the relay failed before it ran.
      result = deleteResultFrom((error as { name?: string }).name === "FunctionsFetchError" ? null : 500, null);
    }
  }
  if (result.ok) {
    try {
      // Ends the session cookies here. The user is gone, so the server may answer that the session does not exist: the cookies are cleared either way.
      await supabase.auth.signOut();
    } catch {
      // nothing to do: the account is deleted and the next load is signed out
    }
    revalidatePath("/", "layout");
  }
  return result;
}

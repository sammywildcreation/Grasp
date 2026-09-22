"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * The upload screen says "PDF, up to 50MB." — it promised three formats until
 * 22 Sep 2026, when the copy was narrowed to what actually works. DOCX and TXT
 * go back when they do. The limit is enforced here and the type is checked
 * rather than trusted.
 */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const ACCEPTED = new Set(["application/pdf"]);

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
  if (!ACCEPTED.has(mimeType)) {
    return { ok: false, error: "Only PDF is supported so far." };
  }
  if (size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "That file is over 50MB." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };

  const { data: source, error: insertError } = await supabase
    .from("sources")
    .insert({
      user_id: user.id,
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
  const path = `${user.id}/${source.id}/original.pdf`;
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

/** Same shape, for the generation stage. */
export async function startSummary(
  sourceId: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke("generate-summary", {
    body: { sourceId },
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

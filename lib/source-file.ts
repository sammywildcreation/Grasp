/**
 * Is the file of a stuck source in storage? (23 Nov 2026, Sam.) Asked only when somebody OPENS a `pending` source past the threshold, never for a normal
 * source and never for a row in a list.
 *
 * HOW: one Storage `list` of the object's folder, searched by the object's name (the call `OriginalNotice`'s check already makes), matched EXACTLY. Cost: one
 * HTTP request to Storage, in the same region as the app, on a page that is already an exception; nothing is added to the common path.
 *
 * WHICH OBJECT: the one the job reads. `transcribe_path` when there is one (audio, video, a recording: the squeezed copy), else `storage_path` (a document, a
 * Word or text file, pasted text). A link has no file at all: its job reads the address, so there is nothing to check and nothing to say about a file.
 *
 * Three answers, because a failed check proves nothing: `up`, `missing`, `unknown` (the list itself failed). `unknown` never claims either sentence.
 */
export type FileState = "up" | "missing" | "unknown" | "none";

export type ListResult = { data: { name: string }[] | null; error: unknown };
export type StorageLister = (folder: string, name: string) => Promise<ListResult>;

/** The path of the object the job reads, or null for a source with no file. */
export function jobObjectPath(source: { kind: string; transcribe_path?: string | null; storage_path?: string | null }): string | null {
  return source.transcribe_path || source.storage_path || null;
}

export function splitPath(path: string): { folder: string; name: string } {
  const slash = path.lastIndexOf("/");
  return { folder: slash < 0 ? "" : path.slice(0, slash), name: path.slice(slash + 1) };
}

export async function sourceFileState(
  source: { kind: string; transcribe_path?: string | null; storage_path?: string | null },
  list: StorageLister,
): Promise<FileState> {
  if (source.kind === "link") return "none";
  const path = jobObjectPath(source);
  if (!path) return "missing";
  const { folder, name } = splitPath(path);
  try {
    const { data, error } = await list(folder, name);
    if (error || !data) return "unknown";
    return data.some((o) => o.name === name) ? "up" : "missing";
  } catch {
    return "unknown";
  }
}

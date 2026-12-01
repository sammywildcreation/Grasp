/**
 * Deleting an account (Settings slice four, 1 Dec 2026). Pure: Storage and Auth are passed in, so the order and every failure are tested without a network.
 *
 * WHAT GOES WHERE. Every row in the database cascades from `auth.users` (proved in `_testing/account-cascade.test.ts`), so deleting the auth user takes the
 * profile, every source and what was made from it, the generation run records and the rest. **Storage is not reached by any foreign key**, so the person's
 * files, under `sources/{id}/` and `avatars/{id}/`, are removed here by the API (deleting rows of `storage.objects` with SQL leaves the files behind).
 *
 * THE ORDER IS THE POINT: storage first, then the user. A file can only be found by the person's id, and the account is what proves who is asking; delete
 * the user first and a failure would leave files nobody can be shown to own. If storage cannot be emptied, THE ACCOUNT IS NOT DELETED: it is left whole, the
 * caller is told what happened, and trying again finishes the job (the sweep is safe to repeat). If the files are gone and the user cannot be deleted, the
 * caller is told exactly that, and a retry has nothing left to list. A sweep runs once more after the user is gone, for a file that landed in between (an
 * upload that was still in flight); a failure of THAT sweep is logged only, because the account is already gone and there is nobody left to tell.
 *
 * SAFETY: the id is the verified caller's, never read from a request body, and must look like a UUID; every path listed is under `{id}/` and every removal is
 * checked to be under it again, so a bug cannot reach another person's folder (an empty or short prefix would list the whole bucket).
 */
export const BUCKETS = ["sources", "avatars"] as const;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LIST_PAGE = 1000;
export const REMOVE_BATCH = 500;
/** How many times the sweep lists, removes and lists again before it says the bucket would not empty. */
export const SWEEP_ROUNDS = 3;
/** A bound on folders walked, so a listing that loops can never run for ever. */
export const MAX_FOLDERS = 20_000;

type Err = { message?: string } | null;
export type StorageLike = {
  list(bucket: string, prefix: string, opts: { limit: number; offset: number }): Promise<{ data: Array<{ name: string; id: string | null }> | null; error: Err }>;
  remove(bucket: string, paths: string[]): Promise<{ data: unknown[] | null; error: Err }>;
};
export type DeleteDeps = {
  storage: StorageLike;
  deleteUser(id: string): Promise<{ error: Err }>;
  log(line: string): void;
};

export type DeleteOutcome =
  | { ok: true; removed: number }
  /** `bad_id`: not a UUID. `storage_failed`: a bucket would not empty; the account is untouched. `delete_failed`: the files are gone and the account is not. */
  | { ok: false; error: "bad_id" | "storage_failed" | "delete_failed"; removed: number };

/** A single path segment from a listing: not empty, not `.` or `..`, no slash. */
export function safeName(name: unknown): boolean {
  return typeof name === "string" && name !== "" && name !== "." && name !== ".." && !name.includes("/");
}

/** A path that is really inside `{userId}/`: the prefix, and no segment that steps out of it. */
export function isOwnPath(path: string, userId: string): boolean {
  if (!path.startsWith(`${userId}/`)) return false;
  return path.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}

/** Every file under `{userId}/` in one bucket, walking the folders (Storage lists one level at a time). `null` when a listing failed. */
export async function listAll(storage: StorageLike, bucket: string, userId: string): Promise<string[] | null> {
  const files: string[] = [];
  const queue = [userId];
  let walked = 0;
  while (queue.length) {
    const prefix = queue.shift()!;
    if (++walked > MAX_FOLDERS) return null;
    for (let offset = 0; ; offset += LIST_PAGE) {
      const { data, error } = await storage.list(bucket, prefix, { limit: LIST_PAGE, offset });
      if (error || !data) return null;
      for (const entry of data) {
        // A name that could step out of the folder (an empty segment, "." or "..", or a slash) is never followed or removed: the sweep fails (the account stays) rather than risk
        // another person's files.
        if (!safeName(entry.name)) return null;
        const path = `${prefix}/${entry.name}`;
        // A folder has no id; a file has one.
        if (entry.id === null || entry.id === undefined) queue.push(path);
        else files.push(path);
      }
      if (data.length < LIST_PAGE) break;
    }
  }
  return files;
}

/** Empties one bucket of this person's files. True only when a listing afterwards finds nothing. */
export async function emptyBucket(storage: StorageLike, bucket: string, userId: string, log: (l: string) => void): Promise<{ ok: boolean; removed: number }> {
  let removed = 0;
  for (let round = 0; round < SWEEP_ROUNDS; round++) {
    const paths = await listAll(storage, bucket, userId);
    if (paths === null) {
      log(`delete-account: listing ${bucket} failed`);
      return { ok: false, removed };
    }
    if (paths.length === 0) return { ok: true, removed };
    for (const p of paths) if (!isOwnPath(p, userId)) throw new Error("a path outside the account's own folder");
    for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
      const batch = paths.slice(i, i + REMOVE_BATCH);
      const { error } = await storage.remove(bucket, batch);
      if (error) {
        log(`delete-account: removing from ${bucket} failed`);
        return { ok: false, removed };
      }
      removed += batch.length;
    }
  }
  // Removed and listed again, three times, and there is still something there: it did not really go.
  const left = await listAll(storage, bucket, userId);
  const ok = left !== null && left.length === 0;
  if (!ok) log(`delete-account: ${bucket} would not empty`);
  return { ok, removed };
}

export async function deleteAccount(deps: DeleteDeps, userId: string): Promise<DeleteOutcome> {
  if (typeof userId !== "string" || !UUID.test(userId)) return { ok: false, error: "bad_id", removed: 0 };
  let removed = 0;
  let allEmpty = true;
  for (const bucket of BUCKETS) {
    const r = await emptyBucket(deps.storage, bucket, userId, deps.log);
    removed += r.removed;
    if (!r.ok) {
      allEmpty = false;
      break; // do not carry on to the account: it must stay whole while a file is still there
    }
  }
  if (!allEmpty) return { ok: false, error: "storage_failed", removed };

  const { error } = await deps.deleteUser(userId);
  if (error) {
    deps.log("delete-account: the account itself could not be deleted (its files are already gone)");
    return { ok: false, error: "delete_failed", removed };
  }

  // The account is gone. One more sweep for anything that landed while it was going; failure here is only logged.
  for (const bucket of BUCKETS) {
    try {
      const r = await emptyBucket(deps.storage, bucket, userId, deps.log);
      removed += r.removed;
    } catch {
      deps.log(`delete-account: the final sweep of ${bucket} threw`);
    }
  }
  return { ok: true, removed };
}

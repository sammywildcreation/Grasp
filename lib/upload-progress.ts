/**
 * Uploading to a signed URL WITH PROGRESS (Sam's ruling, 1 Dec 2026, option A).
 *
 * `uploadToSignedUrl` in storage-js is one `fetch`, and `fetch` cannot report upload progress, so a large file going up was indistinguishable from a
 * frozen app. This sends THE SAME REQUEST storage-js sends (`PUT <storage>/object/upload/sign/<bucket>/<path>?token=<token>`, an `x-upsert` header,
 * a multipart body of `cacheControl` and the file) through an XMLHttpRequest, whose `upload.onprogress` is the one browser primitive that reports it,
 * and returns THE SAME ERROR SHAPE, so `storageVerdict` (`lib/upload-failure.ts`) maps 400, 401, 403, 413 and a lost connection exactly as it did.
 *
 * Nothing else about an upload changes: the held file, the same-row-and-token retry (`lib/upload-transfer.ts`), the orphan-row deletion and the held
 * squeezed Blob all sit above `send`, and this is only what `send` calls. Not resumable, and not built toward it (tus is a later decision).
 *
 * **The 99 problem.** `upload.onprogress` counts bytes handed to the operating system's send buffer, which on mobile data can run ahead of the network:
 * it can say 100% while the tail is still draining. So the number shown is CAPPED AT 99 until the response has actually arrived (`displayPercent`), and
 * only then is it 100. A bar that sits at 100% with nothing happening is the frozen-app problem again in a smaller box.
 */

/** What the callers get back: storage-js's own `{ error }` shape. */
export type UploadError = Error & { status?: number; statusCode?: string };
export type UploadResult = { error: UploadError | null };

/** Storage-js's default `cacheControl` for an upload, sent as a form field. */
const CACHE_CONTROL = "3600";

/**
 * The percentage to SHOW. Whole numbers; never above 99 until the request is done; never below 0; a missing total (the browser could not say how big
 * the body is) is 0 rather than a guess.
 */
export function displayPercent(loaded: number, total: number, done: boolean): number {
  if (done) return 100;
  if (!(total > 0) || !Number.isFinite(loaded)) return 0;
  return Math.min(99, Math.max(0, Math.floor((loaded / total) * 100)));
}

/** `a//b/` → `a/b`: what storage-js does to a path before it signs or sends it. */
export function cleanPath(path: string): string {
  return path.replace(/^\/+|\/+$/g, "").replace(/\/+/g, "/");
}

/** The request storage-js makes, as data, so the shape is tested without a network. */
export function buildUploadRequest(opts: {
  storageUrl: string;
  bucket: string;
  path: string;
  token: string;
  upsert: boolean;
  apikey: string;
  bearer: string;
}) {
  const url = new URL(`${opts.storageUrl.replace(/\/+$/, "")}/object/upload/sign/${opts.bucket}/${cleanPath(opts.path)}`);
  url.searchParams.set("token", opts.token);
  return {
    method: "PUT" as const,
    url: url.toString(),
    // storage-js sends the client's headers (the key, and the session's access token as the bearer) plus x-upsert. The body's own content type is set by the
    // browser (multipart with a boundary), so none is written here.
    headers: { apikey: opts.apikey, authorization: `Bearer ${opts.bearer}`, "x-upsert": String(opts.upsert) },
    cacheControl: CACHE_CONTROL,
  };
}

/** An error shaped like storage-js's: an HTTP answer carries `status` (StorageApiError), a request that never got one carries none (StorageUnknownError). */
function apiError(status: number, body: unknown, statusText: string): UploadError {
  const b = (body && typeof body === "object" ? body : {}) as { message?: unknown; error?: unknown; statusCode?: unknown; code?: unknown };
  const message = typeof b.message === "string" ? b.message : typeof b.error === "string" ? b.error : statusText || `HTTP ${status} error`;
  const e = new Error(message) as UploadError;
  e.name = "StorageApiError";
  e.status = status;
  e.statusCode = String(b.statusCode || b.code || status);
  return e;
}

function unknownError(message: string): UploadError {
  const e = new Error(message) as UploadError;
  e.name = "StorageUnknownError";
  return e;
}

export type UploadConfig = {
  /** `<project>/storage/v1`. */
  storageUrl: string;
  apikey: string;
  /** The session's access token, or the key itself when there is none (what the client does). */
  bearer: () => Promise<string>;
  /** Injectable for tests. */
  xhr?: () => XMLHttpRequest;
};

let defaultConfig: (() => UploadConfig) | null = null;
/** The browser's configuration: set once by the module that knows the Supabase client (see `upload-progress-client.ts`). */
export function setDefaultUploadConfig(make: () => UploadConfig) {
  defaultConfig = make;
}

export async function uploadWithProgress(
  path: string,
  token: string,
  blob: Blob,
  opts: { bucket?: string; upsert?: boolean; contentType?: string; onProgress?: (percent: number) => void; config?: UploadConfig } = {},
): Promise<UploadResult> {
  const config = opts.config ?? defaultConfig?.();
  if (!config) return { error: unknownError("Uploads are not configured.") };
  let bearer: string;
  try {
    bearer = await config.bearer();
  } catch (e) {
    return { error: unknownError(e instanceof Error ? e.message : "No session.") };
  }
  const req = buildUploadRequest({
    storageUrl: config.storageUrl,
    bucket: opts.bucket ?? "sources",
    path,
    token,
    upsert: opts.upsert ?? false,
    apikey: config.apikey,
    bearer,
  });
  // As storage-js builds it for a Blob: a form with the cache control and the file under an empty field name. (`contentType` does not apply to a Blob
  // body there either: the Blob's own type is what is sent.)
  const form = new FormData();
  form.append("cacheControl", req.cacheControl);
  form.append("", blob);

  return new Promise<UploadResult>((resolve) => {
    const xhr = (config.xhr ?? (() => new XMLHttpRequest()))();
    let last = -1;
    const report = (loaded: number, total: number, done: boolean) => {
      const pct = displayPercent(loaded, total, done);
      if (pct !== last) {
        last = pct;
        opts.onProgress?.(pct);
      }
    };
    xhr.open(req.method, req.url);
    for (const [k, v] of Object.entries(req.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => report(e.loaded, e.lengthComputable ? e.total : 0, false);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        report(1, 1, true);
        resolve({ error: null });
        return;
      }
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // an answer with no JSON body: the status text stands in for the message, as in storage-js
      }
      resolve({ error: apiError(xhr.status, body, xhr.statusText) });
    };
    // No HTTP answer at all: the connection dropped, was refused, timed out, or the browser could not read the file. Storage-js's fetch gives an
    // unknown error with no status here, and `storageVerdict` reads that as "connection".
    xhr.onerror = () => resolve({ error: unknownError("Failed to fetch") });
    xhr.ontimeout = () => resolve({ error: unknownError("Failed to fetch") });
    xhr.onabort = () => resolve({ error: unknownError("Failed to fetch") });
    xhr.send(form);
  });
}

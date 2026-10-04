/**
 * A probe for the row watcher, off unless asked for.
 *
 * It exists because the watcher has failed a human test twice and a reasoned
 * diagnosis was wrong the first time: the screen said "processing" or showed an
 * old summary while the database said something else, and nothing in the code
 * could say which half was lying. This records what actually happened in the
 * browser — channel statuses, every event, every poll tick, every refresh() and
 * the instance it reached, what the panel rendered — with timestamps, so the
 * next time it is read from a log and not argued from the source.
 *
 * Turn it on in the page's console, then reload:
 *
 *     localStorage.setItem("grasp-watch-debug", "1")
 *
 * and read the trace with `copy(JSON.stringify(window.__graspWatch, null, 1))`.
 * Off, `trace` costs one localStorage read and records nothing.
 */
const KEY = "grasp-watch-debug";

export type TraceEntry = {
  /** Milliseconds since the page loaded. */
  t: number;
  iso: string;
  source: string;
  event: string;
  [detail: string]: unknown;
};

declare global {
  interface Window {
    __graspWatch?: TraceEntry[];
  }
}

export function watchDebugOn(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ redaction */

/*
 * Everything the probe records is redacted HERE, at write time, before it
 * reaches `window.__graspWatch` or the console. The trace is going to be pasted
 * into a chat, and a realtime socket's system messages and errors can carry the
 * access token in a URL; "ask whoever pastes it to check" is not a control.
 *
 * What it can and cannot catch: JWTs (every Supabase key and access token is
 * one), bearer headers, secret-named query parameters and assignments, anything
 * under a secret-named key, and any opaque run of 32 or more characters. UUIDs
 * are kept, because ids are what the trace is for. A short secret in free text
 * that matches none of those would pass, and nothing here logs free text from
 * anywhere but errors and socket messages.
 */
const SENSITIVE_KEY =
  /token|authorization|apikey|api[-_]?key|secret|password|passwd|jwt|cookie|session|bearer|credential/i;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}(?:\.[A-Za-z0-9_-]*)?/g;
const BEARER = /\bBearer\s+[^\s"',;]+/gi;
const QUERY_SECRET =
  /([?&;](?:apikey|api_key|access_token|refresh_token|token|jwt|key|auth|sig|signature)=)[^&\s"'#]+/gi;
const ASSIGNMENT =
  /\b(access_token|refresh_token|apikey|api_key|authorization|token|secret|password)\b(\s*[=:]\s*)("?)[^\s",;}&]+/gi;
const LONG_OPAQUE = /[A-Za-z0-9_\-+/=]{32,}/g;
const MAX_STRING = 400;

export function redactString(input: string): string {
  // Ids are what the trace is for, so lift UUIDs out before the long-run pass —
  // `activities_<uuid>` is one unbroken 40-character run — and put them back.
  const ids: string[] = [];
  let out = input.replace(UUID_ANYWHERE, (m) => `\u0001${ids.push(m) - 1}\u0001`);
  out = out
    .replace(JWT, "[redacted-jwt]")
    .replace(BEARER, "Bearer [redacted]")
    .replace(QUERY_SECRET, "$1[redacted]")
    .replace(ASSIGNMENT, (_m, key, sep, quote) => `${key}${sep}${quote}[redacted]`)
    .replace(LONG_OPAQUE, (m) => (UUID_SHAPE.test(m) ? m : "[redacted-long]"));
  out = out.replace(/\u0001(\d+)\u0001/g, (_m, i) => ids[Number(i)]);
  return out.length > MAX_STRING ? `${out.slice(0, MAX_STRING)}…[truncated]` : out;
}

/**
 * A row is reduced to ids and states: what it is, and what it says it is
 * doing. Everything else — titles, messages, section text — is dropped, not
 * masked, because there is nothing in it the diagnosis needs.
 */
const ROW_KEYS = [
  "id", "status", "kind", "updated_at", "phase", "phase_pages",
  "progress_done", "progress_total", "error_code",
] as const;

export function describeRow(row: unknown): Record<string, unknown> {
  if (!row || typeof row !== "object") return {};
  const r = row as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of ROW_KEYS) if (k in r) out[k] = r[k];
  return out;
}

export function redactValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  switch (typeof value) {
    case "string":
      return redactString(value);
    case "number":
    case "boolean":
      return value;
    case "bigint":
      return String(value);
    case "function":
    case "symbol":
      return `[${typeof value}]`;
  }
  const obj = value as object;
  if (seen.has(obj)) return "[circular]";
  if (depth > 6) return "[too deep]";
  seen.add(obj);
  if (obj instanceof Error) {
    return { name: obj.name, message: redactString(obj.message) };
  }
  if (Array.isArray(obj)) {
    return obj.slice(0, 50).map((v) => redactValue(v, depth + 1, seen));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj).slice(0, 50)) {
    if (SENSITIVE_KEY.test(k)) out[k] = "[redacted]";
    // A `row` is reduced to its ids and states whoever passed it.
    else if (k === "row") out[k] = redactValue(describeRow(v), depth + 1, seen);
    else out[k] = redactValue(v, depth + 1, seen);
  }
  return out;
}

export function trace(source: string, event: string, detail?: Record<string, unknown>) {
  if (!watchDebugOn()) return;
  const clean = detail ? (redactValue(detail) as Record<string, unknown>) : {};
  // Core fields last, so a detail key can never overwrite them.
  const entry: TraceEntry = {
    ...clean,
    t: Math.round(performance.now()),
    iso: new Date().toISOString(),
    source: redactString(source),
    event: redactString(event),
  };
  (window.__graspWatch ??= []).push(entry);
  console.info(`[watch ${entry.t}ms] ${entry.source} ${entry.event}`, clean);
}

let counter = 0;
/** Ids for instances, so a refresh() can be matched to the watcher it reached. */
export const nextInstanceId = () => ++counter;

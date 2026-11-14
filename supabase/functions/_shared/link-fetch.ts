/**
 * Fetching ONE page a person asked Grasp to read (14 Nov 2026). Not a crawler: one request, a few redirects at most, a short wall-clock budget, a size cap, no retries.
 *
 * THE SAFETY RULES (see `link-guard.ts` for the address rules themselves):
 *  - every address, the typed one and EVERY redirect target, is parsed and its name RESOLVED before a request is made, and every resolved address must be public;
 *  - redirects are followed by hand (`redirect: "manual"`), at most `MAX_REDIRECTS`, so none is followed unchecked;
 *  - the whole thing has a deadline (`TOTAL_BUDGET_MS`) and each request its own (`REQUEST_TIMEOUT_MS`): a slow server is a no, quickly;
 *  - the body is read as a stream and abandoned past `MAX_BYTES`, never read whole first;
 *  - only web pages (HTML) are read; Grasp says who it is in `User-Agent` and does not pretend to be a browser.
 *
 * KNOWN LIMIT, stated: the name is resolved here and again by the runtime when it connects, so a hostile DNS server that answers differently the second time could
 * slip a private address past this check (DNS rebinding). Closing it needs the connection pinned to the address that was checked, which the runtime's `fetch` does not
 * offer. The other rules still hold, nothing the page says is ever executed, and only the page's TEXT is kept; but the gap is real and recorded in CLAUDE.md.
 *
 * The outside world (the network and the resolver) is INJECTED so the rules are tested without either.
 */
import { bareHost, isBlockedAddress, parseLinkUrl } from "./link-guard.ts";

export const MAX_REDIRECTS = 4;
export const MAX_BYTES = 3 * 1024 * 1024;
export const REQUEST_TIMEOUT_MS = 7000;
export const TOTAL_BUDGET_MS = 12000;
/** Grasp says who it is. No pretence of being a browser, no fake referrer. */
export const USER_AGENT = "Grasp/1.0 (study tool; reads one page when its user pastes the link)";

export type FetchDeps = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Every address this name resolves to (A and AAAA), or an empty list when it does not resolve. */
  resolve: (host: string) => Promise<string[]>;
  now?: () => number;
};

export type Why =
  | "invalid" //        not a web address
  | "not_public" //     refused by the address rules (or a redirect pointed somewhere not public)
  | "unreachable" //    DNS failed, the connection failed, it timed out, or the server said no (4xx and 5xx)
  | "too_many_redirects"
  | "not_a_page" //     it answered, but it is not HTML (a PDF, an image, a download)
  | "too_big";

export type Fetched = { ok: true; finalUrl: string; html: string; redirects: number } | { ok: false; why: Why; detail: string };

const HTML_TYPES = /^(text\/html|application\/xhtml\+xml)\b/i;

/** The limits, overridable ONLY so a test can use small ones; the function always uses the constants above. */
export type Limits = { redirects?: number; bytes?: number; requestMs?: number; totalMs?: number };

export async function fetchPage(rawUrl: string, deps: FetchDeps, limits: Limits = {}): Promise<Fetched> {
  const maxRedirects = limits.redirects ?? MAX_REDIRECTS;
  const maxBytes = limits.bytes ?? MAX_BYTES;
  const requestMs = limits.requestMs ?? REQUEST_TIMEOUT_MS;
  const totalMs = limits.totalMs ?? TOTAL_BUDGET_MS;
  const now = deps.now ?? Date.now;
  const started = now();
  let current = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = parseLinkUrl(current);
    if (!parsed.ok) return { ok: false, why: parsed.reason, detail: hop === 0 ? "the address" : "a redirect target" };
    const url = parsed.url;

    // The name must resolve, and EVERY address it resolves to must be public.
    const host = bareHost(url);
    let addresses: string[];
    try {
      addresses = /^[\d.]+$/.test(host) || host.includes(":") ? [host] : await deps.resolve(host);
    } catch {
      return { ok: false, why: "unreachable", detail: "the name did not resolve" };
    }
    if (addresses.length === 0) return { ok: false, why: "unreachable", detail: "the name did not resolve" };
    if (addresses.some(isBlockedAddress)) return { ok: false, why: "not_public", detail: hop === 0 ? "resolves to a non-public address" : "a redirect resolves to a non-public address" };

    const left = totalMs - (now() - started);
    if (left <= 0) return { ok: false, why: "unreachable", detail: "out of time" };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(requestMs, left));
    try {
      const res = await deps.fetch(url.href, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1", "Accept-Language": "en;q=0.9,*;q=0.5" },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        await res.body?.cancel().catch(() => {});
        if (!loc) return { ok: false, why: "unreachable", detail: `a ${res.status} with nowhere to go` };
        if (hop === maxRedirects) return { ok: false, why: "too_many_redirects", detail: `more than ${maxRedirects} redirects` };
        try {
          current = new URL(loc, url).href;
        } catch {
          return { ok: false, why: "unreachable", detail: "a redirect to nowhere" };
        }
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return { ok: false, why: "unreachable", detail: `the server answered ${res.status}` };
      }
      const type = res.headers.get("content-type") ?? "";
      if (!HTML_TYPES.test(type)) {
        await res.body?.cancel().catch(() => {});
        return { ok: false, why: "not_a_page", detail: type.split(";")[0] || "no content type" };
      }
      const declared = Number(res.headers.get("content-length") ?? "");
      if (Number.isFinite(declared) && declared > maxBytes) {
        await res.body?.cancel().catch(() => {});
        return { ok: false, why: "too_big", detail: `${declared} bytes declared` };
      }

      const read = await readCapped(res, maxBytes);
      if (read === null) return { ok: false, why: "too_big", detail: `more than ${maxBytes} bytes` };
      return { ok: true, finalUrl: url.href, html: decodeHtml(read, type), redirects: hop };
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === "AbortError";
      return { ok: false, why: "unreachable", detail: aborted ? "timed out" : "the connection failed" };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, why: "too_many_redirects", detail: `more than ${maxRedirects} redirects` };
}

/** Reads a body up to a cap, as a stream; null when it is larger than the cap (and the rest is never read). */
async function readCapped(res: Response, cap: number): Promise<Uint8Array | null> {
  if (!res.body) return new Uint8Array(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/** The charset the response or the page's first bytes name, else UTF-8. An unknown label is UTF-8, never a crash. */
export function decodeHtml(bytes: Uint8Array, contentType: string): string {
  const fromHeader = contentType.match(/charset\s*=\s*["']?([\w:.-]+)/i)?.[1];
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
  const fromMeta = head.match(/<meta[^>]+charset\s*=\s*["']?([\w:.-]+)/i)?.[1];
  for (const label of [fromHeader, fromMeta]) {
    if (!label) continue;
    try {
      return new TextDecoder(label.toLowerCase()).decode(bytes);
    } catch { /* an unknown label: try the next */ }
  }
  return new TextDecoder("utf-8").decode(bytes);
}

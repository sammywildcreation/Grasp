/**
 * Links (14 Nov 2026): which addresses Grasp will fetch at all. This is the SSRF guard, and it is pure so every rule is tested with plain values.
 *
 * A server that fetches any URL a user types is the classic way to be made to read your own network. So before a request is made, and again for every redirect:
 *  - the address must be http or https, with no embedded credentials, on port 80 or 443 only (an ordinary web address; a pasted `:3000` or `:6379` is refused);
 *  - the hostname must look like a public name (not `localhost`, not a single label, not `.local` / `.internal` / `.lan` / `.home.arpa`), or a public IP literal;
 *  - and the name is RESOLVED, and every address it resolves to must be public (`isBlockedAddress`): loopback, private, link-local (which includes the cloud metadata
 *    address 169.254.169.254), carrier-grade NAT, multicast, reserved and documentation ranges, and the IPv6 equivalents, including an IPv4 address written inside an IPv6 one.
 * One blocked address among several refuses the host: a name that answers with a public address AND a private one is the shape of a rebinding attempt.
 *
 * `new URL()` normalises the oddly-written IPv4 forms (`http://2130706433/`, `http://0x7f.1/`, `http://017700000001/`) to dotted decimal, so they are checked as what they are.
 */

export type ParsedLink = { ok: true; url: URL } | { ok: false; reason: "invalid" | "not_public" };

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet", ".corp", ".private"];

/** What a person types or pastes, as an address. A missing scheme is https (a person pastes `example.com/page`). */
export function parseLinkUrl(raw: string): ParsedLink {
  const text = (typeof raw === "string" ? raw : "").trim();
  if (!text || /\s/.test(text) || text.length > 2048) return { ok: false, reason: "invalid" };
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  // `javascript:`, `data:`, `mailto:` and the like have a scheme without `//`: they are not web addresses.
  if (!hasScheme && /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]*:\d+(\/|$)/.test(text)) return { ok: false, reason: "invalid" };
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `https://${text}`);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, reason: "invalid" };
  if (url.username || url.password) return { ok: false, reason: "not_public" };
  const port = url.port === "" ? (url.protocol === "https:" ? 443 : 80) : Number(url.port);
  if (port !== 80 && port !== 443) return { ok: false, reason: "not_public" };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return { ok: false, reason: "invalid" };
  if (isIpLiteral(host)) {
    return isBlockedAddress(host.replace(/^\[|\]$/g, "")) ? { ok: false, reason: "not_public" } : { ok: true, url };
  }
  if (!host.includes(".")) return { ok: false, reason: "not_public" }; // `localhost`, `intranet`, `db`
  if (host === "localhost" || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return { ok: false, reason: "not_public" };
  if (!/^[a-z0-9._-]+$/i.test(host) && !host.startsWith("xn--") && !/^[\p{L}\p{N}._-]+$/u.test(host)) return { ok: false, reason: "invalid" };
  return { ok: true, url };
}

export function isIpLiteral(host: string): boolean {
  return host.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

/** The host with IPv6 brackets removed, for the resolver. */
export const bareHost = (url: URL): string => url.hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");

function parseV4(s: string): number[] | null {
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n >= 0 && n <= 255) ? p : null;
}

/** An IPv6 address as eight 16-bit groups, or null when it is not one. Handles `::` and an embedded dotted IPv4 tail. */
export function parseV6(input: string): number[] | null {
  let s = input.toLowerCase().replace(/^\[|\]$/g, "");
  const zone = s.indexOf("%");
  if (zone !== -1) s = s.slice(0, zone);
  if (!s.includes(":")) return null;
  const tail4 = s.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (tail4) {
    const v4 = parseV4(tail4[1]);
    if (!v4) return null;
    s = s.slice(0, s.length - tail4[1].length) + ((v4[0] << 8) | v4[1]).toString(16) + ":" + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  if (fill < 0 || (halves.length === 2 && fill < 1)) return null;
  const groups = [...head, ...Array(fill).fill("0"), ...rest];
  if (groups.length !== 8) return null;
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

function blockedV4([a, b, c]: number[]): boolean {
  if (a === 0) return true; // "this network"
  if (a === 10) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local, and the cloud metadata address 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return true; // documentation
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay (deprecated)
  if (a === 192 && b === 168) return true; // private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // documentation
  if (a === 203 && b === 0 && c === 113) return true; // documentation
  if (a >= 224) return true; // multicast, reserved, broadcast
  return false;
}

/** True when this IP (v4 or v6, as text) is not a public address, or is not an address at all. Unknown is refused: the guard fails closed. */
export function isBlockedAddress(ip: string): boolean {
  const text = ip.trim();
  const v4 = parseV4(text);
  if (v4) return blockedV4(v4);
  const g = parseV6(text);
  if (!g) return true;
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g;
  const embedded = [g6 >> 8, g6 & 255, g7 >> 8, g7 & 255];
  if (g.every((x) => x === 0)) return true; // ::
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0 && g6 === 0 && g7 === 1) return true; // ::1
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) return blockedV4(embedded); // ::ffff:a.b.c.d (IPv4-mapped)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return blockedV4(embedded); // ::a.b.c.d (IPv4-compatible, deprecated)
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return blockedV4(embedded); // 64:ff9b::/96 NAT64
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 1) return true; // 64:ff9b:1::/48 local-use NAT64
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local (includes the AWS IPv6 metadata address fd00:ec2::254)
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g0 & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // 2001:db8::/32 documentation
  if (g0 === 0x2002) return blockedV4([g1 >> 8, g1 & 255, g2 >> 8, g2 & 255]); // 2002::/16 6to4 carries an IPv4 address
  if (g0 === 0x2001 && g1 === 0) return true; // 2001::/32 Teredo
  return false;
}

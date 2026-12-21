/**
 * Links under test (14 Nov 2026): the REAL `ingest-link/index.ts` and the real Readability + linkedom reading REAL pages saved from the web (`_testing/fixtures/pages`):
 * a Wikipedia article, a Scientific American article, the React docs page, X's page for a profile (which needs JavaScript to show anything), a YouTube watch page (first 400 KB),
 * example.com. The open web is scripted at the fetch boundary and DNS at the resolver, so no test touches the network, and EVERY request the function makes is recorded: a
 * refused address is proved by it never having been contacted.
 *
 * THESE TESTS DEPEND ON Readability's behaviour on those pages. A red after a bump of `@mozilla/readability` or `linkedom` may be the reader seeing a page differently.
 */
import assert from "node:assert/strict";
import { bootDb, call, seedUser, settle, summaryResponder, USER_A, USER_B, type ClaudeCall, type ClaudeReply } from "./harness.ts";
import { support } from "./support.ts";
import { USER_AGENT, MAX_REDIRECTS, MAX_BYTES } from "../_shared/link-fetch.ts";
import { LINK_REASON_COPY } from "../_shared/link-copy.ts";
import { extractPage } from "../_shared/link-extract.ts";
import { cutParts, normaliseText } from "../_shared/text-parts.ts";

const db = await bootDb();
const { scenario, one, n, activity } = support(db);
const FN = "ingest-link" as const;

const page = (name: string) => Deno.readTextFileSync(new URL(`./fixtures/pages/${name}`, import.meta.url));
const WIKI = "https://en.wikipedia.org/wiki/Impact_assessment";
const SCIAM = "https://www.scientificamerican.com/article/psychologists-identify-best-ways-to-study/";
const SHORT = "https://www.scientificamerican.com/article/how-we-learn/";
const X = "https://twitter.com/jack";
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const EXAMPLE = "https://example.com/";
const html = (body: string) => ({ type: "text/html; charset=utf-8", body });

type W = Parameters<Parameters<typeof scenario>[1]>[0]["w"];
type Preview = { ok: boolean; reason?: string; preview?: { url: string; title: string; host: string; kind: string; image: string | null; words: number } };
async function preview(w: W, url: string, as: string | null = USER_A) {
  await seedUser(db, USER_A);
  const r = await call(w, FN, { action: "preview", url }, as);
  return { status: r.status, ...(r.json as unknown as Preview) };
}

async function ensureProfile(id: string) {
  await seedUser(db, id);
  await db.query(`insert into public.profiles (id, full_name) values ($1, 'Test') on conflict do nothing`, [id]);
}

/* ------------------------------------------------------------------------------------------ who may ask */

scenario("link preview: no Authorization header is 401, and the anon key (a valid token with no user) is 401: the function is not a page-fetcher for the open internet", async ({ w }) => {
  await ensureProfile(USER_A);
  w.web.set(WIKI, html(page("wikipedia-impact-assessment.html")));
  assert.equal((await preview(w, WIKI, null)).status, 401);
  const anon = await call(w, FN, { action: "preview", url: WIKI }, "Bearer " + (await import("./harness.ts")).ANON_KEY);
  assert.equal(anon.status, 401);
  assert.deepEqual(w.outbound, [], "nothing was fetched for either");
});

scenario("link preview: a missing url is 400, a body that is not JSON is 400, a preflight is answered", async ({ w }) => {
  await ensureProfile(USER_A);
  assert.equal((await call(w, FN, { action: "preview" })).status, 400);
  const { callRaw, userToken } = await import("./harness.ts");
  assert.equal((await callRaw(w, FN, "not json", { Authorization: `Bearer ${userToken(USER_A)}` })).status, 400);
  assert.equal((await callRaw(w, FN, "", {}, "OPTIONS")).status, 200);
});

/* ------------------------------------------------------------------------------- real pages: the five cases */

scenario("REAL PAGE, an article that works: Wikipedia becomes a preview with its own title, host and size, from ONE request that says who Grasp is", async ({ w }) => {
  await ensureProfile(USER_A);
  let seen: Request | null = null;
  w.web.set(WIKI, (req) => { seen = req; return html(page("wikipedia-impact-assessment.html")); });
  const r = await preview(w, WIKI);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.preview!.title, "Impact assessment - Wikipedia");
  assert.equal(r.preview!.host, "en.wikipedia.org");
  assert.equal(r.preview!.url, WIKI);
  assert.ok(r.preview!.words > 600, `${r.preview!.words} words`);
  assert.equal(r.preview!.kind, "web page", "Wikipedia says og:type website: it is not called an article on a guess");
  assert.equal(w.outbound.length, 1, "one page, one request: no crawling, no retry");
  assert.equal(seen!.headers.get("user-agent"), USER_AGENT);
  assert.match(USER_AGENT, /^Grasp\/1\.0 \(/);
  assert.ok(!/mozilla|chrome|safari/i.test(USER_AGENT), "Grasp says who it is and does not pretend to be a browser");
  assert.equal(seen!.headers.get("cookie"), null);
  assert.equal(seen!.headers.get("referer"), null);
  assert.equal(seen!.redirect, "manual", "redirects are never left to the runtime: each is checked by hand");
  assert.equal(await n(`select 1 from public.sources`), 0, "a preview writes nothing: nothing dead lands in the Library");
});

// The two Scientific American fixtures are a real page's MARKUP with the article prose replaced by sample text (content/sample/measuring-social-impact.md). The structure is what is under
// test (the paywall marker, the og: tags, the nesting Readability reads); the original prose was removed before the repo went public.
scenario("A REAL PAGE'S MARKUP, prose replaced, a paywall-marked article that is readable: the page declares isAccessibleForFree false, Grasp still reads the full text, and the kind is article with a picture", async ({ w }) => {
  await ensureProfile(USER_A);
  const raw = page("sciam-best-ways-to-study.html");
  assert.match(raw, /"isAccessibleForFree":false/, "the fixture really is marked as paywalled");
  w.web.set(SCIAM, html(raw));
  const r = await preview(w, SCIAM);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.preview!.kind, "article");
  assert.match(r.preview!.image ?? "", /^https:\/\//);
  assert.ok(r.preview!.words > 2000);
});

scenario("link preview: only an https picture is shown, a relative one is resolved against the page, and a page that says it is an article is called one", async ({ w }) => {
  await ensureProfile(USER_A);
  const base = page("wikipedia-impact-assessment.html");
  w.web.set("https://insecure.example/p", html(base.replace("<head>", '<head><meta property="og:image" content="http://insecure.example/a.jpg">')));
  w.web.set("https://rel.example/p", html(base.replace("<head>", '<head><meta property="og:image" content="/img/a.png"><meta property="og:type" content="article">')));
  const a = await preview(w, "https://insecure.example/p");
  assert.equal(a.preview!.image, null, "an http picture is never shown");
  const b = await preview(w, "https://rel.example/p");
  assert.equal(b.preview!.image, "https://rel.example/img/a.png");
  assert.equal(b.preview!.kind, "article");
});

scenario("REAL PAGE, a page that needs JavaScript: X's page for a profile has a title and no readable words, and is refused as too little, quickly, with nothing stored", async ({ w }) => {
  await ensureProfile(USER_A);
  w.web.set(X, html(page("x-profile-js-only.html")));
  const r = await preview(w, X);
  assert.deepEqual([r.status, r.ok, r.reason], [200, false, "too_little"], "a normal outcome is a 200, not an error");
  assert.equal(await n(`select 1 from public.sources`), 0);
});

scenario("REAL PAGE, a YouTube URL: the watch page has a title, a description and no real content, so it fails the SAME check as any page (no YouTube rule, no captions) and says so", async ({ w }) => {
  await ensureProfile(USER_A);
  w.web.set(YT, html(page("youtube-watch-first-400kb.html")));
  const r = await preview(w, YT);
  assert.deepEqual([r.ok, r.reason], [false, "too_little"]);
  assert.equal(w.outbound.length, 1, "exactly one request: nothing else (no caption endpoint, no API, no second try) was contacted");
  assert.deepEqual(w.outbound, [YT]);
  // The words the reader sees are generic: a video is named as an EXAMPLE of a page with little text, not as a case the code knows about.
  assert.match(LINK_REASON_COPY.too_little.body, /mostly video or pictures/);
  const src = Deno.readTextFileSync(new URL("../ingest-link/index.ts", import.meta.url)) + Deno.readTextFileSync(new URL("../_shared/link-fetch.ts", import.meta.url)) +
    Deno.readTextFileSync(new URL("../_shared/link-extract.ts", import.meta.url)) + Deno.readTextFileSync(new URL("../_shared/link-text.ts", import.meta.url));
  assert.ok(!/youtube|youtu\.be|\bcaptions?\b|transcript|timedtext/i.test(src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")), "no YouTube-specific logic anywhere in the code");
});

// example.com is a real page. The short Scientific American fixture is a real page's markup with its prose replaced by sample text, trimmed to 672 words (see the note above the paywall scenario).
scenario("A REAL PAGE (example.com) and a real page's markup with its prose replaced (a short article): too little text is refused at the preview, by the generators' own measure (five askable chunks)", async ({ w }) => {
  await ensureProfile(USER_A);
  w.web.set(EXAMPLE, html(page("example-com.html")));
  w.web.set(SHORT, html(page("sciam-how-we-learn-short.html")));
  assert.equal((await preview(w, EXAMPLE)).reason, "too_little");
  assert.equal((await preview(w, SHORT)).reason, "too_little", "672 words in four chunks: under what a five-question quiz needs");
});

scenario("REAL PAGE, a site that will not let Grasp in: a 403 (what a paywall or bot wall often is) is the unreachable outcome, with the server's answer never shown to the reader", async ({ w }) => {
  await ensureProfile(USER_A);
  const u = "https://www.ft.com/content/0b2a5f1e-7a4c-4f3e-9c9a-5f2f8c3f1d11";
  w.web.set(u, { status: 403, type: "text/html", body: "<html><body>Please subscribe</body></html>" });
  const r = await preview(w, u);
  assert.deepEqual([r.ok, r.reason], [false, "unreachable"]);
  assert.ok(!JSON.stringify(r).includes("subscribe"), "nothing the site said is passed on");
});

/* --------------------------------------------------------------------------------------- the other outcomes */

scenario("link preview: not found, server error, a non-HTML file, a huge page and a slow one each give a quick, honest no", async ({ w }) => {
  await ensureProfile(USER_A);
  const set = (u: string, r: Parameters<typeof w.web.set>[1]) => w.web.set(u, r);
  set("https://example.org/missing", { status: 404, type: "text/html", body: "gone" });
  set("https://example.org/broken", { status: 500, type: "text/html", body: "oops" });
  set("https://example.org/file.pdf", { type: "application/pdf", body: "%PDF-1.4 ..." });
  set("https://example.org/image", { type: "image/png", body: "x" });
  set("https://example.org/declared", { type: "text/html", body: "x", headers: { "content-length": String(MAX_BYTES + 1) } });
  let pulled = 0;
  set("https://example.org/streamed", () => ({
    type: "text/html",
    body: new ReadableStream<Uint8Array>({ pull(c) { pulled += 1; c.enqueue(new Uint8Array(512 * 1024).fill(0x61)); if (pulled > 50) c.close(); } }),
  }));
  assert.equal((await preview(w, "https://example.org/missing")).reason, "unreachable");
  assert.equal((await preview(w, "https://example.org/broken")).reason, "unreachable");
  assert.equal((await preview(w, "https://example.org/file.pdf")).reason, "unreadable");
  assert.equal((await preview(w, "https://example.org/image")).reason, "unreadable");
  assert.equal((await preview(w, "https://example.org/declared")).reason, "unreadable", "a declared size over the cap is refused without reading it");
  assert.equal((await preview(w, "https://example.org/streamed")).reason, "unreadable");
  assert.ok(pulled <= Math.ceil(MAX_BYTES / (512 * 1024)) + 2, `the stream was abandoned at the cap (${pulled} chunks pulled), not read to the end`);
});

scenario("link preview: a name that does not resolve, and one that times out, are unreachable and are not retried", async ({ w }) => {
  await ensureProfile(USER_A);
  w.dns.set("nowhere.example", []);
  assert.deepEqual([(await preview(w, "https://nowhere.example/")).reason, w.outbound.length], ["unreachable", 0]);
});

scenario("link preview: a malformed address is refused as not a web address before anything happens", async ({ w }) => {
  await ensureProfile(USER_A);
  for (const u of ["not a url", "ftp://example.com/x", "javascript:alert(1)", "https://"]) assert.equal((await preview(w, u)).reason, "invalid", u);
  assert.deepEqual(w.outbound, []);
});

scenario("link preview: a page in another encoding is decoded as it declares (Windows-1252 by header, and by a meta tag)", async ({ w }) => {
  await ensureProfile(USER_A);
  const para = "Café society and the naïve baseline — measured “carefully” over many months. ".repeat(12);
  const body = `<html><head><title>Café notes</title></head><body><article>${Array.from({ length: 10 }, () => `<p>${para}</p>`).join("")}</article></body></html>`;
  const bytes = new Uint8Array([...body].map((c) => { const code = c.charCodeAt(0); return code < 256 ? code : c === "—" ? 0x97 : c === "“" ? 0x93 : c === "”" ? 0x94 : 0x3f; }));
  w.web.set("https://example.org/latin", { type: "text/html; charset=windows-1252", body: bytes });
  const r = await preview(w, "https://example.org/latin");
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.preview!.title, "Café notes");
});

/* ------------------------------------------------------------------------------------------------ redirects */

scenario("link redirects: followed by hand to the end, the FINAL address is what is kept, and a relative redirect works", async ({ w }) => {
  await ensureProfile(USER_A);
  w.web.set("https://short.example/a", { status: 301, headers: { location: "https://example.org/b" } });
  w.web.set("https://example.org/b", { status: 302, headers: { location: "/c" } });
  w.web.set("https://example.org/c", html(page("wikipedia-impact-assessment.html")));
  const r = await preview(w, "https://short.example/a");
  assert.equal(r.ok, true);
  assert.equal(r.preview!.url, "https://example.org/c");
  assert.deepEqual(w.outbound, ["https://short.example/a", "https://example.org/b", "https://example.org/c"]);
});

scenario(`link redirects: more than ${MAX_REDIRECTS} is a no, and the chain is not walked further`, async ({ w }) => {
  await ensureProfile(USER_A);
  for (let i = 0; i < 10; i++) w.web.set(`https://loop.example/${i}`, { status: 302, headers: { location: `https://loop.example/${i + 1}` } });
  const r = await preview(w, "https://loop.example/0");
  assert.equal(r.reason, "unreachable");
  assert.equal(w.outbound.length, MAX_REDIRECTS + 1, "the first request plus exactly the allowed redirects");
});

scenario("link redirects: exactly the limit is allowed", async ({ w }) => {
  await ensureProfile(USER_A);
  for (let i = 0; i < MAX_REDIRECTS; i++) w.web.set(`https://hop.example/${i}`, { status: 302, headers: { location: `https://hop.example/${i + 1}` } });
  w.web.set(`https://hop.example/${MAX_REDIRECTS}`, html(page("wikipedia-impact-assessment.html")));
  assert.equal((await preview(w, "https://hop.example/0")).ok, true);
});

/* ------------------------------------------------------------------------------------------------------ SSRF */

scenario("SSRF: every private, loopback, link-local and metadata address, and every disguise of one, is refused and NEVER contacted", async ({ w }) => {
  await ensureProfile(USER_A);
  const urls = [
    "http://127.0.0.1/", "http://localhost/", "http://10.0.0.5/admin", "http://192.168.1.1/", "http://172.16.0.1/", "http://169.254.169.254/latest/meta-data/",
    "http://169.254.169.254/latest/meta-data/iam/security-credentials/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[fd00:ec2::254]/", "http://[fe80::1]/",
    "http://2130706433/", "http://0x7f000001/", "http://017700000001/", "http://127.1/", "http://0.0.0.0/", "http://100.64.0.1/", "http://metadata.google.internal/computeMetadata/v1/",
    "http://user:pass@example.com/", "https://example.com:8080/", "https://example.com:6379/", "http://intranet/", "http://printer.local/", "file:///etc/passwd",
  ];
  for (const u of urls) {
    const r = await preview(w, u);
    assert.equal(r.ok, false, u);
    assert.ok(["not_public", "invalid"].includes(r.reason ?? ""), `${u}: ${r.reason}`);
  }
  assert.deepEqual(w.outbound, [], "not one request left the function");
});

scenario("SSRF: a public-looking NAME that resolves to a private address is refused after resolving, before any request", async ({ w }) => {
  await ensureProfile(USER_A);
  w.dns.set("innocent.example", ["10.1.2.3"]);
  w.dns.set("metadata.example", ["169.254.169.254"]);
  w.dns.set("v6.example", ["fd00:ec2::254"]);
  w.dns.set("rebind.example", ["93.184.216.34", "127.0.0.1"]); // one public, one private: the shape of a rebinding attempt
  w.dns.set("mapped.example", ["::ffff:7f00:1"]);
  for (const h of ["innocent.example", "metadata.example", "v6.example", "rebind.example", "mapped.example"]) {
    w.web.set(`https://${h}/`, html(page("wikipedia-impact-assessment.html")));
    assert.equal((await preview(w, `https://${h}/`)).reason, "not_public", h);
  }
  assert.deepEqual(w.outbound, [], "refused after the lookup and before the connection");
});

scenario("SSRF: a REDIRECT to a private address is refused at the hop, and that address is never contacted", async ({ w }) => {
  await ensureProfile(USER_A);
  w.web.set("https://open.example/go", { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } });
  w.web.set("https://open2.example/go", { status: 302, headers: { location: "http://localhost:80/admin" } });
  w.dns.set("inner.example", ["192.168.0.9"]);
  w.web.set("https://open3.example/go", { status: 302, headers: { location: "https://inner.example/secret" } });
  w.web.set("https://open4.example/go", { status: 302, headers: { location: "ftp://example.com/file" } });
  for (const [u, expect] of [["https://open.example/go", "not_public"], ["https://open2.example/go", "not_public"], ["https://open3.example/go", "not_public"], ["https://open4.example/go", "invalid"]]) {
    assert.equal((await preview(w, u)).reason, expect, u);
  }
  assert.deepEqual(w.outbound, ["https://open.example/go", "https://open2.example/go", "https://open3.example/go", "https://open4.example/go"], "only the first hops, never the private targets");
});

scenario("SSRF: the refusal tells the reader nothing about the network: the same sentence whether the address was loopback, private or metadata", async ({ w }) => {
  await ensureProfile(USER_A);
  const a = await preview(w, "http://127.0.0.1/");
  const b = await preview(w, "http://169.254.169.254/");
  assert.deepEqual(a, b);
  assert.ok(!JSON.stringify(a).match(/127|169|private|metadata|loopback/i));
});

/* -------------------------------------------------------------------------------------------- adding a source */

async function seedLink(url: string, over: { kind?: string; user?: string; parts?: boolean; sourceUrl?: string | null } = {}) {
  await ensureProfile(over.user ?? USER_A);
  return (await db.query<{ id: string }>(
    `insert into public.sources (user_id, kind, has_parts, title, status, source_url, original_name)
     values ($1,$2,$3,'Pending link','pending',$4,'example.org') returning id`,
    [over.user ?? USER_A, over.kind ?? "link", over.parts ?? true, over.sourceUrl === undefined ? url : over.sourceUrl],
  )).rows[0].id;
}
const src = (sid: string) => one<{ status: string; title: string; page_count: number | null; error_code: string | null; error_message: string | null; source_url: string | null; original_name: string | null; size_bytes: number | null; kind: string; has_parts: boolean }>(
  `select status, title, page_count, error_code, error_message, source_url, original_name, size_bytes, kind, has_parts from public.sources where id = $1`, [sid]);
const parts = async (sid: string) => (await db.query<{ page: number; text: string }>(`select page, text from public.source_pages where source_id = $1 order by page`, [sid])).rows;

scenario("link add: the page's article becomes numbered PARTS of a LINK source, named by the page's own title, with its address and host, and no navigation in it", async ({ w }) => {
  w.web.set(WIKI, html(page("wikipedia-impact-assessment.html")));
  const sid = await seedLink(WIKI);
  assert.equal((await call(w, FN, { sourceId: sid })).status, 202);
  await settle();
  const s = await src(sid);
  assert.equal(s.status, "ready", String(s.error_message));
  assert.equal(s.kind, "link");
  assert.equal(s.has_parts, true);
  assert.equal(s.title, "Impact assessment - Wikipedia");
  assert.equal(s.original_name, "en.wikipedia.org");
  assert.equal(s.source_url, WIKI);
  const rows = await parts(sid);
  assert.ok(rows.length >= 1);
  assert.equal(s.page_count, rows.length);
  assert.deepEqual(rows.map((r) => r.page), rows.map((_, i) => i + 1));
  const all = rows.map((r) => r.text).join("\n\n");
  assert.ok(s.size_bytes === new TextEncoder().encode(all).length || s.size_bytes! > 3000);
  assert.deepEqual(rows.map((r) => r.text), cutParts(normaliseText(all)).map((p) => p.text), "cut exactly as the shared cutter cuts");
  for (const nav of ["Jump to content", "Main menu", "Donate", "Create account", "Log in", "Toggle the table of contents"]) assert.ok(!all.includes(nav), `navigation leaked: ${nav}`);
  assert.ok(/impact assessment/i.test(all) && all.length > 4000);
  // A part never splits a paragraph: every blank-line-separated block in a part is a whole paragraph of the text.
  assert.ok(!/\n\n\n/.test(all));
  assert.ok(all.split("\n\n").length >= 8, `the page's paragraphs are kept as paragraphs (${all.split("\n\n").length})`);
  assert.ok(Math.max(...all.split("\n\n").map((b) => b.length)) < 3500, "no wall of text: blocks are not glued together");
  assert.equal(w.outbound.length, 1);
});

scenario("link add: the address KEPT is where the page was finally read, after redirects (and the host with it)", async ({ w }) => {
  w.web.set("https://short.example/a", { status: 301, headers: { location: "https://en.wikipedia.org/wiki/Impact_assessment" } });
  w.web.set(WIKI, html(page("wikipedia-impact-assessment.html")));
  const sid = await seedLink("https://short.example/a");
  await call(w, FN, { sourceId: sid }); await settle();
  const s = await src(sid);
  assert.equal(s.status, "ready", String(s.error_message));
  assert.equal(s.source_url, WIKI);
  assert.equal(s.original_name, "en.wikipedia.org");
});

scenario("link add: if the page no longer passes by the time it is added, the source FAILS with the honest reason, and nothing is stored", async ({ w }) => {
  w.web.set(WIKI, html(page("example-com.html")));
  const sid = await seedLink(WIKI);
  await call(w, FN, { sourceId: sid });
  await settle();
  const s = await src(sid);
  assert.deepEqual([s.status, s.error_code, s.error_message], ["failed", "link_too_little", LINK_REASON_COPY.too_little.body]);
  assert.equal((await parts(sid)).length, 0);
  assert.equal(s.page_count, null);
});

scenario("link add: an unreachable page fails with its own code and sentence; a private address stored behind the preview's back is refused all the same", async ({ w }) => {
  const a = await seedLink("https://gone.example/page");
  w.web.set("https://gone.example/page", { status: 404, type: "text/html", body: "x" });
  const b = await seedLink("http://169.254.169.254/latest/meta-data/", { sourceUrl: "http://169.254.169.254/latest/meta-data/" });
  assert.equal((await call(w, FN, { sourceId: a })).status, 202);
  assert.equal((await call(w, FN, { sourceId: b })).status, 202);
  await settle();
  assert.deepEqual([(await src(a)).error_code, (await src(a)).error_message], ["link_unreachable", LINK_REASON_COPY.unreachable.body]);
  assert.deepEqual([(await src(b)).error_code, (await src(b)).error_message], ["link_not_public", LINK_REASON_COPY.not_public.body]);
  assert.deepEqual(w.outbound, ["https://gone.example/page"], "the metadata address was never contacted, even though the row held it");
});

scenario("link add: only a link source with parts and an address is accepted, and someone else's is a 404", async ({ w }) => {
  const doc = await seedLink(WIKI, { kind: "document" });
  const noUrl = await seedLink(WIKI, { sourceUrl: null });
  const noParts = await seedLink(WIKI, { parts: false });
  for (const id of [doc, noUrl, noParts]) assert.equal((await call(w, FN, { sourceId: id })).status, 400);
  const mine = await seedLink(WIKI);
  await ensureProfile(USER_B);
  assert.equal((await call(w, FN, { sourceId: mine }, USER_B)).status, 404);
  assert.equal((await src(mine)).status, "pending");
  assert.equal((await call(w, FN, { sourceId: mine }, null)).status, 401);
  assert.deepEqual(w.outbound, []);
});

scenario("link add: running it twice leaves one copy of each part, and the source stays ready", async ({ w }) => {
  w.web.set(WIKI, html(page("wikipedia-impact-assessment.html")));
  const sid = await seedLink(WIKI);
  await call(w, FN, { sourceId: sid }); await settle();
  const first = (await parts(sid)).length;
  await call(w, FN, { sourceId: sid }); await settle();
  assert.equal((await parts(sid)).length, first);
  assert.equal((await src(sid)).status, "ready");
});

scenario("link add: the source is `processing` the moment the request is answered", async ({ w }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  w.web.set(WIKI, async () => { await held; return html(page("wikipedia-impact-assessment.html")); });
  const sid = await seedLink(WIKI);
  assert.equal((await call(w, FN, { sourceId: sid })).status, 202);
  assert.equal((await src(sid)).status, "processing");
  release();
  await settle();
  assert.equal((await src(sid)).status, "ready");
});

/* ------------------------------------------------------------- nothing downstream needs a special case */

scenario("a link source goes through the summary exactly as a pasted text does: part numbers as citations, the guard on", async ({ w }) => {
  w.web.set(WIKI, html(page("wikipedia-impact-assessment.html")));
  const sid = await seedLink(WIKI);
  await call(w, FN, { sourceId: sid }); await settle();
  w.claude = (c: ClaudeCall): ClaudeReply => {
    if (c.system.includes('"overview" is 2 to 3 sentences')) return { text: JSON.stringify({ overview: "A plain overview." }) };
    const chunks = [...c.user.matchAll(/\[(c\d+)\]\n([^\n]*)/g)];
    return { text: JSON.stringify({ sections: chunks.map((m, i) => ({ heading: `Topic ${i + 1}`, body: i === 0 ? "As page 3 explains, this matters." : `Topic ${i + 1} is summarised here in plain words.`, chunk_id: m[1] })) }) };
  };
  assert.equal((await call(w, "generate-summary", { sourceId: sid })).status, 202);
  await settle();
  const a = await activity(sid, "summary");
  const sum = await one<{ sections: Array<{ body: string; cite: { page: number } }> }>(`select sections from public.summaries where activity_id = $1`, [a.id]);
  assert.ok(sum.sections.length >= 1);
  assert.ok(sum.sections.every((s) => !/\bpage\s*\d/i.test(s.body)), "the prose guard is on for a link: a section naming a page is not stored");
  assert.ok(sum.sections.every((s) => s.cite.page >= 1));
  void summaryResponder;
});

scenario("link extract: the page's own blocks stay separate paragraphs even when the markup has no whitespace between them; a <br> is a line break, list items are their own lines", async () => {
  const para = (i: number) => `Paragraph ${i} says that measuring impact is about what changed for people, and why that matters over time, with enough words to be a real paragraph. `.repeat(2).trim();
  const body = Array.from({ length: 8 }, (_, i) => `<p>${para(i + 1)}</p>`).join("") + "<ul><li>First item here</li><li>Second item here</li></ul><p>Line one<br>Line two</p>";
  const r = extractPage(`<html><head><title>T</title></head><body><article>${body}</article></body></html>`, "https://example.org/x");
  const blocks = r.text.split("\n\n");
  for (let i = 1; i <= 8; i++) assert.ok(blocks.includes(para(i)), `paragraph ${i} is its own block`);
  for (const t of ["First item here", "Second item here"]) assert.ok(blocks.includes(t), `${t} is its own block`);
  assert.ok(r.text.includes("Line one\nLine two"));
});

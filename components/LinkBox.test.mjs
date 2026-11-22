/**
 * The link row (14 Nov 2026): every state it draws, the words, and what each button is. Rendered through the real component, so a state that is drawn is a state that was tested.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LinkBoxView } from "./LinkBox.tsx";
import { UploadPanel } from "./UploadPanel.tsx";
import { UploadTabs } from "./UploadTabs.tsx";
import { LINK_COPY, failureCopy, failureFromLost, linkMeta, reasonFromErrorCode } from "../lib/link-box.ts";
import { LINK_REASON_COPY } from "../supabase/functions/_shared/link-copy.ts";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const html = (state, value = "") => renderToStaticMarkup(createElement(LinkBoxView, { state, value, onChange: () => {} }));
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const tag = (h, label) => (h.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`)) ?? h.match(new RegExp(`<button[^>]*>(?=[^<]*<span[^>]*></span></button>)`)) ?? [""])[0];
const isOff = (h, label) => /disabled=""/.test(tag(h, label));
const PREVIEW = { url: "https://en.wikipedia.org/wiki/Impact_assessment", title: "Impact assessment - Wikipedia", host: "en.wikipedia.org", kind: "web page", image: null, words: 1240 };

test("idle: the row has the link tile, an empty field named and placeheld, and a round submit that is OFF until there is something to check", () => {
  const h = html({ s: "idle" });
  assert.match(h, /aria-label="Link to a web page"/);
  assert.match(h, /placeholder="Paste a link"/);
  assert.equal(isOff(h, "Check this link"), true);
  assert.ok(!/Add as source|Try again|alert|status/.test(h), "nothing else is drawn before there is something to say");
  assert.equal(isOff(html({ s: "idle" }, "https://example.com/x"), "Check this link"), false);
});

test("checking: a status line, the field and the arrow off, nothing fetched twice", () => {
  const h = html({ s: "checking", url: "https://example.com" }, "https://example.com");
  assert.ok(text(h).includes("Looking at this page…"));
  assert.match(h, /<input[^>]*disabled=""/);
  assert.equal(isOff(h, "Check this link"), true);
  assert.match(h, /role="status"/);
});

test("preview: the title, the host, a MEASURED length and the declared kind, with Add as source and a way to clear it", () => {
  const h = html({ s: "preview", url: PREVIEW.url, preview: PREVIEW }, PREVIEW.url);
  assert.ok(text(h).includes("Impact assessment - Wikipedia"));
  assert.ok(text(h).includes("en.wikipedia.org · 1,240 words · web page"));
  assert.ok(text(h).includes("Add as source"));
  assert.match(h, /aria-label="Clear this link"/);
  assert.equal(linkMeta({ ...PREVIEW, kind: "article", words: 1 }), "en.wikipedia.org · 1 word · article");
});

test("Add as source is the DARK primary button, never orange: New source is the one orange button (7 Oct, and Sam's 14 Nov ruling)", () => {
  const h = html({ s: "preview", url: PREVIEW.url, preview: PREVIEW });
  assert.match(h, /<button[^>]*class="[^"]*bg-bg-strong-950 text-text-white-0[^"]*"[^>]*>Add as source/);
  assert.ok(!/bg-fill-primary/.test(h));
  const f = html({ s: "failed", url: "x", reason: "unreachable" });
  assert.match(f, /bg-bg-strong-950[^"]*"[^>]*>Try again/);
  assert.ok(!/bg-fill-primary/.test(f));
});

test("a picture the page declares is shown with NO referrer; without one (or if it fails) the link glyph is", () => {
  const withImage = html({ s: "preview", url: PREVIEW.url, preview: { ...PREVIEW, image: "https://i.example.org/a.jpg" } });
  assert.match(withImage, /<img[^>]*src="https:\/\/i\.example\.org\/a\.jpg"[^>]*referrerPolicy="no-referrer"|<img[^>]*referrerpolicy="no-referrer"/i);
  assert.ok(!/<img/.test(html({ s: "preview", url: PREVIEW.url, preview: PREVIEW })));
});

test("adding: the row is read in the background, and the buttons give way to one status line", () => {
  const h = html({ s: "adding", url: PREVIEW.url, preview: PREVIEW });
  assert.ok(text(h).includes("Reading this page…"));
  assert.ok(!/Add as source/.test(h));
});

test("every reason a link cannot be added has its own title and body, in the failure card, with Try again; Sam's title is verbatim", () => {
  const seen = new Set();
  for (const reason of ["unreachable", "not_public", "unreadable", "too_little", "invalid", "service"]) {
    const h = html({ s: "failed", url: "x", reason });
    const c = failureCopy(reason);
    assert.ok(text(h).includes(c.title), reason);
    assert.ok(text(h).includes(c.body), reason);
    assert.ok(text(h).includes("Try again"));
    assert.match(h, /role="alert"/);
    assert.match(h, /text-state-error-text/, "the body is the text-weight red, not the frame's #fb3748 (3.35:1)");
    seen.add(c.body);
  }
  assert.equal(seen.size, 6, "no two reasons share a body");
  assert.equal(LINK_REASON_COPY.unreachable.title, "Couldn't reach this link");
});

test("the words never say pages, pasted or YouTube, and never blame the reader", () => {
  const all = Object.values(LINK_REASON_COPY).flatMap((c) => [c.title, c.body]).concat([LINK_COPY.service.title, LINK_COPY.service.body, LINK_COPY.tabLine, LINK_COPY.tabHeading]).join(" | ");
  assert.ok(!/\bpages?\b(?! that| or)/i.test(all.replace(/web pages?|this page|The page|a page|a web page/gi, "")), all);
  assert.ok(!/youtube|pasted|your fault|you (should|must|did)/i.test(all));
  assert.match(LINK_REASON_COPY.too_little.body, /mostly video or pictures/);
});

test("a failed add reads the stored code back into its reason; anything else is a plain failure of the check", () => {
  for (const r of ["invalid", "not_public", "unreachable", "unreadable", "too_little"]) assert.equal(reasonFromErrorCode(`link_${r}`), r);
  for (const c of [null, undefined, "", "extract_failed", "link_other", "link_"]) assert.equal(reasonFromErrorCode(c), "service");
});

test("the fourth New source tab is Link, and the disabled panel names it", () => {
  const h = renderToStaticMarkup(createElement(UploadTabs, { value: "link" }));
  assert.match(h, /aria-selected="true"[^>]*class="[^"]*text-orange-600[^>]*>(?:<span[^>]*><\/span>)?<span[^>]*>Link</);
  assert.ok(text(renderToStaticMarkup(createElement(UploadPanel, { tab: "link" }))).startsWith("Link"));
});

test("Home carries the live row in place of the dead one, and the tab carries the same component", () => {
  assert.match(read("app/(app)/home/page.tsx"), /<LinkBox \/>/);
  const du = read("components/DocumentUpload.tsx");
  assert.match(du, /if \(tab === "link"\) \{[\s\S]*?\{chrome\}[\s\S]*?<LinkBox \/>/);
  assert.match(read("app/(app)/upload/page.tsx"), /tab === "link"/);
});

test("the server actions: preview refuses a bad address before any call, an add makes a LINK source with parts, and nothing but the function fetches", () => {
  const a = read("app/(app)/actions.ts");
  const pre = a.slice(a.indexOf("export async function previewLink"), a.indexOf("export type LinkTicket"));
  assert.match(pre, /parseLinkUrl\(url\)/);
  assert.match(pre, /if \(!parsed\.ok\) return \{ ok: false, reason: parsed\.reason \}/);
  assert.match(pre, /invoke\("ingest-link", \{ body: \{ action: "preview"/);
  const add = a.slice(a.indexOf("export async function createLinkSource"), a.indexOf("export async function startLinkIngest"));
  assert.match(add, /kind: "link",\s+has_parts: true,/);
  assert.match(add, /source_url: parsed\.url\.href/);
  assert.ok(!/\bfetch\(/.test(a.slice(a.indexOf("export async function previewLink"), a.indexOf("export async function startTranscription"))), "the Next server never fetches a user's address itself");
});

/* ------------------------------------------------------------- the stateful box's decisions, with plain values */
import { afterTyping, canSubmit, isBusy, onSourceRow, shouldWatch } from "../lib/link-box.ts";

test("the arrow works only with something typed and nothing under way, so a second press cannot start a second fetch", () => {
  assert.equal(canSubmit({ s: "idle" }, ""), false);
  assert.equal(canSubmit({ s: "idle" }, "   "), false);
  assert.equal(canSubmit({ s: "idle" }, "https://example.com"), true);
  assert.equal(canSubmit({ s: "failed", url: "x", reason: "unreachable" }, "https://example.com"), true, "Try again after a refusal");
  assert.equal(canSubmit({ s: "preview", url: "x", preview: PREVIEW }, "https://example.com"), true);
  assert.equal(canSubmit({ s: "checking", url: "x" }, "https://example.com"), false);
  assert.equal(canSubmit({ s: "adding", url: "x", preview: PREVIEW }, "https://example.com"), false);
  assert.deepEqual(["idle", "checking", "adding"].map((s) => isBusy({ s, url: "x", preview: PREVIEW })), [false, true, true]);
});

test("typing after a result starts over, and typing in a box with no result changes nothing", () => {
  assert.deepEqual(afterTyping({ s: "preview", url: "x", preview: PREVIEW }), { s: "idle" });
  assert.deepEqual(afterTyping({ s: "failed", url: "x", reason: "too_little" }), { s: "idle" });
  const idle = { s: "idle" };
  assert.equal(afterTyping(idle), idle);
  const checking = { s: "checking", url: "x" };
  assert.equal(afterTyping(checking), checking, "a check under way is not cancelled by a keystroke (the field is off anyway)");
});

test("the source row is watched only while a page is being added AND the row exists", () => {
  const adding = { s: "adding", url: "x", preview: PREVIEW };
  assert.equal(shouldWatch(adding, "abc"), true);
  assert.equal(shouldWatch(adding, null), false);
  assert.equal(shouldWatch({ s: "preview", url: "x", preview: PREVIEW }, "abc"), false);
  assert.equal(shouldWatch({ s: "idle" }, "abc"), false);
});

test("a change to the source row: ready takes the reader to the source, failed says why, anything else waits", () => {
  assert.deepEqual(onSourceRow({ status: "ready", error_code: null }, "abc"), { go: "/sources/abc" });
  assert.equal(onSourceRow({ status: "ready", error_code: null }, null), null, "no row id, nowhere to go");
  assert.deepEqual(onSourceRow({ status: "failed", error_code: "link_too_little" }, "abc"), { fail: "too_little" });
  assert.deepEqual(onSourceRow({ status: "failed", error_code: "extract_failed" }, "abc"), { fail: "service" });
  assert.equal(onSourceRow({ status: "processing", error_code: null }, "abc"), null);
  assert.equal(onSourceRow({ status: "pending", error_code: null }, "abc"), null);
});

test("the stored code is read exactly: a prefix, a suffix or another case is not a reason", () => {
  for (const c of ["xlink_unreachable", "link_unreachable_x", "LINK_UNREACHABLE", "link_unreachable ", " link_unreachable"]) assert.equal(reasonFromErrorCode(c), "service", c);
});

test("the component USES those decisions (source pins): submit is guarded, typing resets, the row is watched by shouldWatch, and ready takes the reader there", () => {
  const src = read("components/LinkBox.tsx");
  assert.match(src, /if \(canSubmit\(state, value\)\) onSubmit\?\.\(\);/);
  assert.match(src, /setState\(afterTyping\(state\)\);/);
  assert.match(src, /enabled: shouldWatch\(state, sourceId\),/);
  assert.match(src, /const outcome = onSourceRow\(row, sourceId\);\s+if \(outcome && "go" in outcome\) router\.push\(outcome\.go\);/);
  assert.match(src, /if \(outcome && "fail" in outcome\)/);
  assert.match(src, /start: async \(\) => \{\s+if \(!sourceId\) return;\s+const started = await startLinkIngest\(sourceId\);/);
});

// --- 22 Nov 2026: a row that is gone and a session that ended are not "something went wrong on our side" ---

test("what the box says for each way it can no longer read the row: the original failure for a failed read, a truer one for the rest", () => {
  assert.equal(failureFromLost("unreachable"), "service");
  assert.equal(failureFromLost("gone"), "gone");
  assert.equal(failureFromLost("session"), "session");
  assert.deepEqual(failureCopy("gone"), { title: "This link isn't here any more.", body: "" });
  assert.deepEqual(failureCopy("session"), { title: "You've been signed out.", body: "" });
  assert.deepEqual(failureCopy("service"), LINK_COPY.service, "the original is untouched");
});

test("a gone link says so and still offers Try again (start over); a signed-out one offers Sign in again instead; neither draws an empty line under the title", () => {
  const gone = html({ s: "failed", url: "x", reason: "gone" });
  assert.ok(text(gone).includes("This link isn't here any more."));
  assert.ok(text(gone).includes("Try again"));
  assert.doesNotMatch(gone, /text-state-error-text/, "no body paragraph when there is no body");
  const session = html({ s: "failed", url: "x", reason: "session" });
  assert.ok(text(session).includes("You've been signed out."));
  assert.ok(text(session).includes("Sign in again"));
  assert.ok(!text(session).includes("Try again"));
  assert.doesNotMatch(session, /text-state-error-text/);
  // The other failures still draw their body.
  assert.match(html({ s: "failed", url: "x", reason: "service" }), /text-state-error-text/);
});

test("pressing Sign in again goes to the sign-in screen with this page; the watcher's error becomes the box's reason", () => {
  const src = read("components/LinkBox.tsx");
  assert.match(src, /onClick=\{reason === "session" \? \(\) => window\.location\.assign\(signInAgainHref\(window\.location\.pathname\)\) : onRetry\}/);
  assert.match(src, /reason: failureFromLost\(lostFromError\(error\)\)/);
});

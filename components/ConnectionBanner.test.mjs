/**
 * The offline banner, the app shell it lives in, and the two 404s (21 Nov 2026).
 *
 * The banner is built from the frame "Offline — dashboard banner" (light 5624:8194, dark 5644:12408), nothing invented. The
 * connection logic is in lib/connection-state.test.mjs; this is what a person sees and where it sits.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectionBanner, ConnectionBannerView, OFFLINE_COPY, OfflinePill } from "./ConnectionBanner.tsx";
import { ApplyRememberedTheme } from "./ApplyRememberedTheme.tsx";
import { NOT_FOUND_COPY, NotFoundContent } from "./NotFoundContent.tsx";
import RootNotFound from "../app/not-found.tsx";
import AppNotFound from "../app/(app)/not-found.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const banner = read("./ConnectionBanner.tsx");
const bannerCode = banner.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const shell = read("./AppShell.tsx");
const layout = read("../app/(app)/layout.tsx");
const apos = (s) => s.replace(/&#x27;/g, "'");

// --- the banner, against the frame ----------------------------------------------------------------------------------

test("the words are Sam's of 22 Nov 2026, verbatim, and no longer promise anything the product does not do", () => {
  // CHANGED ON PURPOSE (22 Nov 2026): the frame's sentence promised syncing and keeping everything, which an upload cut mid-transfer and an
  // unsaved recording contradict. Sam replaced it and updates Figma himself.
  assert.equal(OFFLINE_COPY, "You're offline. Keep this tab open — anything still running will wait for your connection.");
  assert.match(apos(renderToStaticMarkup(createElement(OfflinePill))), /You're offline\. Keep this tab open — anything still running will wait for your connection\./);
  assert.doesNotMatch(OFFLINE_COPY, /keeps everything|syncs/);
});

test("the pill is the frame's: radius 999, the ink token as the ground, white-0 text, Onest Medium 14/20, 11/18/11/16, a 10px gap, an 8px error dot, the shadow", () => {
  const html = renderToStaticMarkup(createElement(OfflinePill));
  assert.match(html, /rounded-full bg-text-strong-950/, "radius 999 on the PILL (the dot is round too, so a bare rounded-full proves nothing)");
  assert.match(html, /bg-text-strong-950/, "the frame binds text/strong-950 as the fill");
  assert.match(html, /text-text-white-0/);
  assert.match(html, /text-onest-medium-xs/, "Onest Medium 14/20 is the ramp's onest-medium-xs");
  assert.match(html, /py-\[11px\]/);
  assert.match(html, /pr-\[18px\]/);
  assert.match(html, /pl-4/);
  assert.match(html, /gap-2\.5/, "10px");
  assert.match(html, /size-2 shrink-0 rounded-full bg-state-error-base/, "the 8px state/error/base dot");
  assert.match(html, /shadow-\[0_8px_24px_-8px_rgba\(0,0,0,0\.18\)\]/, "0 8 24 -8 at 18% black");
  assert.doesNotMatch(html, /#[0-9a-fA-F]{3,6}/, "no hex");
});

test("it cannot be dismissed: there is no button, no close, no handler", () => {
  const html = renderToStaticMarkup(createElement(OfflinePill));
  assert.doesNotMatch(html, /<button|onClick|aria-label="(Close|Dismiss)/i);
  assert.doesNotMatch(bannerCode, /onClick|dismiss|Dismiss|setDismissed|localStorage|sessionStorage/);
});

test("online, it renders no pill and no space: only the live region that is always in the tree", () => {
  for (const el of [createElement(ConnectionBanner), createElement(ConnectionBannerView, { offline: false })]) {
    const html = renderToStaticMarkup(el);
    assert.match(html, /<div role="status" class="sr-only"><\/div>/);
    assert.doesNotMatch(html, /You&#x27;re offline|bg-text-strong-950|rounded-full/);
  }
  const html = renderToStaticMarkup(createElement(ConnectionBanner));
  assert.match(html, /<div role="status" class="sr-only"><\/div>/, "present and empty, so the region exists before it has anything to say");
  assert.doesNotMatch(html, /You&#x27;re offline|bg-text-strong-950|rounded-full/);
});

test("one element, two places: the top of the content below xl, the bottom from xl, by `order`", () => {
  assert.match(banner, /className="order-first flex justify-center px-2 pt-2 lg:pt-0 xl:order-last xl:px-0"/);
  assert.equal([...banner.matchAll(/<OfflinePill/g)].length, 1, "one banner, never two copies");
  assert.equal([...banner.matchAll(/role="status"/g)].length, 1, "one live region");
});

test("the pill is hidden from assistive tech; the live region says it once", () => {
  assert.match(banner, /aria-hidden="true" className="order-first/);
});

test("it publishes its height for fixed elements measured from the top, and withdraws it when it goes", () => {
  assert.match(banner, /getBoundingClientRect\(\)\.height \+ GAP_PX/);
  assert.match(banner, /const GAP_PX = 8;/);
  assert.match(banner, /new ResizeObserver\(publish\)/);
  assert.match(banner, /return \(\) => \{\s*observer\.disconnect\(\);\s*root\.style\.removeProperty\(BANNER_OFFSET_VAR\);/);
});

// --- the shell ------------------------------------------------------------------------------------------------------

test("the shell: the outer box, the sidebar slot and the PAGE'S OWN BOX are the layout's old classes, unchanged", () => {
  assert.match(shell, /className="flex h-dvh flex-col overflow-hidden bg-bg-soft-200 lg:flex-row lg:gap-2 lg:p-2 lg:py-3"/);
  assert.match(shell, /<div className="hidden lg:block">\s*<Sidebar/);
  // The old slot was `flex min-h-0 min-w-0 flex-1 gap-2 px-2 pb-2 lg:p-0`; it is now the inner box, the same string.
  assert.match(shell, /<div className="flex min-h-0 min-w-0 flex-1 gap-2 px-2 pb-2 lg:p-0">\{children\}<\/div>/);
});

test("the shell: the banner is a ROW after the page inside a new column, never an overlay", () => {
  assert.match(shell, /<div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">\s*<div className="flex min-h-0 min-w-0 flex-1 gap-2 px-2 pb-2 lg:p-0">\{children\}<\/div>\s*<ConnectionBanner \/>\s*<\/div>/);
  assert.doesNotMatch(bannerCode, /\bfixed\b|\babsolute\b/, "nothing floats over the page");
});

test("the layout hands its data to the shell and holds no markup of its own", () => {
  assert.match(layout, /import \{ AppShell \} from "@\/components\/AppShell"/);
  assert.match(layout, /<AppShell user=\{account\} recent=\{recent \?\? \[\]\} onSignOut=\{signOut\}>\s*\{children\}\s*<\/AppShell>/);
  assert.doesNotMatch(layout, /MobileNav|Sidebar|h-dvh/);
});

// --- the two 404s share one source ----------------------------------------------------------------------------------

test("the 404 wording is Sam's, in ONE place, and both 404s render it", () => {
  assert.deepEqual(NOT_FOUND_COPY, { title: "That page isn't here", body: "It may have moved, or the link may be wrong.", action: "Go to Home" });
  for (const [name, el] of [["root", RootNotFound], ["app", AppNotFound]]) {
    const html = apos(renderToStaticMarkup(createElement(el)));
    assert.ok(html.includes(NOT_FOUND_COPY.title), `${name} shows the title`);
    assert.ok(html.includes(NOT_FOUND_COPY.body), `${name} shows the body`);
    assert.ok(html.includes(NOT_FOUND_COPY.action), `${name} shows the action`);
  }
  // Neither file carries the words: change NOT_FOUND_COPY and both change.
  for (const f of ["../app/not-found.tsx", "../app/(app)/not-found.tsx"]) {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(src, /That page isn't here|may have moved|Go to Home/, f);
    assert.match(src, /import \{ NotFoundContent \} from "@\/components\/NotFoundContent"/, f);
  }
});

test("the root 404 is exactly what it was: the same frame around the same content", () => {
  const html = renderToStaticMarkup(createElement(RootNotFound));
  assert.ok(
    html.startsWith(
      '<main class="flex min-h-dvh flex-col p-2"><div class="flex min-h-0 flex-1 flex-col items-center justify-center rounded-18 bg-bg-white-0 px-4 py-16"><div class="flex w-full max-w-120 flex-col items-start gap-4">',
    ),
    "frame and content box are the old markup, byte for byte",
  );
  assert.equal(html, `<main class="flex min-h-dvh flex-col p-2"><div class="flex min-h-0 flex-1 flex-col items-center justify-center rounded-18 bg-bg-white-0 px-4 py-16">${renderToStaticMarkup(createElement(NotFoundContent))}</div></main>`);
});

test("the in-app 404 is a panel for the (app) layout's content slot (so the sidebar stays), not a full page", () => {
  const html = renderToStaticMarkup(createElement(AppNotFound));
  assert.ok(html.startsWith('<div class="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-18 bg-bg-white-0 px-4 py-16">'));
  assert.doesNotMatch(html, /min-h-dvh|<main/, "no page-sized frame: it fills the slot the layout gives it");
});

test("both 404s apply the remembered theme themselves, because a notFound() thrown by a page is client-rendered where the inline script never runs", () => {
  const app = read("../app/(app)/not-found.tsx");
  assert.match(app, /<ApplyRememberedTheme \/>/);
  // CHANGED ON PURPOSE (22 Nov 2026): the root 404 used to be left alone; Sam asked for the same call there (a page-thrown notFound() that
  // falls to it came out light in dark mode). It renders nothing, so the root 404's markup test below is unedited.
  const root = read("../app/not-found.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(root, /import \{ ApplyRememberedTheme \} from "@\/components\/ApplyRememberedTheme";/);
  assert.match(root, /<main className="flex min-h-dvh flex-col p-2">\s*<ApplyRememberedTheme \/>/);
  const c = read("./ApplyRememberedTheme.tsx");
  assert.match(c, /useLayoutEffect\(\(\) => \{\s*applyTheme\(getTheme\(\)\);\s*\}, \[\]\);/, "a layout effect: before the first paint, so no flash");
  assert.match(c, /return null;/);
  assert.equal(renderToStaticMarkup(createElement(ApplyRememberedTheme)), "", "it adds nothing to the markup");
});

test("OFFLINE, the view renders the pill in its row AND says it once in the live region (the connected banner always starts online on the server)", () => {
  const html = renderToStaticMarkup(createElement(ConnectionBannerView, { offline: true }));
  assert.match(apos(html), /<div role="status" class="sr-only">You're offline\. Keep this tab open — anything still running will wait for your connection\.<\/div>/, "the live region carries the copy");
  assert.match(html, /<div aria-hidden="true" class="order-first flex justify-center px-2 pt-2 lg:pt-0 xl:order-last xl:px-0">/, "the pill's row is hidden from assistive tech and placed by order");
  assert.match(html, /<div class="flex max-w-full items-center gap-2\.5 rounded-full bg-text-strong-950 /, "the pill itself: round, on the ink token");
  assert.equal([...apos(html).matchAll(/You're offline/g)].length, 2, "once for the live region, once for the pill, never a third copy");
  assert.equal(html, renderToStaticMarkup(createElement(ConnectionBannerView, { offline: true })), "deterministic");
});

test("the connected banner is only a reader of the connection: it hands it to the view and renders nothing of its own", () => {
  assert.match(banner, /return <ConnectionBannerView offline=\{offline\} \/>;/);
});

test("the offset variable is withdrawn when the banner is not showing, not only when it goes away", () => {
  assert.match(bannerCode, /if \(!offline \|\| !el\) \{\s*root\.style\.removeProperty\(BANNER_OFFSET_VAR\);\s*return;\s*\}/);
});

test("the layout returns the shell and nothing around it", () => {
  assert.match(layout, /return \(\s*<AppShell /);
  assert.match(layout, /<\/AppShell>\s*\);\s*\}\s*$/);
});

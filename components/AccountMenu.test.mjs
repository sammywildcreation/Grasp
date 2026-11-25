/**
 * The account menu (25 Nov 2026): the door into Settings and the ONE place that signs out.
 * Pinned: three things only (name and email, Settings, Sign out), none of the frame's dropped items, sign out is not also the row, the
 * menu closes the ways it must, and it works under a finger.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountMenuView, ACCOUNT_MENU_COPY } from "./AccountMenu.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const src = read("./AccountMenu.tsx");
const sidebar = read("./Sidebar.tsx");
const USER = { name: "Samuel Balogun", email: "sam@gmail.com" };
const view = (open, extra = {}) => renderToStaticMarkup(createElement(AccountMenuView, { user: USER, initials: "SB", open, ...extra }));

test("closed: only the row, as a menu button that is not in a form", () => {
  const html = view(false);
  assert.doesNotMatch(html, /role="menu"/);
  assert.match(html, /<button type="button"[^>]*data-account-trigger[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/s);
  assert.match(html, /aria-label="Samuel Balogun — account menu"/);
  assert.doesNotMatch(html, /<form/);
  assert.doesNotMatch(html, /Sign out|Settings/);
});

test("open: the name and email, Settings (a link to /settings) and Sign out (a submit button in a form), and nothing else", () => {
  const html = view(true);
  assert.match(html, /role="menu"[^>]*aria-label="Account menu"/);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, />Samuel Balogun<\/span><span[^>]*>sam@gmail\.com</);
  const items = [...html.matchAll(/<(a|button)[^>]*role="menuitem"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(items, [["a", "Settings"], ["button", "Sign out"]]);
  assert.match(html, /<a [^>]*role="menuitem"[^>]*href="\/settings"|<a [^>]*href="\/settings"[^>]*role="menuitem"/);
  assert.match(html, /<form role="none"><button type="submit" role="menuitem"/);
  assert.equal((html.match(/<hr/g) ?? []).length, 2);
});

test("Sign out is wired to the server action it is given", () => {
  const html = view(true, { onSignOut: async () => {} });
  assert.match(html, /<form [^>]*action="[^"]+"[^>]*role="none"|<form role="none"[^>]*action="[^"]+"/);
  assert.doesNotMatch(view(true), /<form [^>]*action=/);
});

test("the three the frame draws and Sam dropped are gone, in the markup and in the source", () => {
  const html = view(true);
  for (const re of [/Keyboard shortcuts/i, /Help and feedback/i, /Appearance/i, /\bshortcut/i, /feedback/i]) {
    assert.doesNotMatch(html, re);
    assert.doesNotMatch(src.replace(/\/\*\*[\s\S]*?\*\//, ""), re);
  }
});

test("Sign out is inside the menu and NOWHERE ELSE: the sidebar row no longer signs out", () => {
  const code = sidebar.replace(/\/\*[\s\S]*?\*\//g, ""); // the comments may say it; the markup may not
  assert.doesNotMatch(code, /<form/);
  assert.doesNotMatch(code, /Sign out|sign out/);
  for (const re of [/Keyboard shortcuts/i, /Help and feedback/i, /Appearance/i]) assert.doesNotMatch(code, re);
  assert.match(sidebar, /<AccountMenu user=\{user\} initials=\{initials\} onSignOut=\{onSignOut\} \/>/);
  // no other component under components/ or app/ renders a "Sign out" control (the style guide is a gallery of these)
  const offenders = [];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = `${dir}${e.name}`;
    if (e.isDirectory()) walk(`${p}/`);
    else if (/\.tsx$/.test(e.name) && !p.includes("styleguide") && /(>|")Sign out(<|")/.test(read(p))) offenders.push(p);
  } };
  walk("../components/"); walk("../app/");
  assert.deepEqual(offenders, ["../components/AccountMenu.tsx"].map((p) => p));
});

test("the words and the colours", () => {
  assert.deepEqual(ACCOUNT_MENU_COPY, { settings: "Settings", signOut: "Sign out", menuName: "Account menu" });
  const html = view(true);
  assert.match(html, /text-state-error-text/); // Sign out: the text-weight red, not state/error/base (3.35:1)
  assert.doesNotMatch(html, /text-state-error-base/);
  assert.match(html, /text-text-sub-600">sam@gmail\.com/); // the email: not soft-400 (2.63:1)
  assert.doesNotMatch(html, /soft-400/);
  assert.match(html, /rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-2 shadow-\[0_14px_34px_rgba\(0,0,0,0\.16\)\]/);
});

test("it opens above the row, the row's width, over what is there", () => {
  assert.match(view(true), /class="absolute inset-x-0 bottom-full z-20 mb-2 /);
});

test("by touch: items are 44px below lg and the frame's 37px from lg", () => {
  assert.match(view(true), /h-11 w-full[^"]*lg:h-\[37px\]/);
});

test("it closes on Escape (and only the menu: the drawer's own Escape never hears it), on an outside press, on a route change", () => {
  assert.match(src, /document\.addEventListener\("keydown", onKey, true\)/);
  assert.match(src, /document\.removeEventListener\("keydown", onKey, true\)/);
  assert.match(src, /e\.key === "Escape"[\s\S]*?e\.stopPropagation\(\);/);
  assert.match(src, /document\.addEventListener\("pointerdown", onPointer\)/); // pointerdown: a finger and a mouse alike
  assert.doesNotMatch(src, /"mousedown"|"click", onPointer/);
  assert.match(src, /root\.current && !root\.current\.contains\(e\.target as Node\)/);
  assert.match(src, /const open = openedAt === pathname;/); // the route it was opened on
  assert.equal((src.match(/usePathname\(\)/g) ?? []).length, 1);
});

test("focus goes to the first item on open and back to the row on Escape; arrows, Home and End move", () => {
  assert.match(src, /items\(\)\[0\]\?\.focus\(\);/);
  assert.match(src, /e\.key === "Escape"[\s\S]*?\[data-account-trigger\]"\)\?\.focus\(\)[\s\S]*?return;/);
  assert.match(src, /\["ArrowDown", "ArrowUp", "Home", "End"\]\.includes\(e\.key\)/);
  assert.match(src, /\(at \+ 1\) % list\.length/);
  assert.match(src, /\(at - 1 \+ list\.length\) % list\.length/);
});

test("choosing Settings closes the menu; the row toggles it", () => {
  const html = view(true, { onChoose() {}, onToggle() {} });
  assert.match(html, /role="menuitem"/);
  assert.match(src, /onChoose=\{\(\) => close\(\)\}/);
  assert.match(src, /onToggle=\{\(\) => \(open \? close\(\) : setOpenedAt\(pathname\)\)\}/);
});

test("Settings is a real section: General is built, so the link leads somewhere", async () => {
  const { SETTINGS_SECTIONS } = await import("../lib/settings.ts");
  assert.equal(SETTINGS_SECTIONS.find((s) => s.id === "general").built, true);
  assert.equal(SETTINGS_SECTIONS.filter((s) => s.built).length, 1);
});

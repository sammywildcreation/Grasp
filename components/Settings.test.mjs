/**
 * Settings, slice one (25 Nov 2026): the route, the shell and Theme.
 *
 * What is pinned and why:
 * - THEME HAS ONE SOURCE OF TRUTH. The sidebar's switch and the Settings cards both go through `useTheme`, which is a window onto the
 *   one store; neither touches `lib/theme.ts` directly. Two places that each held an answer is the thing the brief forbade.
 * - THE THEME APPLIES AT ONCE, so General Settings has no Save and no Discard, and none of the unbuilt regional settings is drawn.
 * - THE NAV IS THREE ITEMS and the phone has a list with a back control, not a tab row.
 * - THE PICTURES NEVER INVERT (the frame's do, in dark).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeOptionsView, THEME_CARDS } from "./ThemeOptions.tsx";
import { GeneralSettings } from "./GeneralSettings.tsx";
import { SettingsChromeView } from "./SettingsChrome.tsx";
import { SettingsList } from "./SettingsList.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const themeOptions = read("./ThemeOptions.tsx");
const themeSwitch = read("./ThemeSwitch.tsx");
const useTheme = read("../lib/use-theme.ts");
const chromeSrc = read("./SettingsChrome.tsx");
const mobileNav = read("./MobileNav.tsx");
const sidebar = read("./Sidebar.tsx");

const options = (value) => renderToStaticMarkup(createElement(ThemeOptionsView, { value, onChange: () => {} }));
const checkedCount = (html) => (html.match(/<input[^>]*checked=""/g) ?? []).length;
const chrome = (pathname, children = null) => renderToStaticMarkup(createElement(SettingsChromeView, { pathname }, children));

test("three cards, in the frame's order and words", () => {
  assert.deepEqual(THEME_CARDS.map((c) => [c.value, c.label]), [["light", "Light mode"], ["dark", "Dark mode"], ["system", "System Preference"]]);
  const html = options("light");
  for (const c of THEME_CARDS) assert.match(html, new RegExp(c.label));
  assert.equal((html.match(/type="radio"/g) ?? []).length, 3);
  assert.match(html, /<legend class="sr-only">Theme<\/legend>/);
});

test("exactly the chosen card is checked; before hydration nothing is", () => {
  for (const v of ["light", "dark", "system"]) {
    const html = options(v);
    assert.equal(checkedCount(html), 1, v);
    assert.match(html, new RegExp(`data-theme-card="${v}"[\\s\\S]*?<input[^>]*checked=""[^>]*value="${v}"`));
  }
  assert.equal(checkedCount(options(null)), 0);
});

test("the three radios are one group (one name), so the keyboard moves between them", () => {
  const names = new Set([...options("dark").matchAll(/<input[^>]*name="([^"]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...names], ["theme"]);
});

test("the selected row is orange with dark ink that does not invert; the others are plain", () => {
  const html = options("dark");
  const rows = [...html.matchAll(/<span class="flex items-center gap-2\.5 border-t[^"]*"/g)].map((m) => m[0]);
  assert.equal(rows.length, 3);
  assert.match(rows[1], /bg-orange-50 text-text-on-primary/);
  assert.doesNotMatch(rows[0], /orange/);
  assert.doesNotMatch(rows[2], /orange/);
  // selected border is orange on the card and on the row
  assert.match(html, /data-theme-card="dark"[^>]*border-orange-500/);
});

test("THE PICTURES NEVER INVERT: each is drawn in a light-scoped wrapper from the tokens that are light and dark in that scope", () => {
  const thumbs = options("light").match(/<span aria-hidden="true" class="light relative block h-\[95px\] w-\[152px\][^"]*"/g) ?? [];
  assert.equal(thumbs.length, 3);
  assert.match(themeOptions, /dark \? "bg-bg-strong-950" : "bg-bg-white-0"/);
  assert.match(themeOptions, /dark \? "bg-bg-surface-800" : "bg-bg-weak-50"/);
  // System is the light window with the right half of the dark one over it
  assert.match(themeOptions, /clip-path:inset\(0_0_0_50%\)/);
});

test("ONE SOURCE OF TRUTH: both controls go through useTheme and neither touches the store directly", () => {
  for (const [name, src] of [["ThemeOptions", themeOptions], ["ThemeSwitch", themeSwitch]]) {
    assert.match(src, /useTheme\(\)/, name);
    assert.doesNotMatch(src, /from "@\/lib\/theme"[^;]*\b(setTheme|getTheme|subscribeToTheme|applyTheme)\b/, name);
    assert.doesNotMatch(src, /localStorage/, name);
  }
  assert.match(useTheme, /useSyncExternalStore\(subscribeToTheme, getTheme, getServerTheme\)/);
  // there is exactly one store module and one hook: nothing else in components/ reads the stored choice
  assert.doesNotMatch(read("./GeneralSettings.tsx"), /localStorage|grasp-theme/);
});

test("System keeps following the OS from the shared hook, only while System is the choice", () => {
  assert.match(useTheme, /if \(theme !== "system"\) return;/);
  assert.match(useTheme, /addEventListener\("change", follow\)/);
  assert.match(useTheme, /removeEventListener\("change", follow\)/);
  assert.doesNotMatch(themeSwitch, /matchMedia/); // moved, not copied
});

test("General Settings is Theme only: no Save, no Discard, no regional settings, nothing greyed out", () => {
  const html = renderToStaticMarkup(createElement(GeneralSettings));
  assert.match(html, /General Settings/);
  assert.match(html, /Theme Options/);
  assert.match(html, /Pick theme to personalize experience\./);
  assert.doesNotMatch(html, /Save Changes|Discard|Regional|Language|Timezone|Time Format|Date Format|disabled|aria-disabled/);
  assert.doesNotMatch(read("./GeneralSettings.tsx"), /<button|type="submit"|<form/);
});

test("the nav is three items, all links now (slice three); no Notifications or Subscription", () => {
  const html = chrome("/settings/general");
  const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
  assert.match(nav, /Profile Settings[\s\S]*General Settings[\s\S]*Privacy &amp; Security/);
  assert.equal((nav.match(/<a /g) ?? []).length, 3); // Profile, General and Privacy & Security are links (slices two, one and three)
  assert.equal((nav.match(/aria-disabled="true"/g) ?? []).length, 0);
  assert.match(nav, /<a [^>]*href="\/settings\/privacy"/);
  assert.match(nav, /<a [^>]*href="\/settings\/general"[^>]*aria-current="page"/);
  assert.doesNotMatch(html, /Notifications|Subscription/);
  assert.doesNotMatch(nav, /Not available yet/, "nothing is unbuilt any more");
  assert.match(nav, /class="hidden shrink-0 [^"]*lg:flex"/); // desktop only
});

test("on /settings General is the current tab (a desktop shows it there)", () => {
  assert.match(chrome("/settings"), /<a [^>]*href="\/settings\/general"[^>]*aria-current="page"/);
});

test("the page header is the frame's, and on a phone it heads the list only", () => {
  const index = chrome("/settings");
  assert.match(index, /<h1[^>]*>Settings Page<\/h1>/);
  assert.match(index, /Manage your preferences and configure various options\./);
  assert.match(index, /<header class="[^"]*\bflex\b[^"]*"/);
  assert.doesNotMatch(index.slice(0, index.indexOf("<nav")), /hidden lg:flex/);
  const section = chrome("/settings/general");
  assert.match(section.slice(0, section.indexOf("<nav")), /hidden lg:flex/);
});

test("a phone section has a back control to the list; the list itself has none", () => {
  const section = chrome("/settings/general");
  assert.match(section, /<a [^>]*href="\/settings"[^>]*lg:hidden[^>]*>[\s\S]*?Settings<\/a>/);
  assert.match(section, /mask-image:url\(\/icons\/arrow-left\.svg\)/);
  assert.doesNotMatch(chrome("/settings"), /<a [^>]*href="\/settings"/);
});

test("the phone list: three rows, all open (slice three built Privacy & Security), none says it is not available", () => {
  const html = renderToStaticMarkup(createElement(SettingsList));
  assert.equal((html.match(/<li/g) ?? []).length, 3);
  assert.equal((html.match(/<a /g) ?? []).length, 3);
  assert.match(html, /<a [^>]*href="\/settings\/privacy"/);
  assert.match(html, /<a [^>]*href="\/settings\/general"/);
  assert.match(html, /<a [^>]*href="\/settings\/profile"/);
  assert.equal((html.match(/Not available yet/g) ?? []).length, 0);
  assert.equal((html.match(/aria-disabled="true"/g) ?? []).length, 0);
  assert.match(html, /arrow-right-02\.svg/);
  assert.doesNotMatch(html, /Notifications|Subscription/);
});

test("the phone's top bar names the page", () => {
  assert.match(mobileNav, /"\/settings": "Settings"/);
  assert.match(mobileNav, /"\/settings\/general": "Settings"/);
  assert.match(mobileNav, /"\/settings\/privacy": "Settings"/);
});

test("the sidebar's lock holds: Home and Library, and no Settings item was slipped in", () => {
  const items = sidebar.slice(sidebar.indexOf("export const sidebarItems"), sidebar.indexOf("];", sidebar.indexOf("export const sidebarItems")));
  assert.match(items, /label: "Home"/);
  assert.match(items, /label: "Library"/);
  assert.doesNotMatch(items, /Settings/);
});

test("the chrome reads the route once, in a thin wrapper, and the view takes it as a prop", () => {
  assert.match(chromeSrc, /<SettingsChromeView pathname=\{usePathname\(\)\}>/);
  assert.equal((chromeSrc.match(/usePathname\(\)/g) ?? []).length, 1);
});

test("every section is built (slice three: Privacy & Security)", () => {
  const sec = read("../lib/settings.ts");
  assert.match(sec, /id: "profile"[^}]*built: true/);
  assert.match(sec, /id: "privacy"[^}]*built: true/);
});

// ---- closing the first mutation pass's gaps

function inputs(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) { node.forEach((n) => inputs(n, out)); return out; }
  if (node.type === "input") out.push(node.props);
  if (node.props) inputs(node.props.children, out);
  return out;
}

test("choosing a card reports ITS value (walked through the element tree, no DOM needed)", () => {
  const seen = [];
  const tree = ThemeOptionsView({ value: null, onChange: (v) => seen.push(v) });
  const radios = inputs(tree);
  assert.equal(radios.length, 3);
  for (const r of radios) r.onChange();
  assert.deepEqual(seen, ["light", "dark", "system"]);
});

test("the cards are wired to the store through the hook, and the switch shows what the store holds", () => {
  assert.match(themeOptions, /const \{ theme, setTheme \} = useTheme\(\);\s*return <ThemeOptionsView value=\{theme\} onChange=\{setTheme\} \/>;/);
  assert.match(themeSwitch, /const \{ theme, setTheme \} = useTheme\(\);/);
  assert.match(themeSwitch, /value=\{theme\}/);
  assert.match(themeSwitch, /onChange=\{setTheme\}/);
});

test("the cards stack on a phone and sit in a row from 560px", () => {
  assert.match(themeOptions, /grid grid-cols-1 gap-3 min-\[560px\]:grid-cols-3/);
});

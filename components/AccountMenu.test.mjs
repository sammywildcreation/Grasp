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
import { FEEDBACK_ADDRESS, FEEDBACK_SUBJECT, copyText, feedbackHref, isFeedbackAddress } from "../lib/feedback.ts";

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
  for (const re of [/Keyboard shortcuts/i, /Help and feedback/i, /Appearance/i, /\bshortcut/i, /\bhelp\b/i]) {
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
  assert.deepEqual(ACCOUNT_MENU_COPY, {
    settings: "Settings",
    signOut: "Sign out",
    menuName: "Account menu",
    feedback: "Send feedback",
    noMailApp: "If no mail app opened, send it to",
    copy: "Copy address",
    copied: "Copied",
  });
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

test("Settings is a real section: General, Profile and Privacy & Security are built, so the link leads somewhere", async () => {
  const { SETTINGS_SECTIONS } = await import("../lib/settings.ts");
  assert.equal(SETTINGS_SECTIONS.find((s) => s.id === "general").built, true);
  assert.equal(SETTINGS_SECTIONS.filter((s) => s.built).length, 3, "CHANGED ON PURPOSE (1 Dec 2026, slice three): all three sections are built");
});

// ---- Send feedback (25 Nov 2026)

const ADDRESS = "feedback@grasp.test";
const withFeedback = (open = true, extra = {}) => view(open, { feedbackAddress: ADDRESS, ...extra });
const itemsOf = (html) => [...html.matchAll(/<(a|button)[^>]*role="menuitem"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);

// CHANGED ON PURPOSE (2 Dec 2026): Sam set FEEDBACK_ADDRESS, so the menu now ships WITH Send feedback. The rule it protected is unchanged and still tested: an address that is empty or not an address shows no item.
test("the constant is a real address, so the shipped menu has Send feedback; an empty or invalid address still shows no item that opens nothing", () => {
  assert.equal(FEEDBACK_ADDRESS, "balosammy@gmail.com");
  const wrapper = readFileSync(new URL("./AccountMenu.tsx", import.meta.url), "utf8");
  assert.match(wrapper, /feedbackAddress = FEEDBACK_ADDRESS,/, "the real menu defaults to the constant, so it shows the item");
  assert.ok(isFeedbackAddress(FEEDBACK_ADDRESS), "and the constant is a valid address");
  assert.match(withFeedback(true, { feedbackAddress: FEEDBACK_ADDRESS }), /Send feedback/);
  for (const a of ["", "   ", "not an address", "a@b", "a b@c.d"]) {
    const html = view(true, { feedbackAddress: a });
    assert.doesNotMatch(html, /Send feedback|mailto:/, JSON.stringify(a));
  }
});

test("with an address: Settings, Send feedback, Sign out, in the frame's order, two separators", () => {
  const html = withFeedback();
  assert.deepEqual(itemsOf(html), [["a", "Settings"], ["a", "Send feedback"], ["button", "Sign out"]]);
  assert.equal((html.match(/<hr/g) ?? []).length, 2);
  assert.ok(html.indexOf("Send feedback") > html.indexOf("Settings") && html.indexOf("Send feedback") < html.indexOf("Sign out"));
});

test("Send feedback is a mailto link to the address with the subject, address trimmed", () => {
  assert.match(withFeedback(), new RegExp(`<a [^>]*href="mailto:${ADDRESS}\\?subject=Grasp%20feedback"[^>]*>Send feedback`));
  assert.equal(feedbackHref(`  ${ADDRESS} `), `mailto:${ADDRESS}?subject=Grasp%20feedback`);
  assert.equal(FEEDBACK_SUBJECT, "Grasp feedback");
});

test("before it is pressed no address is shown; after, the address and a Copy address menu item are", () => {
  assert.doesNotMatch(withFeedback(), /data-feedback-fallback|Copy address/);
  const asked = withFeedback(true, { asked: true });
  assert.match(asked, /data-feedback-fallback/);
  assert.match(asked, new RegExp(`data-feedback-address[^>]*>${ADDRESS}<`));
  assert.match(asked, /If no mail app opened, send it to/);
  assert.match(asked, /<button type="button" role="menuitem"[^>]*>Copy address</);
  assert.match(asked, /select-all/); // the address can be selected in one press
});

test("Copied is said only when told the copy happened", () => {
  assert.match(withFeedback(true, { asked: true, copied: true }), />Copied</);
  assert.doesNotMatch(withFeedback(true, { asked: true, copied: true }), />Copy address</);
  assert.match(withFeedback(true, { asked: true, copied: false }), />Copy address</);
});

test("pressing Send feedback does not close the menu (the fallback needs it open); Settings still does", () => {
  const link = src.slice(src.indexOf("href={feedbackHref(feedbackAddress)}"), src.indexOf("{ACCOUNT_MENU_COPY.feedback}"));
  assert.match(link, /onClick=\{onFeedback\}/);
  assert.doesNotMatch(link, /onChoose/);
  assert.match(src, /onFeedback=\{\(\) => setAsked\(true\)\}/);
});

test("every way the menu closes forgets the address line and the Copied state", () => {
  assert.match(src, /const shut = \(\) => \{\s*setOpenedAt\(null\);\s*setAsked\(false\);\s*setCopied\(false\);/);
  assert.match(src, /!root\.current\.contains\(e\.target as Node\)\) shut\(\)/); // an outside press
  assert.match(src, /e\.key === "Escape"[\s\S]*?shut\(\);/);
  assert.match(src, /const close = \(\) => shut\(\);/);
});

test("a failed copy never claims Copied and leaves the address selected for copying by hand", () => {
  assert.match(src, /const ok = await copyText\(feedbackAddress\.trim\(\)\);\s*setCopied\(ok\);/);
  assert.match(src, /if \(!ok\) \{[\s\S]*?selectNodeContents\(el\)[\s\S]*?addRange\(range\)/);
});

test("the address is written in ONE place: nothing else in the app has a mailto or a feedback address", () => {
  const offenders = [];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = `${dir}${e.name}`;
    if (e.isDirectory()) walk(`${p}/`);
    else if (/\.(tsx?|css)$/.test(e.name) && !/\.test\./.test(e.name) && /mailto:/.test(read(p))) offenders.push(p);
  } };
  walk("../components/"); walk("../app/"); walk("../lib/");
  assert.deepEqual(offenders, ["../lib/feedback.ts"]);
  assert.match(src, /import \{[^}]*FEEDBACK_ADDRESS[^}]*\} from "@\/lib\/feedback";/);
  assert.match(src, /feedbackAddress = FEEDBACK_ADDRESS,/);
});

test("copyText: the clipboard API first, then execCommand, and false when neither worked", async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const hadDoc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const setNav = (v) => Object.defineProperty(globalThis, "navigator", { value: v, configurable: true });
  const field = () => ({ value: "", style: {}, setAttribute() {}, select() {}, remove() {} });
  const setDoc = (ok) => Object.defineProperty(globalThis, "document", {
    value: { createElement: field, body: { appendChild() {} }, execCommand: () => { if (ok === "throw") throw new Error("x"); return ok; } },
    configurable: true,
  });
  try {
    const written = [];
    setNav({ clipboard: { writeText: async (t) => { written.push(t); } } });
    assert.equal(await copyText("a@b.co"), true);
    assert.deepEqual(written, ["a@b.co"]);
    setNav({ clipboard: { writeText: async () => { throw new Error("denied"); } } });
    setDoc(true);
    assert.equal(await copyText("a@b.co"), true);
    setDoc(false);
    assert.equal(await copyText("a@b.co"), false);
    setDoc("throw");
    assert.equal(await copyText("a@b.co"), false);
    setNav({});
    setDoc(true);
    assert.equal(await copyText("a@b.co"), true);
  } finally {
    if (had) Object.defineProperty(globalThis, "navigator", had); else delete globalThis.navigator;
    if (hadDoc) Object.defineProperty(globalThis, "document", hadDoc); else delete globalThis.document;
  }
});

test("the touch size holds for the new items too: the copy button is 44px below lg", () => {
  assert.match(withFeedback(true, { asked: true }), /<button type="button" role="menuitem"[^>]*h-11[^>]*lg:h-\[37px\]/);
  assert.match(withFeedback(), /<a [^>]*role="menuitem"[^>]*h-11 w-full[^>]*lg:h-\[37px\]/);
});

function walkTree(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) { node.forEach((n) => walkTree(n, out)); return out; }
  out.push(node);
  if (node.props) walkTree(node.props.children, out);
  return out;
}

test("the pressing is wired: the feedback link reports a press and Copy address reports a copy (walked through the element tree)", () => {
  const calls = [];
  const tree = AccountMenuView({ user: USER, initials: "SB", open: true, feedbackAddress: ADDRESS, asked: true,
    onFeedback: () => calls.push("feedback"), onCopy: () => calls.push("copy") });
  const nodes = walkTree(tree);
  const link = nodes.find((n) => n.type === "a" && n.props.role === "menuitem");
  const copy = nodes.find((n) => n.type === "button" && n.props.type === "button" && n.props.role === "menuitem");
  assert.ok(link && copy);
  link.props.onClick(); copy.props.onClick();
  assert.deepEqual(calls, ["feedback", "copy"]);
});

test("no soft-400 ink in the menu: its supporting lines are readable", () => {
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ""), /soft-400/); // the comments may name it; the classes may not
});

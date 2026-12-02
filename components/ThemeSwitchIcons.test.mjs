import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeSwitchView } from "./ThemeSwitch.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const view = (value) => renderToStaticMarkup(createElement(ThemeSwitchView, { value, onChange() {} }));
const buttons = (html) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map((m) => m[0]);

test("three buttons, in order, each named by its word and carrying NO visible words", () => {
  const b = buttons(view("light"));
  assert.equal(b.length, 3);
  assert.deepEqual(b.map((x) => x.match(/aria-label="([^"]+)"/)[1]), ["Light", "Dark", "System"]);
  assert.deepEqual(b.map((x) => x.match(/title="([^"]+)"/)[1]), ["Light", "Dark", "System"], "the tooltip is an addition");
  for (const x of b) assert.doesNotMatch(x.replace(/<[^>]*>/g, ""), /\S/, "no text inside: the name is the aria-label");
  assert.match(view("light"), /role="group"[^>]*aria-label="Theme"/);
});

test("the glyphs are the design system's: sun, moon, computer; System is the computer", () => {
  const h = view("light");
  assert.match(h, /sun-fill/);
  assert.match(h, /moon-line/);
  assert.match(h, /computer-line/);
});

for (const [value, i, fill] of [["light", 0, "sun-fill"], ["dark", 1, "moon-fill"], ["system", 2, "computer-fill"]]) {
  test(`${value} selected: ONE button pressed, and it is visibly different without colour (ring, ground and a filled glyph)`, () => {
    const b = buttons(view(value));
    assert.deepEqual(b.map((x) => /aria-pressed="true"/.test(x)), [0, 1, 2].map((k) => k === i));
    assert.match(b[i], /ring-1 ring-inset ring-text-strong-950/, "a ring");
    assert.match(b[i], /bg-bg-white-0/, "a raised ground");
    assert.ok(b[i].includes(fill), "the filled form of its glyph");
    for (const k of [0, 1, 2].filter((k) => k !== i)) {
      assert.doesNotMatch(b[k], /ring-1|bg-bg-white-0/);
      assert.match(b[k], /-line/, "the others are the line form");
    }
  });
}

test("nothing selected renders nothing pressed (the one frame before the stored choice is known)", () => {
  assert.ok(buttons(view(null)).every((x) => /aria-pressed="false"/.test(x)));
});

test("phone targets are 44px tall (min-h-11) and tighten only from lg; they share the track's width", () => {
  for (const x of buttons(view("dark"))) assert.match(x, /min-h-11 flex-1[^"]*lg:min-h-8/);
});

test("a visible keyboard focus ring", () => {
  for (const x of buttons(view("dark"))) assert.match(x, /focus-visible:outline-2/);
});

test("the six exported files exist, take currentColor, and are 24 boxes; the names are in the icon list", () => {
  const icons = read("./Icon.tsx");
  for (const n of ["sun-line", "sun-fill", "moon-line", "moon-fill", "computer-line", "computer-fill"]) {
    assert.ok(existsSync(new URL(`../public/icons/${n}.svg`, import.meta.url)), n);
    const svg = read(`../public/icons/${n}.svg`);
    assert.match(svg, /viewBox="0 0 24 24"/);
    assert.match(svg, /fill="currentColor"/);
    assert.doesNotMatch(svg, /fill="black"|#000/);
    assert.ok(icons.includes(`"${n}"`), n);
  }
});

test("ONE source of truth is kept: the switch goes through useTheme, and the stored choice is not touched here", () => {
  const src = read("./ThemeSwitch.tsx");
  assert.match(src, /useTheme\(\)/);
  assert.doesNotMatch(src, /localStorage|subscribeToTheme|applyTheme/);
});

test("the sidebar still renders the same control in the same place, and Library/the reader's toggles are untouched", () => {
  assert.match(read("./Sidebar.tsx"), /<ThemeSwitch \/>\s*\n\s*<AccountMenu/);
  assert.match(read("./LibraryList.tsx"), /<SegmentedControl/);
});

test("pressing each button asks for ITS theme (the element tree is walked and the handlers called)", () => {
  const asked = [];
  const tree = ThemeSwitchView({ value: "light", onChange: (t) => asked.push(t) });
  const found = [];
  const walk = (n) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach(walk); if (n.type === "button") found.push(n); walk(n.props?.children); };
  walk(tree);
  assert.equal(found.length, 3);
  for (const b of found) b.props.onClick();
  assert.deepEqual(asked, ["light", "dark", "system"]);
});

test("the icon is 20px (size-5), the size every other row icon in the sidebar uses", () => {
  for (const x of buttons(view("dark"))) assert.match(x, /class="size-5 shrink-0 bg-current"/);
});

import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import { DEFAULT_THEME, THEME_STORAGE_KEY, themeScript } from "./theme.ts";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

/** Runs the real inline script against a fake page; returns whether it put `dark` on <html>. */
function run({ stored, osDark, storageThrows = false, noMatchMedia = false }) {
  let dark = null;
  const listeners = [];
  const ctx = {
    localStorage: { getItem: (k) => { if (storageThrows) throw new Error("denied"); assert.equal(k, THEME_STORAGE_KEY); return stored ?? null; } },
    matchMedia: noMatchMedia ? undefined : (q) => { assert.equal(q, "(prefers-color-scheme: dark)"); return { matches: osDark, addEventListener: (type, fn) => { assert.equal(type, "change"); listeners.push(fn); } }; },
    document: { documentElement: { classList: { toggle: (c, on) => { assert.equal(c, "dark"); dark = on; } } } },
  };
  vm.runInNewContext(themeScript, ctx);
  run.listeners = listeners; run.ctx = ctx; run.stored = () => ctx.localStorage;
  return dark;
}

test("a device that has never chosen is LIGHT, on a dark phone and on a light one", () => {
  assert.equal(run({ stored: undefined, osDark: true }), false);
  assert.equal(run({ stored: undefined, osDark: false }), false);
});

test("an unrecognised stored value is light too (nothing was chosen that we understand)", () => {
  for (const v of ["", "auto", "DARK", "System", "1", "null"]) assert.equal(run({ stored: v, osDark: true }), false, v);
});

test("System still follows the operating system", () => {
  assert.equal(run({ stored: "system", osDark: true }), true);
  assert.equal(run({ stored: "system", osDark: false }), false);
});

test("Dark and Light stick whatever the system says", () => {
  assert.equal(run({ stored: "dark", osDark: false }), true);
  assert.equal(run({ stored: "dark", osDark: true }), true);
  assert.equal(run({ stored: "light", osDark: true }), false);
  assert.equal(run({ stored: "light", osDark: false }), false);
});

test("storage that throws leaves the page light and does not break it", () => {
  assert.doesNotThrow(() => run({ storageThrows: true, osDark: true }));
  assert.equal(run({ storageThrows: true, osDark: true }), null, "nothing is toggled: the stylesheet's own default is light");
});

test("the store agrees with the script: nothing stored reads as light, 'system' reads as system", async () => {
  assert.equal(DEFAULT_THEME, "light");
  const make = (stored, throws) => { globalThis.localStorage = { getItem: () => { if (throws) throw new Error("x"); return stored ?? null; }, setItem() {} }; };
  const fresh = async () => (await import(`./theme.ts?${Math.random()}`));
  for (const [stored, throws, want] of [[undefined, false, "light"], ["system", false, "system"], ["dark", false, "dark"], ["light", false, "light"], ["junk", false, "light"], [undefined, true, "light"]]) {
    make(stored, throws);
    assert.equal((await fresh()).getTheme(), want, `${stored} ${throws}`);
  }
  delete globalThis.localStorage;
});

test("the script still runs first in <body>, so the default is set before paint (no flash)", () => {
  const layout = read("../app/layout.tsx");
  const body = layout.slice(layout.indexOf("<body"));
  assert.ok(body.indexOf("themeScript") < body.indexOf("{children}"), "before the page");
  assert.match(layout, /<script dangerouslySetInnerHTML=\{\{ __html: themeScript \}\} \/>/, "inline, not deferred or async");
  assert.doesNotMatch(layout, /<script[^>]*(async|defer)/);
});

test("no theme resolves in an effect: the default is not applied after paint anywhere", () => {
  assert.doesNotMatch(read("./use-theme.ts"), /localStorage/);
  assert.match(read("./theme.ts"), /return DEFAULT_THEME/);
});

test("System keeps following the OS after load, even where no switch is mounted: the script listens, and only while the stored choice is still system", () => {
  let stored = "system";
  let dark = null;
  const listeners = [];
  const ctx = {
    localStorage: { getItem: () => stored },
    matchMedia: () => ({ matches: false, addEventListener: (t, fn) => listeners.push(fn) }),
    document: { documentElement: { classList: { toggle: (c, on) => { dark = on; } } } },
  };
  vm.runInNewContext(themeScript, ctx);
  assert.equal(listeners.length, 1);
  listeners[0]({ matches: true });
  assert.equal(dark, true, "the phone went dark");
  listeners[0]({ matches: false });
  assert.equal(dark, false, "and back");
  stored = "light"; // the person then chose Light: the OS must not overwrite it
  listeners[0]({ matches: true });
  assert.equal(dark, false);
  stored = "dark";
  listeners[0]({ matches: false });
  assert.equal(dark, false, "a stored dark is not undone by the OS either (the toggle is not called for it)");
});

test("no listener at all for Light, Dark or nothing stored", () => {
  for (const stored of [undefined, "light", "dark", "junk"]) {
    run({ stored, osDark: true });
    assert.equal(run.listeners.length, 0, String(stored));
  }
});

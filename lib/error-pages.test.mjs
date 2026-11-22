/**
 * The three error pages (21 Nov 2026): a URL that does not exist, a crashed render inside the shell, and a crash in the
 * root layout. Their wording is Sam's and is pinned here verbatim. Nothing is built from new parts, and no loading.tsx exists.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import NotFound from "../app/not-found.tsx";
import AppError from "../app/(app)/error.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const globalError = read("../app/global-error.tsx");
const appError = read("../app/(app)/error.tsx");
const notFound = read("../app/not-found.tsx");
const css = read("../app/globals.css");

const text = (html) => html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

// --- not-found ----------------------------------------------------------------------------------------------------

test("not-found: Sam's heading, body and one button, verbatim", () => {
  const html = renderToStaticMarkup(createElement(NotFound));
  assert.match(text(html), /That page isn't here\|It may have moved, or the link may be wrong\.\|Go to Home/);
  assert.equal([...html.matchAll(/<a /g)].length, 1, "one action");
  assert.match(html, /<a [^>]*href="\/home"[^>]*>Go to Home<\/a>/);
  assert.equal([...html.matchAll(/<button/g)].length, 0, "a link, not a button inside an anchor");
});

test("not-found uses the existing Notice and the Library's dark action classes, and no hex", () => {
  const html = renderToStaticMarkup(createElement(NotFound));
  assert.match(html, /border-l-\[3px\] border-orange-500 bg-bg-weak-50/);
  assert.match(html, /bg-bg-strong-950 px-4 text-ui-label text-text-white-0/);
  assert.doesNotMatch(html, /#[0-9a-fA-F]{3,6}/);
  // CHANGED ON PURPOSE (21 Nov 2026): the content moved into `components/NotFoundContent.tsx`, shared with `app/(app)/not-found.tsx`; this file imports it.
  assert.match(notFound, /import \{ NotFoundContent \} from "@\/components\/NotFoundContent"/);
  assert.match(read("../components/NotFoundContent.tsx"), /import \{ Notice \} from "\.\/Notice"/);
});

// --- error.tsx ----------------------------------------------------------------------------------------------------

test("error: Sam's heading, body and one button, verbatim", () => {
  const html = renderToStaticMarkup(createElement(AppError, { error: new Error("x"), reset() {}, retry() {} }));
  assert.match(
    text(html),
    /Something went wrong\|That's on our end, not yours\. Try again — if it keeps happening, reload the page\.\|Try again/,
  );
  assert.deepEqual([...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]), ["Try again"]);
  assert.match(html, /border-l-\[3px\] border-orange-500 bg-bg-weak-50/);
  assert.doesNotMatch(html, /#[0-9a-fA-F]{3,6}/);
});

test("error: it is a client boundary inside the (app) segment, so the shell stays", () => {
  assert.ok(existsSync(new URL("../app/(app)/error.tsx", import.meta.url)));
  assert.equal(existsSync(new URL("../app/error.tsx", import.meta.url)), false, "not at the root, where it would replace the shell");
  assert.match(appError, /^"use client";/);
});

test("error: Try again calls retry (which re-fetches) and falls back to reset", () => {
  assert.match(appError, /onClick=\{\(\) => \(retry \?\? reset\)\(\)\}/);
  // The reason is on the page for the next reader.
  assert.match(appError, /`reset` clears the error state and re-renders[\s\S]*?WITHOUT fetching/);
});

test("error: logs the error for whoever is helping", () => {
  assert.match(appError, /console\.error\(error\)/);
});

// --- global-error -------------------------------------------------------------------------------------------------

test("global-error: Sam's heading, body and one button, verbatim, in its own document", () => {
  assert.match(globalError, /^"use client";/);
  assert.match(globalError, /<html lang="en" suppressHydrationWarning>/);
  assert.match(globalError, /<body suppressHydrationWarning>/);
  assert.match(globalError, /<p className="title">Grasp couldn&apos;t load<\/p>/);
  assert.match(globalError, /<p className="body">Reload the page to try again\.<\/p>/);
  assert.equal([...globalError.matchAll(/<button/g)].length, 1);
  assert.match(globalError, /onClick=\{\(\) => window\.location\.reload\(\)\}[\s\S]*?Reload/);
});

test("global-error depends on nothing the layout provides: no stylesheet, no Tailwind, no font, no component", () => {
  // Code only: the doc comment names these things in order to say it does not use them.
  const code = globalError.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const imports = [...code.matchAll(/^import .* from "(.*)";$/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ["react", "@/lib/theme"], "react and the plain theme functions, no component");
  assert.doesNotMatch(code, /globals\.css|next\/font|className="[^"]*\b(bg|text|rounded|flex|px|py|gap)-/);
  assert.doesNotMatch(code, /<Notice|<Button/);
});

test("both crash pages apply the remembered theme themselves, in a layout effect, because the layout's script cannot run for them", () => {
  // A server crash makes Next serve an empty `__next_error__` shell and render these on the CLIENT; React never executes a
  // <script> it creates there, so the inline script the layout uses does nothing. Found by running it, in dark.
  for (const [name, src] of [["global-error", globalError], ["error", appError]]) {
    assert.match(src, /import \{[^}]*applyTheme, getTheme[^}]*\} from "@\/lib\/theme"/, `${name} uses the existing theme functions`);
    assert.match(src, /useLayoutEffect\(\(\) => \{\s*applyTheme\(getTheme\(\)\);\s*\}, \[\]\);/, `${name} applies it before the first paint`);
  }
  const code = globalError.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /<script|themeScript/, "no inline script: it would be inert here and look as if it worked");
});

test("global-error's colours are the design tokens' own values, light and dark (they are copies, so they must not drift)", () => {
  // Light tokens live in `:root, .light { ... }` (line 34 on) and dark ones in `.dark { ... }` (line 152 on), up to `@theme`.
  const darkAt = css.indexOf("\n.dark {");
  const light = css.slice(css.indexOf(":root,"), darkAt);
  const dark = css.slice(darkAt, css.indexOf("@theme inline"));
  const tokenIn = (scope, name) => {
    const m = scope.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(m, `--${name} is declared in its scope`);
    return m[1].toLowerCase();
  };
  // [css var in global-error, token name]
  const map = [
    ["ground", "bg-soft-200"],
    ["panel", "bg-white-0"],
    ["notice", "bg-weak-50"],
    ["accent", "orange-500"],
    ["ink", "text-strong-950"],
    ["sub", "text-sub-600"],
    ["action", "bg-strong-950"],
    ["action-ink", "text-white-0"],
  ];
  const lightDecl = globalError.match(/:root\{([^}]*)\}/)[1];
  const darkDecl = globalError.match(/html\.dark\{([^}]*)\}/)[1];
  const val = (decl, v) => decl.match(new RegExp(`--${v}:(#[0-9a-fA-F]{6})`))[1].toLowerCase();
  for (const [v, token] of map) {
    assert.equal(val(lightDecl, v), tokenIn(light, token), `light --${v} is ${token}`);
    assert.equal(val(darkDecl, v), tokenIn(dark, token), `dark --${v} is ${token}`);
  }
});

// --- what was NOT added -------------------------------------------------------------------------------------------

test("no loading.tsx anywhere in app/: it would change how every navigation feels, which is a separate decision", async () => {
  const { execSync } = await import("node:child_process");
  const found = execSync("find app -name 'loading.*' -not -path '*/node_modules/*'", { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  assert.equal(found.trim(), "");
});

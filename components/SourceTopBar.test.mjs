/**
 * The phone's top bar on a source (19 Nov 2026, Sam on a real phone): "New source" shows its label and icon exactly as on desktop, and the
 * title is what gives way. Source pins; the widths were measured in a browser at 390 and 360.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./SourceBody.tsx", import.meta.url), "utf8");
const mobile = src.slice(src.indexOf('<header className="flex h-14'), src.indexOf("</header>", src.indexOf('<header className="flex h-14')));
const desktop = src.slice(src.indexOf("ref={desktopChrome}"), src.indexOf("</header>", src.indexOf("ref={desktopChrome}")));

test("the phone's New source has its label and the desktop icon, not an icon-only circle", () => {
  const b = mobile.slice(mobile.lastIndexOf("<Link"));
  assert.match(b, /New source\s*<\/Link>/);
  assert.match(b, /name="add-circle"/);
  assert.doesNotMatch(b, /size-8|rounded-full|cloud-upload|aria-label="New source"/);
});

test("the phone's button is the desktop button: the same classes, with whitespace-nowrap and shrink-0 so it is never squeezed", () => {
  const m = mobile.slice(mobile.lastIndexOf("<Link")).match(/className="([^"]+)"/)[1];
  const d = desktop.slice(desktop.indexOf('href="/upload"')).match(/className="([^"]+)"/)[1];
  const norm = (c) => c.split(/\s+/).filter((x) => x !== "shrink-0" && x !== "whitespace-nowrap").sort().join(" ");
  assert.equal(norm(m), norm(d.replace(/\s+/g, " ")));
  assert.match(m, /\bshrink-0\b/);
  assert.match(m, /\bwhitespace-nowrap\b/);
});

test("the title takes the leftover space and truncates; the back link does not shrink either", () => {
  assert.match(mobile, /<p className="min-w-0 flex-1 truncate[^"]*">\s*\{title\}/);
  assert.match(mobile, /aria-label="Back"\s*className="flex size-6 shrink-0/);
});

test("the desktop header's button is unchanged", () => {
  assert.match(desktop, /flex h-10 items-center gap-2 rounded-12 bg-fill-primary px-3 py-2 text-onest-regular-xs text-text-on-primary transition-colors hover:bg-hover-primary/);
  assert.match(desktop, /name="add-circle" className="size-5"/);
});

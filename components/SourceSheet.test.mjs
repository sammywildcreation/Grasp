/**
 * The phone sheet's wiring, as source pins: markup that has to stay true and cannot be reached by the
 * state-machine tests (lib/sheet-state.test.mjs). The behaviour itself was driven by touch in a real
 * browser at 390 and 360, light and dark; these pins are what stops a later edit quietly undoing it.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./SourceBody.tsx", import.meta.url), "utf8");
const between = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));

test("there is no half height any more", () => {
  assert.doesNotMatch(src, /"half"/);
  assert.doesNotMatch(src, /52%/);
  assert.doesNotMatch(src, /"full"/);
});

test("the overlay covers the whole screen, swallows touches, and minimises rather than closes", () => {
  const overlay = between("{showsOverlay(sheet) ? (", ") : null}");
  assert.match(overlay, /fixed inset-0 z-30/);
  assert.match(overlay, /xl:hidden/);
  assert.match(overlay, /onClick=\{\(\) => setSheet\(minimise\)\}/);
  assert.doesNotMatch(overlay, /top:/, "an overlay that starts below the chips leaves them tappable");
  assert.doesNotMatch(overlay, /closeFromBar|dragClose|"closed"/);
});

test("the expanded header has a single chevron that minimises and no close control", () => {
  const header = between('{sheet === "expanded" ? (', "{/* The minimised bar");
  assert.match(header, /aria-label=\{`Minimise \$\{sheetName\.toLowerCase\(\)\}`\}/);
  assert.match(header, /chevron-down-small/);
  assert.doesNotMatch(header, /rotate-180/);
  assert.doesNotMatch(header, /Close|closeFromBar|cancel-01/);
  assert.doesNotMatch(header, /arrow-down-double/);
});

test("the minimised bar is the only place with a close control, and it points up", () => {
  const bar = between("{showsBar(sheet) ? (", "<div\n          className={`min-h-0");
  assert.match(bar, /closeFromBar/);
  assert.match(bar, /cancel-01/);
  assert.match(bar, /rotate-180/);
  assert.match(bar, /panelTitle|sheetTitle/);
  assert.equal([...src.matchAll(/closeFromBar/g)].length, 2, "imported once, used once");
  assert.equal([...src.matchAll(/aria-label=\{`Close /g)].length, 1);
});

test("a citation chip minimises the sheet, for pages and for time ranges alike", () => {
  const listener = between("const onPage =", "window.addEventListener(SOURCE_PAGE_EVENT");
  assert.match(listener, /setSheet\(citationTapped\)/);
  assert.match(src, /addEventListener\(SOURCE_SEEK_EVENT, onPage\)/);
  assert.match(src, /addEventListener\(SOURCE_PAGE_EVENT, onPage\)/);
});

test("chips go through pressChip, and a press while expanded does nothing", () => {
  const fn = between("function selectActivity", "// Dragging the sheet");
  assert.match(fn, /pressChip\(sheet, sheetActivity === activity\)/);
  assert.match(fn, /if \(next\.state === sheet && !next\.navigate\) return;/);
  assert.match(fn, /if \(next\.navigate\)/);
});

test("the desktop panel's classes are untouched", () => {
  assert.ok(src.includes("xl:static xl:z-auto xl:w-110 xl:shrink-0 xl:visible xl:translate-y-0 xl:rounded-18 xl:shadow-none"));
  // Everything the minimised state adds is gated below xl, so desktop never sees it.
  assert.match(src, /max-xl:pb-\[/);
  assert.match(src, /max-xl:invisible/);
  assert.doesNotMatch(src, /(?<!max-)xl:(?:pb|invisible)-?/);
});

test("the content stays mounted and keeps its scroll while minimised", () => {
  const content = between("<div\n          className={`min-h-0", "{summary}");
  assert.match(content, /max-xl:invisible/);
  assert.doesNotMatch(content, /hidden\b(?!\])/, "display:none would drop the scroll position");
  assert.doesNotMatch(src, /sheet === "expanded" \? summary|\{contentVisible\(sheet\) \? summary/);
});

test("the bar swallows the click that follows a drag, and both regions only drag on touch-action none", () => {
  assert.match(src, /draggedRef\.current = false;\s*return;/);
  assert.equal([...src.matchAll(/touch-none/g)].length >= 3, true);
  assert.match(src, /onPointerDown=\{dragStart\}/);
});

test("the bar's title is the panel header's own function, with the source's kind", () => {
  assert.match(src, /panelTitle\(sheetActivity as PanelView, sourceKind\)/);
  const page = readFileSync(new URL("../app/(app)/sources/[id]/page.tsx", import.meta.url), "utf8");
  const body = page.slice(page.indexOf("<SourceBody"), page.indexOf("media={", page.indexOf("<SourceBody")));
  assert.match(body, /sourceKind=\{source\.kind\}/, "the sheet's bar must be told the source's kind, or it always says Document");
});

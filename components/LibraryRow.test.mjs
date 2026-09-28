/**
 * The Library row renders its `⋮` menu on the route, not only in the gallery.
 *
 * This exists because it once did not, and nothing caught it. The row had no
 * automated coverage of any kind: every check on it was somebody driving a
 * browser by hand, the style guide passes props the route does not, and
 * `check:overflow` loads that gallery but only measures clipping — it would
 * pass with the control missing entirely.
 *
 * So this renders `LibraryRow` the way `app/(app)/library/page.tsx` does —
 * through `LibraryList`, which is a Client Component and therefore always
 * supplies `onDelete`, and with no `fixture` flag anywhere — and asserts the
 * trigger is in the output with a real accessible name.
 *
 * It is deliberately not a behaviour test. Opening the menu, placing it and
 * closing it need a DOM and a layout engine; this needs to fail when the
 * control disappears from the route, which is the bug that shipped.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LibraryRow } from "./LibraryRow.tsx";

const SOURCE = {
  id: "11111111-2222-3333-4444-555555555555",
  kind: "document",
  title: "Measuring Social Impact: A Practical Guide",
  size_bytes: 2_400_000,
  created_at: new Date().toISOString(),
  activities: [{ kind: "summary" }],
};

/** Exactly what LibraryList passes on the route: a source and a callback. */
function renderAsRouteDoes(source = SOURCE) {
  return renderToStaticMarkup(
    createElement(LibraryRow, { source, onDelete: () => {} }),
  );
}

test("the row renders a menu trigger when rendered the way the route renders it", () => {
  const html = renderAsRouteDoes();
  assert.match(html, /aria-haspopup="menu"/);
});

test("the trigger carries a real accessible name, not a bare icon", () => {
  const html = renderAsRouteDoes();
  assert.match(
    html,
    /aria-label="More options for Measuring Social Impact: A Practical Guide"/,
  );
});

test("the trigger is a button, and starts closed", () => {
  const html = renderAsRouteDoes();
  const trigger = html.match(/<button[^>]*aria-haspopup="menu"[^>]*>/)?.[0];
  assert.ok(trigger, "no <button> carries aria-haspopup=menu");
  assert.match(trigger, /type="button"/);
  assert.match(trigger, /aria-expanded="false"/);
});

test("the menu is not inside the row's link — a button in an anchor is invalid", () => {
  const html = renderAsRouteDoes();
  const anchor = html.match(/<a\b[\s\S]*?<\/a>/)?.[0] ?? "";
  assert.equal(
    /aria-haspopup="menu"/.test(anchor),
    false,
    "the trigger is nested inside the <a>",
  );
});

test("the trigger comes after the link, at the end of the row", () => {
  const html = renderAsRouteDoes();
  assert.ok(
    html.indexOf("</a>") < html.indexOf('aria-haspopup="menu"'),
    "the trigger renders before the link closes — it should follow it",
  );
});

test("the trigger is absent only when onDelete is withheld, as the gallery does", () => {
  const html = renderToStaticMarkup(
    createElement(LibraryRow, { source: SOURCE }),
  );
  assert.equal(/aria-haspopup="menu"/.test(html), false);
});

test("the accessible name follows the source, so two rows are distinguishable", () => {
  const html = renderAsRouteDoes({ ...SOURCE, title: "Grant report template" });
  assert.match(html, /aria-label="More options for Grant report template"/);
});

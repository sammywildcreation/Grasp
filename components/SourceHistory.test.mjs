/**
 * "New summary" cannot be pressed while a summary is being written.
 *
 * It could, and that is how seven generations were started on one source: the
 * panel froze on a stale state, the reader reloaded, and the button was live
 * during the run. The server refuses a second start now, but a button that
 * silently does nothing is the same defect as a spinner that lies, so it is
 * disabled and the row above it says why.
 *
 * Rendered through the real component with the real stall clock. The one
 * exception to "disabled while running" is a run that has gone quiet past the
 * window the server waits, which must not lock the reader out.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceHistory } from "./SourceHistory.tsx";
import { STALLED_AFTER_MS } from "../lib/stall.ts";

const ago = (ms) => new Date(Date.now() - ms).toISOString();

function render(status, updatedAt) {
  return renderToStaticMarkup(
    createElement(SourceHistory, {
      pageCount: 20,
      onNewSummary: () => {},
      onOpenSummary: () => {},
      state: {
        status,
        errorCode: null,
        errorMessage: null,
        overview: "",
        sections: [],
        updatedAt,
        progressDone: 0,
        progressTotal: 0,
        phase: null,
        phasePages: [],
      },
    }),
  );
}

/** The opening tag of the New summary button. */
function newSummaryButton(html) {
  const match = html.match(/<button[^>]*>(?:(?!<\/button>).)*New summary<\/button>/s);
  assert.ok(match, "New summary button not found");
  return match[0];
}

const isDisabled = (button) => /\sdisabled(=|\s|>)/.test(button.split(">")[0]);

test("disabled while a run is going, with the reason in the row and the title", () => {
  for (const status of ["processing", "pending"]) {
    const html = render(status, ago(10_000));
    const button = newSummaryButton(html);
    assert.ok(isDisabled(button), `${status}: button should be disabled`);
    assert.match(button, /title="Writing now"/);
    assert.match(html, /Writing now/, "the reason is visible, not only a tooltip");
  }
});

test("enabled when nothing is running", () => {
  for (const status of ["ready", "partial", "failed"]) {
    const button = newSummaryButton(render(status, ago(10_000)));
    assert.ok(!isDisabled(button), `${status}: button should be enabled`);
  }
});

test("enabled with no summary at all", () => {
  assert.ok(!isDisabled(newSummaryButton(render("none", null))));
});

test("a run silent for longer than the server's window does not lock the reader out", () => {
  const button = newSummaryButton(render("processing", ago(STALLED_AFTER_MS + 1000)));
  assert.ok(!isDisabled(button), "a dead run must be restartable");
});

test("a run just inside the window is still treated as alive", () => {
  const button = newSummaryButton(render("processing", ago(STALLED_AFTER_MS - 5000)));
  assert.ok(isDisabled(button));
});

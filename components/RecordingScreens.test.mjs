/**
 * The screens after Stop, rendered for every way a recording can end (Record, 11 Nov 2026). Sam blocked the microphone mid-recording and it "just stopped": the
 * recording is kept and the screen says what happened, and says only what is TRUE at that point.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RecordingScreens } from "./RecordingScreens.tsx";
import { RECORD_COPY } from "../lib/recording-copy.ts";

const render = (state, reason) =>
  renderToStaticMarkup(createElement(RecordingScreens, { state, title: "T", clock: "12:48", reason, error: null, playHref: "/sources/x", onTryTranscribing() {}, onTrySaving() {}, onLeave() {} }))
    .replace(/&#x27;/g, "'");

test("pressing Stop explains nothing: that is what the reader asked for", () => {
  for (const state of ["transcribing", "failed", "not_saved"]) {
    const m = render(state, "stopped");
    for (const w of Object.values(RECORD_COPY.endNote)) assert.ok(!m.includes(w), `${state}: ${w}`);
  }
});

test("a microphone blocked or lost, or the two-hour cap, is NAMED, on every screen that can follow", () => {
  for (const reason of ["mic_blocked", "mic_lost", "limit"]) {
    for (const [state, tail] of [["transcribing", "transcribing"], ["failed", "saved"], ["not_saved", "here"]]) {
      const m = render(state, reason);
      assert.ok(m.includes(`${RECORD_COPY.endNote[reason]} ${RECORD_COPY.endTail[tail]}`), `${reason} on ${state}`);
    }
  }
});

test("'saved' is never said on the screen for a recording that was not saved", () => {
  for (const reason of ["mic_blocked", "mic_lost", "limit"]) {
    const m = render("not_saved", reason);
    assert.ok(m.includes(RECORD_COPY.endTail.here));
    assert.ok(!m.includes(RECORD_COPY.endTail.saved) && !m.includes(RECORD_COPY.endTail.transcribing), reason);
  }
});

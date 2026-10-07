import test from "node:test";
import assert from "node:assert/strict";
import { sourceTypeLabel, panelTitle, toolOfView, historySubtitle } from "./panel-view.ts";

test("source half comes from the kind and a recording is Record", () => {
  assert.equal(sourceTypeLabel("document"), "Document");
  assert.equal(sourceTypeLabel("audio"), "Audio/Video");
  assert.equal(sourceTypeLabel("video"), "Audio/Video");
  assert.equal(sourceTypeLabel("recording"), "Record");
});

test("header: source alone on welcome, tool then source after", () => {
  assert.equal(panelTitle("welcome", "document"), "Document");
  assert.equal(panelTitle("quiz", "document"), "Quiz · Document");
  assert.equal(panelTitle("flashcards", "document"), "Flashcards · Document");
  assert.equal(panelTitle("summary-home", "recording"), "Summary · Record");
  assert.equal(panelTitle("summary", "recording"), "Summary · Record");
  assert.equal(panelTitle("history", "document"), "History · Document");
});

test("welcome and history belong to no tool", () => {
  assert.equal(toolOfView("welcome"), null);
  assert.equal(toolOfView("history"), null);
  assert.equal(toolOfView("summary-home"), "summary");
});

test("history sentence follows the tool; flashcards do not claim replacement", () => {
  assert.match(historySubtitle("quiz"), /quiz made from this document\. Making a new one replaces the last\./);
  assert.match(historySubtitle("summary"), /summary made from this document\. Making a new one replaces the last\./);
  assert.doesNotMatch(historySubtitle("flashcards"), /replaces/);
});

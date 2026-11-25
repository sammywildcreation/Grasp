/**
 * Settings (25 Nov 2026, slice one): the sections, which of them are real, and which one a path is in.
 * The ruling pinned here: THREE sections. Notifications Settings and Subscription are out of v1 and must never come back by accident.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { SETTINGS_SECTIONS, SETTINGS_COPY, SETTINGS_ROOT, activeSectionId, isSettingsIndex } from "./settings.ts";

test("exactly three sections, in the ruled order, with the frame's labels", () => {
  assert.deepEqual(
    SETTINGS_SECTIONS.map((s) => s.label),
    ["Profile Settings", "General Settings", "Privacy & Security"],
  );
  assert.deepEqual(SETTINGS_SECTIONS.map((s) => s.id), ["profile", "general", "privacy"]);
});

test("Notifications and Subscription are not sections, and the words are nowhere in the list or its copy", () => {
  const all = JSON.stringify([SETTINGS_SECTIONS, SETTINGS_COPY]);
  assert.doesNotMatch(all, /notification|subscription|pricing|plans/i);
});

test("General and Profile are built (slices one and two); Privacy is listed but is not a route yet", () => {
  assert.deepEqual(
    SETTINGS_SECTIONS.map((s) => [s.id, s.built]),
    [["profile", true], ["general", true], ["privacy", false]],
  );
  for (const s of SETTINGS_SECTIONS) assert.ok(s.href.startsWith(`${SETTINGS_ROOT}/`));
});

test("the page's own words are the frame's", () => {
  assert.equal(SETTINGS_COPY.title, "Settings Page");
  assert.equal(SETTINGS_COPY.subtitle, "Manage your preferences and configure various options.");
});

test("which section a path is in: /settings is General (a desktop shows it there), a section is itself, elsewhere is none", () => {
  assert.equal(activeSectionId("/settings"), "general");
  assert.equal(activeSectionId("/settings/general"), "general");
  assert.equal(activeSectionId("/settings/profile"), "profile");
  assert.equal(activeSectionId("/settings/privacy"), "privacy");
  assert.equal(activeSectionId("/settings/privacy/password"), "privacy");
  assert.equal(activeSectionId("/home"), null);
  assert.equal(activeSectionId("/settingsx"), null);
  assert.equal(activeSectionId("/settings/generalx"), null);
  assert.equal(activeSectionId("/settings/privacyx"), null);
  assert.equal(activeSectionId("/library/settings"), null);
});

test("only /settings itself is the index (the phone's list)", () => {
  assert.equal(isSettingsIndex("/settings"), true);
  assert.equal(isSettingsIndex("/settings/general"), false);
  assert.equal(isSettingsIndex("/settings/"), false);
});

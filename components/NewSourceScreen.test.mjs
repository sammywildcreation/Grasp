/**
 * The New source screen after Sam's rulings of 14 Nov 2026 (NEW-SOURCE-DIFF.md): the underline tab bar, the pane header without Share, the disabled panel, the type
 * steps of the frames, Add text as the dark button, and the supporting-text colour moved from text/soft-400 (2.63:1) to text/sub-600 (7.13:1).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UploadTabs, UploadPaneHeader, SOURCE_TABS } from "./UploadTabs.tsx";
import { UploadPanel } from "./UploadPanel.tsx";
import { WelcomePanel, WELCOME_COPY } from "./WelcomePanel.tsx";
import { ActivityPills } from "./ActivityPills.tsx";
import { PasteText } from "./PasteText.tsx";

const root = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const html = (el) => renderToStaticMarkup(el);
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------------------------------------- the tab bar */

test("the tab bar is the frame's: FOUR tabs (Link is the fourth, 14 Nov), each with an icon and its label, an underline on the active one, and nothing else", () => {
  const h = html(createElement(UploadTabs, { value: "audio" }));
  assert.deepEqual([...h.matchAll(/role="tab"/g)].length, 4);
  assert.equal(text(h), "Document Audio &amp; video Record Link");
  assert.equal((h.match(/mask-image|class="[^"]*size-4\.5/g) ?? []).length >= 4, true, "an icon on each tab");
  assert.deepEqual(SOURCE_TABS.map((t) => [t.label, t.icon]), [["Document", "file-02"], ["Audio & video", "play-list"], ["Record", "mic-02"], ["Link", "link-05"]]);
  // Exactly one is selected, and it is the one asked for.
  assert.equal((h.match(/aria-selected="true"/g) ?? []).length, 1);
  assert.match(h, /aria-selected="true"[^>]*class="[^"]*border-orange-600 text-orange-600/);
  assert.match(h, /<button[^>]*aria-selected="false"[^>]*class="[^"]*border-transparent text-text-sub-600/);
});

test("the active tab is orange/600 (5.04:1), never the frame's #fb7237 (2.78:1), and the underline is the same step", () => {
  const src = read("components/UploadTabs.tsx");
  assert.ok(!/orange-400|orange-500|fb7237/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "no lighter orange in the code");
  assert.match(src, /2\.78:1/, "the divergence is recorded where the colour is chosen");
  assert.match(src, /5\.04:1/);
});

test("no chevron after a tab label: it would read as a menu that opens", () => {
  const h = html(createElement(UploadTabs, { value: "document" }));
  assert.ok(!/chevron|arrow-right-s|arrow-down/.test(h));
});

test("the tab bar is not a segmented control any more: no pill track, no weak ground", () => {
  const h = html(createElement(UploadTabs, { value: "document" }));
  assert.ok(!/bg-bg-weak-50|rounded-12 bg-bg/.test(h));
  assert.match(h, /border-b border-stroke-soft-200/);
});

/* --------------------------------------------------------------------------------------------- the pane header */

test("the pane header has the title and the one orange New source button, and NO Share", () => {
  const h = html(createElement(UploadPaneHeader));
  assert.equal(text(h), "Untitled New source");
  assert.match(h, /href="\/upload"/);
  assert.match(h, /bg-fill-primary[^"]*text-text-on-primary/, "New source is the orange button");
  assert.ok(!/share/i.test(h), "Share was removed (11 Nov) and stays removed");
  assert.match(h, /hidden[^"]*lg:flex/, "desktop only: below 1024px the top bar already names the screen");
});

/* ------------------------------------------------------------------------------------------ the disabled panel */

test("the panel names the source type and shows the three tools DISABLED, with a line that says what comes first", () => {
  for (const [tab, label] of [["document", "Document"], ["audio", "Audio/Video"], ["record", "Record"]]) {
    const h = html(createElement(UploadPanel, { tab }));
    assert.ok(text(h).startsWith(label), `${tab}: ${text(h).slice(0, 30)}`);
    assert.ok(text(h).includes("Good to see you. What should we work on?"));
    assert.ok(text(h).includes(WELCOME_COPY.subtitleNoSource));
    assert.ok(!text(h).includes(WELCOME_COPY.subtitle), "the invitation to pick is not shown when nothing can be picked");
    const buttons = [...h.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
    assert.equal(buttons.length, 3);
    for (const b of buttons) assert.match(b, /disabled=""/);
    assert.ok(/Quiz/.test(h) && /Flashcards/.test(h) && /Summary/.test(h));
  }
});

test("the panel has no ask box and no minimise control (7 Oct: not built, not even inert)", () => {
  const h = html(createElement(UploadPanel, { tab: "document" }));
  assert.ok(!/textarea|<input|Ask about|Ask anything|Quick|Beta|minimi/i.test(h));
});

test("the panel is desktop chrome: hidden until 1280px, where the source page's own panel lives", () => {
  assert.match(html(createElement(UploadPanel, { tab: "document" })), /class="hidden[^"]*xl:flex/);
});

test("the welcome elsewhere is unchanged: chips enabled and the invitation line, when there is a source", () => {
  const h = html(createElement(WelcomePanel));
  assert.ok(text(h).includes(WELCOME_COPY.subtitle));
  assert.ok(!/disabled=""/.test(h));
  const pills = html(createElement(ActivityPills, { selected: null }));
  assert.ok(!/disabled=""/.test(pills));
});

test("a disabled chip is the inactive look (weak ground, soft-400), where low contrast is doing its job", () => {
  const pills = html(createElement(ActivityPills, { selected: null, disabled: true }));
  assert.match(pills, /cursor-not-allowed[^"]*bg-bg-weak-50 text-text-soft-400/);
});

/* ---------------------------------------------------------------------------------------- Add text, and type */

test("Add text is the dark primary button, the same as Browse files, and the box is untouched", () => {
  const h = html(createElement(PasteText, { value: "a ".repeat(200), onChange: () => {}, onAdd: () => {} }));
  assert.match(h, /<button[^>]*class="[^"]*bg-bg-strong-950 text-text-white-0/);
  assert.ok(!/bg-fill-primary/.test(h), "not orange: New source is the only orange button");
  assert.match(h, /h-10\.5/);
});

test("the desktop Document heading is 28/32 (cal-2xl) and the supporting lines are 16/26 (body), as the frames draw them", () => {
  const up = read("components/DocumentUpload.tsx");
  assert.match(up, /text-cal-md font-display text-text-strong-950 sm:text-cal-2xl/);
  assert.ok(!/sm:text-cal-xl/.test(up));
  assert.match(up, /text-center text-ui-label text-text-sub-600 sm:text-body">/);
  assert.ok(!/sm:text-body-large/.test(up));
  assert.match(read("components/Recorder.tsx"), /<p className="-mt-2 text-center text-body text-text-sub-600">\{RECORD_COPY\.intro\}/);
});

test("the upload screen puts the pane header and the tabs ABOVE the body in every idle tab, and tells the shell which tab it is on", () => {
  const up = read("components/DocumentUpload.tsx");
  assert.equal((up.match(/\{chrome\}/g) ?? []).length, 4, "document, paste, audio, record and link each carry the chrome");
  assert.match(up, /onTabChange\?\.\(next\)/);
  assert.match(read("components/UploadShell.tsx"), /<UploadPanel tab=\{tab\} \/>/);
  assert.match(read("app/(app)/upload/page.tsx"), /<UploadShell initialTab=\{initialTab\} sample=\{sample\} \/>/); // CHANGED ON PURPOSE (1 Dec 2026): `sample`, see lib/sample.ts
});

/* -------------------------------------------------------------------- the supporting-text colour, everywhere */

/**
 * text/soft-400 is 2.63:1 on white. Where it did the job of SUPPORTING text it was moved to text/sub-600 (7.13:1). Where it marks something INACTIVE on purpose it
 * stays, because low contrast is the point: a disabled control, a placeholder, a dimmed state, an unavailable tile, a decorative dot, and icons beside text that says
 * what they mean. This pins the leftovers by file, so a NEW use of soft-400 has to be argued rather than slipped in, and a supporting line cannot drift back.
 */
const LEFT_ON_PURPOSE = {
  "components/ActivityPills.tsx": 1, // a disabled chip
  "components/AuthField.tsx": 2, // the field's leading icon, and its placeholder
  "components/AuthSubmit.tsx": 1, // disabled
  "components/Button.tsx": 2, // the disabled look, and `ghostSoft` (Back on All cards, ruled grey on purpose 10 Oct)
  "components/DocumentText.tsx": 1, // a bullet dot
  "components/GeneratingPanel.tsx": 1, // disabled
  "components/Input.tsx": 1, // placeholder (and its disabled ink, on the same line)
  "components/LinkBox.tsx": 1, // the round submit while the field is empty or a check is running (disabled)
  "components/LibraryList.tsx": 3, // the search field's icon and placeholder, and the empty state's icon tile
  "components/LibraryRow.tsx": 1, // the file-type icon
  "components/MediaMenu.tsx": 1, // a disabled item
  "components/MediaRange.tsx": 2, // disabled
  "components/MediaReader.tsx": 3, // disabled
  "components/ReadAloudBar.tsx": 2, // the muted state, and the `|` separators (aria-hidden)
  "components/Recorder.tsx": 4, // two status dots, the disabled Stop, the placeholder
  "components/Select.tsx": 1, // disabled
  "components/SettingsChrome.tsx": 1, // the Settings tab with nothing behind it (a disabled tab, not a link)
  "components/SettingsList.tsx": 1, // the phone list's row with nothing behind it (a disabled row, and its "Not available yet")
  "components/SocialButtons.tsx": 1, // disabled while the round trip starts
  "components/SourceBody.tsx": 2, // read aloud with no speech engine: the desktop button and the phone bar's copy of it
  "components/SourceBox.tsx": 3, // the "not available yet" tile
  "components/SourceCard.tsx": 2, // the cover's icon and the type icon
  "components/SourceHistory.tsx": 1, // an icon tile
  "components/SourceSearch.tsx": 4, // the field's icon, its placeholder, two disabled steppers
};

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.tsx$/.test(e.name)) yield p;
  }
}

test("text/soft-400 is left only where low contrast is the point; every other use is text/sub-600 (pinned by file)", () => {
  const found = {};
  for (const base of ["app", "components"]) {
    for (const file of walk(new URL(base, root).pathname)) {
      const rel = path.relative(new URL(".", root).pathname, file);
      if (rel.includes("styleguide")) continue;
      const lines = fs.readFileSync(file, "utf8").split("\n").filter((l) => /text-soft-400/.test(l) && !/^\s*(\*|\/\/|\/\*)/.test(l));
      if (lines.length) found[rel] = lines.length;
    }
  }
  assert.deepEqual(found, LEFT_ON_PURPOSE);
});

test("the supporting lines that moved are on text/sub-600 now (the ones Sam named, and the ones found by the sweep)", () => {
  const checks = [
    ["components/DocumentUpload.tsx", /text-ui-label text-text-sub-600 sm:text-body/],
    ["components/ProcessingState.tsx", /text-body-large font-sans text-text-sub-600/],
    ["components/EmptyState.tsx", /text-body-large font-sans text-text-sub-600/],
    ["components/SourceCard.tsx", /text-caption text-text-sub-600">\{label\}/],
    ["components/SourceIndex.tsx", /text-caption text-text-sub-600">\{note\}/],
    ["components/AccountMenu.tsx", /truncate text-caption text-text-sub-600/], // the account email, moved here from Sidebar.tsx with the row (25 Nov 2026)
    ["components/Sidebar.tsx", /text-caption font-light text-text-sub-600/], // the "Recent" caption
    ["components/LibraryRow.tsx", /bg-bg-weak-50 px-2 py-0\.5 text-caption text-text-sub-600/],
    ["components/LibraryList.tsx", /text-caption text-text-sub-600">\{group\.label\}/],
    ["components/SidebarNav.tsx", /: "text-text-sub-600 hover:bg-hover-weak"/],
    ["components/OtpForm.tsx", /text-small text-text-sub-600">\s*\{authCopy\.verify\.expiredHint\}/],
    ["components/Recorder.tsx", /normal-case text-text-sub-600">\{RECORD_COPY\.subjectOptional\}/],
    ["app/(app)/home/page.tsx", /mt-2\.5 text-center text-body-large text-text-sub-600/],
  ];
  for (const [f, re] of checks) assert.match(read(f), re, f);
  // The row menu's trigger is a working control, so it is sub-600 and strengthens on hover.
  assert.match(read("components/LibraryRow.tsx"), /text-text-sub-600 transition-colors hover:bg-hover-weak hover:text-text-strong-950 md:size-6/);
});

test("the token itself is unchanged: soft-400 is still #99a0ae in light, because inactive things still use it", () => {
  const css = read("app/globals.css");
  assert.match(css, /--text-soft-400: #99a0ae;/);
  assert.match(css, /--text-sub-600: #525866;/);
});

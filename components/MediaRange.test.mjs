/**
 * The menu in the player bar and the range a reader picks (10 Nov 2026; AUDIO-VIDEO-UI.md 2.5 and 2.6; Sam's frames `Audio Edit` and
 * `Audio Trim Audio`). Part one: the menu, choosing the range, and remembering it. What a range scopes (generation) is part two.
 *
 * The behaviours that need a pointer and a layout engine (dragging, the menu floating over the scrubber) were driven in a real browser
 * against the style guide; what is held here is what can be held without one, and the wiring that makes the browser's result true.
 */
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaReader } from "./MediaReader.tsx";
import { RangeHandles, RangeRow } from "./MediaRange.tsx";
import { draftOf, typed } from "../lib/media-range.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const DURATION = 80_000;
const SEGMENTS = Array.from({ length: 6 }, (_, i) => ({ id: i, text: `Spoken line number ${i + 1}.`, start_ms: i * 12_000, end_ms: i * 12_000 + 11_000 }));
const CHAPTERS = [
  { title: "First chapter heading", start_ms: 0, end_ms: 30_000, description: "The first stretch." },
  { title: "Second chapter heading", start_ms: 30_000, end_ms: 80_000, description: "The second stretch." },
];
const noop = async () => ({ ok: true });
const reader = (props = {}) =>
  renderToStaticMarkup(
    createElement(MediaReader, { audioUrl: null, durationMs: DURATION, segments: SEGMENTS, chapters: CHAPTERS, noun: "audio", ...props }),
  );
const attr = (markup, re) => markup.match(re)?.[1];

/* ------------------------------------------------------------------------------------------------------ the menu */

test("the dots are in the player bar and open a menu; a reader given neither a range nor a delete offers no menu at all", () => {
  const withBoth = reader({ range: { applied: null, onApply: noop, onClear: noop }, onDelete: () => {} });
  assert.match(withBoth, /aria-haspopup="menu"[^>]*aria-expanded="false"[^>]*aria-label="More options"|aria-label="More options"[^>]*aria-haspopup="menu"/);
  assert.ok(withBoth.includes("/icons/more-vertical.svg") || /mask-image:url\(\/icons\/more-vertical\.svg\)/.test(withBoth), "the vertical dots, not the dot grid");
  assert.ok(!/aria-haspopup="menu"/.test(reader()), "nothing to offer, so no control that opens nothing");
});

test("the menu has EXACTLY two items, in order: Select Part, then Delete in red with the trash", () => {
  const menu = read("./MediaMenu.tsx");
  const labels = [...menu.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, ["Select Part", "Delete"]);
  assert.match(menu, /key: "select", label: "Select Part", icon: "scissor"/);
  assert.match(menu, /key: "delete", label: "Delete", icon: "delete-02", danger: true/);
  assert.match(menu, /item\.danger \? "text-state-error-text" : "text-text-strong-950"/, "Delete in red: the token Library's Delete uses");
  for (const icon of ["scissor", "delete-02"]) {
    assert.ok(read(`../public/icons/${icon}.svg`).includes("currentColor"), `${icon}.svg takes its colour from the token`);
    assert.ok(!/#[0-9A-Fa-f]{6}/.test(read(`../public/icons/${icon}.svg`).replace(/id="[^"]*"/g, "")), `${icon}.svg carries no baked-in colour`);
  }
  assert.ok(read("./Icon.tsx").includes('| "scissor"') && read("./Icon.tsx").includes('| "delete-02"'));
});

test("the menu is a menu: it closes on Escape and on a press outside, and arrow keys move between its items", () => {
  const menu = read("./MediaMenu.tsx");
  assert.match(menu, /e\.key === "Escape"/);
  assert.match(menu, /document\.addEventListener\("pointerdown", onPointerDown\)/);
  assert.match(menu, /root\.current\?\.contains\(e\.target as Node\)/);
  assert.match(menu, /e\.key === "ArrowDown"[\s\S]*e\.key === "ArrowUp"/);
  assert.match(menu, /role="menu"/);
  assert.match(menu, /role="menuitem"/);
  assert.match(menu, /trigger\.current\?\.focus/, "focus goes back to the dots");
});

test("THE MENU STAYS ABOVE THE SCRUBBER: the box round the dots has its own z-index and no transform", () => {
  // Found in a browser, not by a test: a transform made the box its own stacking context, so the menu's own z-index only ordered it
  // INSIDE that box and the later, positioned scrubber painted over it and swallowed the clicks on Select Part.
  const src = read("./MediaReader.tsx");
  // CHANGED ON PURPOSE (10 Nov 2026, the video player overlays its controls and pins): there are two menus now, the audio bar's (exactly as it was) and the video stage's, on the picture. Both need the same property.
  const at = src.lastIndexOf("<MediaMenu");
  const wrapper = src.slice(src.lastIndexOf("<div", at), at);
  assert.match(wrapper, /className="absolute inset-y-0 right-0 z-20 flex items-center"/, "the audio bar's box");
  assert.ok(!/translate|transform/.test(wrapper), "no transform here");
  const onPicture = src.indexOf("<MediaMenu\n                    onPicture");
  const pictureBox = src.slice(src.lastIndexOf("<div", onPicture), onPicture);
  // CHANGED ON PURPOSE (10 Nov 2026): the box also carries the pointer-events class (`hit`), so it is a template literal.
  assert.match(pictureBox, /className=\{`relative z-20 \$\{hit\}`\}/, "the video stage's box has its own z-index too");
  assert.ok(!/translate|transform/.test(pictureBox), "and no transform");
  assert.match(read("./MediaMenu.tsx"), /absolute top-full right-0 z-30/, "and the menu is above its own box");
});

test("the menu is drawn as the frame draws it", () => {
  const menu = read("./MediaMenu.tsx");
  assert.match(menu, /flex w-44 flex-col gap-1 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-2 shadow-\[0_16px_32px_-12px_rgba\(0,0,0,0\.1\)\]/, "a white card, 8px in, 4px between, the frame's shadow");
  assert.match(menu, /flex w-full items-center gap-2 rounded-8 p-2 text-left text-onest-regular-xs/, "an item: 8px in, a 20px icon, 14/20 text");
  assert.match(menu, /hover:bg-bg-soft-200 focus-visible:bg-bg-soft-200/, "the frame's highlighted row (bg/soft-200) is the hover and the focus");
  assert.match(menu, /<Icon name=\{item\.icon\} className="size-5 shrink-0" \/>/);
});

/* ------------------------------------------------------------------------------------------ the range, on screen */

test("a source with no range shows NO handles and NO row: nothing implies a range that is not there", () => {
  const html = reader({ range: { applied: null, onApply: noop, onClear: noop }, onDelete: () => {} });
  assert.ok(!html.includes("data-range-row") && !html.includes("data-range-handle"));
});

test("A REMEMBERED RANGE IS NEVER HIDDEN STATE: on first render the handles are on the scrubber and the From/To row is showing", () => {
  const html = reader({ range: { applied: { startMs: 20_000, endMs: 50_000 }, onApply: noop, onClear: noop } });
  assert.ok(html.includes("data-range-row"), "the row");
  assert.equal([...html.matchAll(/data-range-handle="(from|to)"/g)].map((m) => m[1]).join(), "from,to", "both handles");
  assert.ok(html.includes("data-range-chosen"), "the chosen stretch drawn between them");
  const values = [...html.matchAll(/<input[^>]*value="([^"]*)"[^>]*>/g)].map((m) => m[1]).filter((v) => /:/.test(v));
  assert.deepEqual(values, ["0:20", "0:50"], "the fields say where the handles are");
  assert.ok(html.indexOf("data-range-row") > html.indexOf('aria-label="Position in the audio"'), "the row is under the scrubber");
});

test("a range scopes generation and NOTHING ELSE: every chapter and every line of the transcript stays on screen", () => {
  for (const initialTab of ["chapters", "transcripts"]) {
    const html = reader({ initialTab, range: { applied: { startMs: 20_000, endMs: 50_000 }, onApply: noop, onClear: noop } });
    if (initialTab === "chapters") for (const c of CHAPTERS) assert.ok(html.includes(c.title), `${c.title} is still shown`);
    else for (const s of SEGMENTS) assert.ok(html.includes(s.text), `${s.text} is still shown`);
  }
  const whole = reader({ initialTab: "transcripts" });
  const ranged = reader({ initialTab: "transcripts", range: { applied: { startMs: 20_000, endMs: 50_000 }, onApply: noop, onClear: noop } });
  const lines = (h) => [...h.matchAll(/<li /g)].length;
  assert.equal(lines(ranged), lines(whole), "the same number of rows");
});

test("the handles sit where the fields say, as a share of the track, and the chosen stretch spans exactly between them", () => {
  const html = reader({ range: { applied: { startMs: 20_000, endMs: 50_000 }, onApply: noop, onClear: noop } });
  const lefts = [...html.matchAll(/data-range-handle="(?:from|to)"[^>]*style="left:([\d.]+)%"/g)].map((m) => Number(m[1]));
  assert.deepEqual(lefts, [25, 62.5], "20 s and 50 s of 80 s");
  assert.match(html, /data-range-region[^>]*style="left:calc\(25% - 3px\);width:calc\(37\.5% \+ 6px\)"/, "the region runs from the first handle to the second");
});

test("the layer over the scrubber ignores the pointer and only the handles take it, so pressing the track still seeks", () => {
  const html = reader({ range: { applied: { startMs: 20_000, endMs: 50_000 }, onApply: noop, onClear: noop } });
  assert.match(html, /data-range-track[^>]*class="pointer-events-none absolute inset-x-2 inset-y-0"|class="pointer-events-none absolute inset-x-2 inset-y-0"[^>]*data-range-track/);
  assert.equal([...html.matchAll(/pointer-events-auto/g)].length, 2, "just the two handles");
  assert.ok(html.includes('type="range"') && html.includes("disabled") === html.includes("disabled"), "the scrubber is still the same native control");
  assert.match(read("./MediaReader.tsx"), /aria-label=\{words\.positionLabel\}/, "and still named as it was");
});

test("a handle is a slider: named, with its limits, its value clamped to the file, and keys that move it", () => {
  const draft = typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "9:00");
  const html = renderToStaticMarkup(createElement(RangeHandles, { draft, trackSpanMs: DURATION, boundMs: DURATION, onDrag() {} }));
  assert.match(html, /role="slider"/);
  assert.match(html, /aria-label="Part starts at"/);
  assert.match(html, /aria-label="Part ends at"/);
  assert.equal(attr(html, /data-range-handle="to"[^>]*aria-valuemax="(\d+)"/), "80000");
  assert.equal(attr(html, /data-range-handle="to"[^>]*aria-valuenow="(\d+)"/), "80000", "a time typed past the end is not a position past it");
  assert.equal(attr(html, /data-range-handle="to"[^>]*aria-valuetext="([^"]+)"/), "1:20");
  assert.equal(attr(html, /data-range-handle="from"[^>]*aria-valuetext="([^"]+)"/), "0:20");
  const src = read("./MediaRange.tsx");
  assert.match(src, /e\.shiftKey \? 10_000 : 1000/, "a second, or ten with Shift");
  assert.match(src, /setPointerCapture/, "a drag keeps the pointer");
  assert.match(src, /touch-none/, "and a finger drags it instead of scrolling the page");
});

test("two handles that have crossed (a typed pair) still draw a region of positive width", () => {
  const draft = typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "0:10");
  const html = renderToStaticMarkup(createElement(RangeHandles, { draft, trackSpanMs: DURATION, boundMs: DURATION, onDrag() {} }));
  assert.match(html, /left:calc\(12\.5% - 3px\);width:calc\(12\.5% \+ 6px\)/);
});

/* ------------------------------------------------------------------------------------------------------ the row */

const row = (over = {}) =>
  renderToStaticMarkup(
    createElement(RangeRow, {
      draft: draftOf({ startMs: 20_000, endMs: 50_000 }),
      onChange() {}, onSettle() {}, onApply() {}, onClear() {},
      durationMs: DURATION, canApply: true, saving: false, failed: false, noun: "audio",
      ...over,
    }),
  );
const buttonOf = (html, label) => html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}(?:(?!</button>).)*</button>`))?.[0] ?? "";

test("the row is From*, To*, Select Part (orange), Clear (muted): both times required", () => {
  const html = row();
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.ok(/From\s*\*/.test(text) && /To\s*\*/.test(text), "both labelled, with the required asterisk");
  assert.equal([...html.matchAll(/ required=""/g)].length, 2, "and both required to the browser as well");
  assert.match(html, /text-state-error-base/, "the asterisk in the ratified required red");
  assert.ok(html.indexOf("Select Part") < html.indexOf("Clear"), "in the frame's order");
  assert.match(buttonOf(html, "Select Part"), /text-orange-600/, "orange, in the step that reads as text on white (500 is 3.16:1)");
  assert.match(buttonOf(html, "Clear"), /text-text-sub-600/, "muted");
  assert.match(buttonOf(html, "Clear"), /\/icons\/cancel-01\.svg/, "with the cancel mark");
});

test("Select Part is live only when there is something to apply; Clear is always there", () => {
  assert.ok(!/disabled=""/.test(buttonOf(row({ canApply: true }), "Select Part")));
  assert.ok(/disabled=""/.test(buttonOf(row({ canApply: false }), "Select Part")));
  assert.ok(/disabled=""/.test(buttonOf(row({ canApply: true, saving: true }), "Select Part")), "not while it is being saved");
  assert.ok(!/disabled=""/.test(buttonOf(row({ canApply: false }), "Clear")));
  assert.ok(/disabled=""/.test(buttonOf(row({ saving: true }), "Clear")), "not twice at once");
});

test("when the pair is wrong a line says which way; half a time says nothing; a failed save says so", () => {
  const alert = (html) => html.match(/role="alert"[^>]*>([^<]*)</)?.[1];
  assert.equal(alert(row()), undefined, "a good range is not scolded");
  assert.equal(alert(row({ draft: typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "0:20") })), "To has to be after From.");
  assert.equal(alert(row({ draft: typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "9:00") })), "That reaches past the end of the audio.");
  assert.equal(alert(row({ draft: typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "1:") })), undefined, "half-typed: nothing to say yet");
  assert.equal((alert(row({ failed: true })) ?? "").replace("&#x27;", "'"), "Couldn't save that part. Try again.");
  assert.equal(alert(row({ noun: "video", draft: typed(draftOf({ startMs: 20_000, endMs: 50_000 }), "to", "9:00") })), "That reaches past the end of the video.");
});

test("a field is settled when it loses focus, in the row itself, and Select Part is OFFERED by the reader", () => {
  assert.match(read("./MediaRange.tsx"), /onBlur=\{\(\) => onSettle\(field\)\}/, "half a time goes back to its handle's time on blur");
  assert.match(read("./MediaReader.tsx"), /onSelectPart=\{range \? chooseRange : undefined\}/, "the menu's Select Part opens the range");
  assert.match(read("./MediaReader.tsx"), /selectPartDisabled=\{durationMs === null \|\| durationMs <= 0\}/, "and is off for a source whose length is not known");
});

test("the row reads the draft the handles read: one draft, not two copies", () => {
  const src = read("./MediaReader.tsx");
  assert.match(src, /onChange=\{\(field, text\) => setDraft\(\(d\) => \(d \? typed\(d, field, text\) : d\)\)\}/);
  assert.match(src, /onDrag=\{\(handle, ms\) => setDraft\(\(d\) => \(d \? dragged\(d, handle, ms, durationMs\) : d\)\)\}/);
  assert.match(src, /onSettle=\{\(field\) => setDraft\(\(d\) => \(d \? settled\(d, field\) : d\)\)\}/);
  assert.equal([...src.matchAll(/useState<RangeDraft/g)].length, 1, "one draft");
});

test("Select Part starts from the whole file, applies a real range, and does not apply what is already applied or the whole file as if it were a range", () => {
  const src = read("./MediaReader.tsx");
  assert.match(src, /setDraft\(\(d\) => d \?\? fullDraft\(durationMs\)\)/);
  assert.match(src, /canApply = readyDraft\?\.kind === "ready" && !sameRange\(readyDraft\.range, applied \?\? fullLength\)/);
  assert.match(src, /if \(result\.ok\) setApplied\(readyDraft\.range\);\s+else setSaveFailed\(true\);/, "a range that did not save is not shown as applied");
  assert.match(src, /if \(!result\.ok\) \{\s+setSaveFailed\(true\);\s+return;\s+\}/, "and a Clear that did not save leaves it in place");
  assert.match(src, /setApplied\(null\);\s+setChoosing\(false\);\s+setDraft\(null\);/, "Clear puts the media back to full length: no handles, no row");
});

/* ---------------------------------------------------------------------------------------------- the wiring */

test("the live wrapper saves and forgets the range with the server action, and the player imports nothing that talks to the server", () => {
  const live = read("./MediaReaderLive.tsx");
  assert.match(live, /import \{ deleteSource, setSourceRange \} from "@\/app\/\(app\)\/actions";/);
  // CHANGED ON PURPOSE (10 Nov 2026, part two): after a save the page is fetched again so the panels (the scope picker) follow the range.
  assert.match(live, /const saved = await setSourceRange\(sourceId, r\);\s+if \(saved\.ok\) router\.refresh\(\);\s+return \{ ok: saved\.ok \};/);
  assert.match(live, /const saved = await setSourceRange\(sourceId, null\);\s+if \(saved\.ok\) router\.refresh\(\);\s+return \{ ok: saved\.ok \};/);
  assert.ok(!/actions/.test(read("./MediaReader.tsx") + read("./MediaMenu.tsx") + read("./MediaRange.tsx")), "no server import in the three view files");
});

test("Delete is the Library's delete: the SAME dialog, the SAME action, the same cascade, and it lands in the Library", () => {
  const live = read("./MediaReaderLive.tsx");
  assert.match(live, /import \{ DeleteSourceDialog \} from "\.\/DeleteSourceDialog";/);
  assert.match(read("./LibraryList.tsx"), /import \{ DeleteSourceDialog \} from "\.\/DeleteSourceDialog";/, "the Library uses the one it uses");
  assert.match(live, /const result = await deleteSource\(source\.id\);/);
  assert.match(read("./LibraryList.tsx"), /await deleteSource\(source\.id\)/, "the same action");
  const actions = read("../app/(app)/actions.ts");
  assert.equal([...actions.matchAll(/export async function deleteSource\b/g)].length, 1, "there is one delete, not a second, lighter one");
  // CHANGED ON PURPOSE (10 Nov 2026, video): a video's file is remembered in this tab (`lib/local-media.ts`); deleting its source forgets it before leaving.
  assert.match(live, /if \(!result\.ok\) return result;\s+forgetLocalFile\(sourceId\);\s+setConfirming\(false\);\s+router\.push\("\/library"\);\s+router\.refresh\(\);/, "afterwards the reader lands in the Library, and the sidebar is refreshed");
  assert.match(live, /onDelete=\{deleteSubject \? \(\) => setConfirming\(true\) : undefined\}/, "the menu only ASKS: the dialog confirms");
  assert.equal(sha(read("./DeleteSourceDialog.tsx")), "28e3be564158fcd267ee1e171ef915ad4f647998912aa4b1df8302bbdc8ed8be", "the dialog is exactly the Library's, untouched");
});

test("the page hands the live wrapper the range the source remembers and the subject the dialog names", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  // CHANGED ON PURPOSE (10 Nov 2026, video): the select also reads `thumbnail_path` (a video's picture), between the range and created_at.
  assert.match(page, /range_start_ms, range_end_ms, thumbnail_path, created_at/, "read with the source, in the same round trip");
  assert.match(page, /const pickedPart = noun \? rangeFromColumns\(source\.range_start_ms, source\.range_end_ms\) : null;/);
  assert.match(page, /appliedRange=\{pickedPart\}/, "the player and the picker read the one value");
  assert.match(page, /\.\.\.\(activity \? \[\{ kind: "summary" \}\] : \[\]\)/);
  assert.match(page, /\.\.\.\(quizActivity \? \[\{ kind: "quiz" \}\] : \[\]\)/);
  assert.match(page, /\.\.\.\(flashcardsActivity \? \[\{ kind: "flashcards" \}\] : \[\]\)/);
  assert.match(page, /has_transcript: Boolean\(transcript\)/, "a transcript is not an activity, and the dialog must still name it");
  // CHANGED ON PURPOSE (10 Nov 2026, video): the dialog's subject carries the source's own kind (audio or video), not a literal.
  assert.match(page, /kind: source\.kind,\s+title: source\.title/);
});

test("the action refuses a range the table would refuse, with the same function the screen uses, and says 'saved' only over a row that changed", () => {
  const a = read("../app/(app)/actions.ts");
  const fn = a.slice(a.indexOf("export async function setSourceRange"), a.indexOf("export async function startExtraction"));
  // CHANGED ON PURPOSE (10 Nov 2026, video): timed media, which is audio and video: both have a transcript and a length.
  assert.match(fn, /!isTimedKind\(source\.kind\)/, "audio and video only");
  assert.match(fn, /checkRange\(range\.startMs, range\.endMs, \(source\.duration_ms as number \| null\) \?\? null\)/, "checked against the length on the row");
  assert.match(fn, /range_start_ms: range\?\.startMs \?\? null, range_end_ms: range\?\.endMs \?\? null/, "null clears both");
  assert.match(fn, /if \(!data \|\| data\.length === 0\) return \{ ok: false/, "a write RLS refused is not 'saved'");
  assert.match(fn, /getClaims/, "signed in");
});

test("the migration adds exactly two nullable columns and the constraint, and nothing else", () => {
  const files = readdirSyncSafe("../supabase/migrations").filter((f) => f.endsWith("_source_range.sql"));
  assert.equal(files.length, 1);
  const sql = read(`../supabase/migrations/${files[0]}`);
  const code = sql.replace(/--.*$/gm, "");
  assert.match(code, /add column range_start_ms integer,\s+add column range_end_ms integer,/);
  assert.match(code, /range_start_ms >= 0/);
  assert.match(code, /range_end_ms > range_start_ms/);
  assert.match(code, /duration_ms is not null\s+and range_end_ms <= duration_ms/);
  assert.equal([...code.matchAll(/\balter table\b/g)].length, 1, "one alter");
  assert.ok(!/create (table|policy|function|trigger)|drop /.test(code), "no new table, no policy, no function, no drop");
});

test("THE DOCUMENT READER IS UNTOUCHED: nothing about the menu or the range reaches it", () => {
  for (const f of ["./SourceBody.tsx", "./PdfDocument.tsx", "./DocumentText.tsx", "./ReadingHighlight.tsx", "./PageSelect.tsx", "./DocumentUpload.tsx"]) {
    const src = read(f);
    assert.ok(!/media-range|MediaMenu|MediaRange|range_start_ms|setSourceRange/.test(src), `${f} knows nothing of the range`);
  }
  // The same pinned hashes as the pin's test: the document branch of SourceBody, PdfDocument, DocumentText.
  const body = read("./SourceBody.tsx");
  const a = body.indexOf("            {media ?? (");
  const b = body.indexOf("              </>\n            )}", a) + "              </>\n            )}".length;
  // CHANGED ON PURPOSE (14 Nov 2026, supporting text colour): the "Page N" label in this branch moved from text/soft-400 (2.63:1) to text/sub-600 (7.13:1), Sam's ruling that
  // the grey is the design system's and not a drift. Colour only; no structure moved.
  // CHANGED ON PURPOSE (13 Nov 2026, pasted text): see MediaReaderPin.test.mjs. The branch's one label is `{numberedParts ? "Part" : "Page"}`; same markup for a document.
  // CHANGED ON PURPOSE (2 Dec 2026, the position-aware extractor): DocumentText takes the extractor's `headings` (the lines it judged to be headings) and the branch hands it `p.headings`; with none given both behave exactly as before.
  assert.equal(sha(body.slice(a, b)), "fe0dc3455500c31396ee168d5ba4fc45649b150bf15dcd0e69a5662c660aa446");
  // CHANGED ON PURPOSE 23 Nov 2026: PdfDocument gained the load states; see lib/pdf-load.test.mjs.
  assert.equal(sha(read("./PdfDocument.tsx")), "6f088e7741f9b4ab74369da02e2fe04eed90b47347c2951534596f6f30cb59af");
  assert.equal(sha(read("./DocumentText.tsx")), "12e4cfe4db876a7188bd65059ffed9149675802a38010828e3ec3337ae0def33");
  const actions = read("../app/(app)/actions.ts");
  assert.match(actions, /const path = `\$\{String\(user\.sub\)\}\/\$\{source\.id\}\/original\.\$\{upload\.ext\}`;/, "a document's upload is as it was");
});

function readdirSyncSafe(rel) {
  return readdirSync(new URL(rel, import.meta.url));
}
import { readdirSync } from "node:fs";

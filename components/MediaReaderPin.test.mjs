/**
 * The player and the Chapters/Transcripts tabs are PINNED at the top of an audio source's pane, and the lists scroll under them
 * (Sam, 9 Nov 2026). Audio is verified end to end, so what this holds is the shape of the change: ONE wrapper round the first two
 * things, everything else where it was, a ground that cannot show text through, a top that clears the page header, rows that clear the
 * pinned area when scrolled to, and the document reader not touched at all.
 */
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaReader } from "./MediaReader.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const SEGMENTS = [
  { id: 0, text: "First thing said.", start_ms: 0, end_ms: 4000 },
  { id: 1, text: "Second thing said.", start_ms: 4000, end_ms: 9000 },
];
const CHAPTERS = [{ title: "Why proof matters", start_ms: 0, end_ms: 9000, description: "What it covers." }];
const html = (props = {}) =>
  renderToStaticMarkup(createElement(MediaReader, { audioUrl: "https://x/a.webm", durationMs: 9000, segments: SEGMENTS, chapters: CHAPTERS, noun: "audio", ...props }));

/** The markup between the opening tag of the element carrying `marker` and its matching close, by counting divs. */
function inside(markup, marker) {
  const at = markup.indexOf(marker);
  assert.ok(at >= 0, `${marker} is rendered`);
  const open = markup.lastIndexOf("<div", at);
  let depth = 0;
  const tag = /<div\b|<\/div>/g;
  tag.lastIndex = open;
  for (let m; (m = tag.exec(markup)); ) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return markup.slice(open, m.index + 6);
  }
  throw new Error("unbalanced");
}

test("the PLAYER and the TABS are inside the pinned wrapper; the lists, the notice and the page are not", () => {
  const markup = html({ notice: createElement("p", null, "NOTICE-TEXT") });
  const pinned = inside(markup, "data-media-pin");
  assert.ok(pinned.includes("<audio") === false, "the audio element is not part of what is pinned (it has no box)");
  assert.ok(pinned.includes('aria-label="Play"') && pinned.includes('aria-label="Back 5 seconds"'), "the transport is pinned");
  assert.ok(pinned.includes('type="range"'), "and the scrubber");
  assert.ok(pinned.includes('role="tablist"') && pinned.includes("Chapters") && pinned.includes("Transcripts"), "and the tab pair");
  assert.ok(!pinned.includes("<ol"), "the list is NOT pinned: it is what scrolls under");
  assert.ok(!pinned.includes("Why proof matters"), "no chapter is pinned");
  assert.ok(!pinned.includes("NOTICE-TEXT"), "the notice about the file scrolls away with the content");
  assert.ok(markup.includes("NOTICE-TEXT") && markup.indexOf("NOTICE-TEXT") < markup.indexOf("data-media-pin"), "and it is above the pinned area, where it was");
  assert.ok(markup.indexOf("<ol") > markup.indexOf("data-media-pin") + pinned.length - 10, "the list comes after the pinned area");
});

test("the title is NOT pinned and is not duplicated here: the page header carries it", () => {
  const src = read("./MediaReader.tsx");
  const props = src.slice(src.indexOf("export function MediaReader({"), src.indexOf("}) {", src.indexOf("export function MediaReader({")));
  assert.ok(!/\btitle\b/.test(props), "the reader is not given the source's title, so it cannot pin it");
  assert.ok(!/<header|<h1/.test(src), "and renders no heading of its own (chapter titles are h2s inside the list)");
  assert.ok(!/title/.test(html().slice(0, html().indexOf("data-media-pin"))), "nothing above the pinned area names the source");
});

test("the pinned ground is SOLID and is the pane's own token, so nothing scrolls through it in either theme", () => {
  const pinned = inside(html(), "data-media-pin");
  const classes = pinned.slice(0, pinned.indexOf(">")).match(/class="([^"]*)"/)[1];
  assert.match(classes, /\bbg-bg-white-0\b/, "bg/white-0: the same ground as the pane, light and dark");
  assert.ok(!/bg-transparent|bg-bg-white-0\/|\/\d+\b.*bg-bg/.test(classes), "no transparency");
  assert.match(classes, /\bz-5\b/, "above the rows");
  const header = read("./SourceBody.tsx");
  assert.match(header, /sticky top-0 z-10 hidden/, "and below the page header, which is z-10");
});

test("it is STICKY, from the top of the pane; from lg it sits under the page header, and only where there is room", () => {
  const classes = inside(html(), "data-media-pin").match(/class="([^"]*)"/)[1];
  assert.ok(classes.includes("[@media(min-height:560px)]:sticky"), "sticky");
  assert.ok(classes.includes("[@media(min-height:560px)]:top-0"), "from the top of the pane below lg, where the title is outside the scroller");
  assert.ok(classes.includes("lg:[@media(min-height:560px)]:top-[calc(var(--source-header-h,16px)_-_16px)]"), "from lg, under the header");
  assert.ok(/min-height:560px/.test(classes) && !/(^|\s)sticky(\s|$)/.test(classes), "never unconditionally: in a short window a pinned player would leave a sliver for the list");
});

// CHANGED ON PURPOSE (11 Nov 2026, the From/To row no longer pins): this replaces "with a range showing, the pinned area ... asks for a TALLER window, 760px". The From/To row no longer pins, so a range changes
// nothing about WHETHER the block pins: one rule, a window 560px tall, with or without a range.
test("a range does not change when the player pins: the same 560px rule, and the special case is gone", () => {
  const withRange = { range: { applied: { startMs: 1000, endMs: 5000 }, onApply: async () => ({ ok: true }), onClear: async () => ({ ok: true }) }, durationMs: 9000 };
  const plain = inside(html(), "data-media-pin").match(/class="([^"]*)"/)[1];
  const ranged = inside(html(withRange), "data-media-pin").match(/class="([^"]*)"/)[1];
  assert.equal(ranged, plain, "the pinned block's classes are the same with and without a range");
  assert.ok(ranged.includes("[@media(min-height:560px)]:sticky"), "it pins in a 560px window, range or not");
  assert.ok(!/760/.test(ranged), "no taller window is asked for");
  assert.ok(!/760|PIN_WITH_RANGE/.test(read("./MediaReader.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), "the constant and the number are gone from the code");
});

test("THE FROM/TO ROW IS NOT PINNED: it follows the pinned block and scrolls away with the list, while the handles stay on the pinned scrubber", () => {
  const withRange = { range: { applied: { startMs: 1000, endMs: 5000 }, onApply: async () => ({ ok: true }), onClear: async () => ({ ok: true }) }, durationMs: 9000 };
  const m = html(withRange);
  const pinned = inside(m, "data-media-pin");
  assert.ok(!/aria-label="From"|>From</.test(pinned) && !/Select Part|>Clear</.test(pinned.replace(/aria-label="More options"/, "")), "no From/To field, no Apply and no Clear inside the pinned block");
  // The handles (the two orange stops on the scrubber) ARE inside it: the range is obvious without the fields.
  assert.match(pinned, /Part starts at/, "the start handle is on the pinned scrubber");
  assert.match(pinned, /Part ends at/, "and the end handle");
  // The row exists, after the pinned block, before the tabs' list.
  const after = m.slice(m.indexOf("data-media-pin") + pinned.length);
  assert.match(after, /From/, "the From/To row is rendered, outside the pinned block");
});

test("pressing Select Part brings the unpinned row into view, and an applied range on load does not move the page", () => {
  const src = read("./MediaReader.tsx");
  assert.match(src, /useEffect\(\(\) => \{\s+if \(choosing\) rangeRowRef\.current\?\.scrollIntoView\(\{ block: "nearest" \}\);\s+\}, \[choosing\]\);/);
  assert.match(src, /<div ref=\{rangeRowRef\} style=\{rowScroll\}/, "and it clears the pinned block when it lands (the same margin every row has)");
});

test("the 16px taken off the header offset is the 16px of air SourceBody adds: the two are one number", () => {
  const body = read("./SourceBody.tsx");
  assert.match(body, /const readingTop = chromeHeight \+ 16;/, "SourceBody's air");
  assert.match(body, /"--source-header-h": `\$\{readingTop\}px`/);
  assert.ok(read("./MediaReader.tsx").includes("var(--source-header-h,16px)_-_16px"), "the reader takes exactly that back");
});

test("a row scrolled to clears the pinned area: every row carries a scroll margin of the pinned bottom plus air", () => {
  for (const tab of ["chapters", "transcripts"]) {
    const markup = html({ initialTab: tab });
    const items = markup.match(/<li [^>]*>/g) ?? [];
    assert.ok(items.length > 0, tab);
    for (const li of items) assert.ok(li.includes("scroll-margin-top:calc(var(--media-pin-bottom, 0px) + 8px)"), `${tab}: ${li}`);
  }
});

test("the pinned area's bottom is MEASURED and published, and kept current when the window or the content resizes", () => {
  const src = read("./MediaReader.tsx");
  assert.match(src, /style\.position === "sticky"/, "zero when nothing is pinned");
  assert.match(src, /setProperty\("--media-pin-bottom"/);
  assert.match(src, /top \+ el\.offsetHeight/, "its top plus its height");
  assert.match(src, /new ResizeObserver\(measure\)/);
  assert.match(src, /window\.addEventListener\("resize", measure\)/);
  assert.match(src, /observer\.disconnect\(\)[\s\S]*removeEventListener\("resize", measure\)/, "and let go on unmount");
});

test("a short transcript with nothing to scroll looks as it did: no extra rules, shadows or borders on the pinned area", () => {
  const classes = inside(html({ chapters: null, segments: SEGMENTS.slice(0, 1) }), "data-media-pin").match(/class="([^"]*)"/)[1];
  assert.ok(!/\bborder|shadow|backdrop/.test(classes), classes);
});

test("seeking, the tabs and the player are the same elements they were: the same labels, in the same order, with the same behaviour wiring", () => {
  const src = read("./MediaReader.tsx");
  for (const needle of ['aria-label="Back 5 seconds"', 'aria-label="Forward 5 seconds"', "SOURCE_SEEK_EVENT", "onClick={() => setTab(value)}", "TimeChip ms={c.start_ms} onSeek={seek}", "TimeChip ms={s.start_ms} onSeek={seek}"]) {
    assert.ok(src.includes(needle), needle);
  }
  const live = read("./MediaReaderLive.tsx");
  // CHANGED ON PURPOSE (10 Nov 2026): the wrapper now also hands the reader its menu's two server-facing functions (Select Part and
  // Delete), so the element is `<MediaReader {...reader} range={range} onDelete=... />`. It is still ONE reader, spread from the same props,
  // so a refresh still keeps its state.
  // CHANGED ON PURPOSE (10 Nov 2026, video): a video also hands the reader its picture (`video={...}`); still ONE reader spread from the same props, so a refresh keeps its state.
  assert.match(live, /<MediaReader\s+\{\.\.\.reader\}\s+video=\{[\s\S]*?\}\s+range=\{range\}\s+onDelete=/, "the live wrapper still renders the same reader, so a refresh keeps its state");
});

/* ------------------------------------------------------------------------------ the DOCUMENT reader is untouched */

test("the document reader's markup is exactly what it was: pinned by a hash, so a change to it fails here and is made on purpose", () => {
  const body = read("./SourceBody.tsx");
  const a = body.indexOf("            {media ?? (");
  const b = body.indexOf("              </>\n            )}", a) + "              </>\n            )}".length;
  // CHANGED ON PURPOSE (14 Nov 2026, supporting text colour): the "Page N" label in this branch moved from text/soft-400 (2.63:1) to text/sub-600 (7.13:1), Sam's ruling that
  // the grey is the design system's and not a drift. Colour only; no structure moved.
  // CHANGED ON PURPOSE (13 Nov 2026, pasted text): the one label in this branch reads `{numberedParts ? "Part" : "Page"}` instead of `Page` (the prop was `pasted`, then `numberedParts` when Word and text files joined, 13 Nov 2026). It renders byte-identical markup for a
  // document (`numberedParts` is false), and nothing else in the branch moved: the wrapper that provides the unit is a separate component around the reader.
  // CHANGED ON PURPOSE (2 Dec 2026, the position-aware extractor): DocumentText takes the extractor's `headings` (the lines it judged to be headings) and the branch hands it `p.headings`; with none given both behave exactly as before.
  assert.equal(sha(body.slice(a, b)), "fe0dc3455500c31396ee168d5ba4fc45649b150bf15dcd0e69a5662c660aa446", "SourceBody's document branch");
  // CHANGED ON PURPOSE 23 Nov 2026: PdfDocument gained the load states (skeleton, half loaded, failed with a retry); lib/pdf-load.test.mjs holds that behaviour.
  assert.equal(sha(read("./PdfDocument.tsx")), "6f088e7741f9b4ab74369da02e2fe04eed90b47347c2951534596f6f30cb59af", "PdfDocument");
  assert.equal(sha(read("./DocumentText.tsx")), "12e4cfe4db876a7188bd65059ffed9149675802a38010828e3ec3337ae0def33", "DocumentText");
});

test("nothing about the pin reaches the document reader or the shared pane", () => {
  for (const f of ["./SourceBody.tsx", "./PdfDocument.tsx", "./DocumentText.tsx", "./ReadingHighlight.tsx", "./PageSelect.tsx"]) {
    const src = read(f);
    assert.ok(!/media-pin|data-media-pin/.test(src), `${f} knows nothing of the pin`);
  }
  const body = read("./SourceBody.tsx");
  assert.match(body, /className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0"/, "the pane's scroller is as it was: no padding of its own, which is what lets a sticky child reach its edge");
});

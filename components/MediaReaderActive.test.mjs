/**
 * The active transcript line, in light (Sam, 9 Nov 2026). Muted text going to full-strength ink is grey to white in dark, which anyone
 * can see, and grey to black in light, which nobody can. Light takes orange/600; dark is exactly what it was.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ACTIVE_LINE, MediaReader } from "./MediaReader.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const css = read("../app/globals.css");

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** The value a token has in a block of globals.css. */
const token = (block, name) => block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
// The light tokens are the first block (`:root, .light {`), the dark ones the `.dark {` block that follows it, and `@theme` ends it.
const light = css.slice(css.indexOf(":root,"), css.indexOf("\n.dark {"));
const dark = css.slice(css.indexOf("\n.dark {"), css.indexOf("@theme inline"));

// The light ramp as it is in Figma (01-Foundations, read 9 Nov 2026), lightest first.
const RAMP_LIGHT = [["orange/400", "#fb7237"], ["orange/500", "#fa5d19"], ["orange/600", "#c83f04"], ["orange/700", "#963003"], ["orange/800", "#642002"]];

const SEGMENTS = [
  { id: 0, text: "The first line, being spoken.", start_ms: 0, end_ms: 4000 },
  { id: 1, text: "The second line, not yet.", start_ms: 4000, end_ms: 9000 },
];
const lines = (markup) => [...markup.matchAll(/<p class="text-body ([^"]*)">([^<]*)<\/p>/g)].map((m) => ({ cls: m[1], text: m[2] }));
const markup = renderToStaticMarkup(createElement(MediaReader, { audioUrl: null, durationMs: 9000, segments: SEGMENTS, chapters: null, noun: "audio", initialTab: "transcripts" }));

test("the active line is orange/600 in light and text/strong-950 in dark; every other line is as it was", () => {
  const [active, other] = lines(markup);
  assert.equal(active.text, "The first line, being spoken.");
  assert.equal(active.cls, "text-orange-600 dark:text-text-strong-950");
  assert.equal(ACTIVE_LINE, "text-orange-600 dark:text-text-strong-950");
  assert.equal(other.cls, "text-text-sub-600", "a line not being spoken is unchanged");
});

test("DARK IS UNCHANGED: the active line there is the same token it was before, and the ramp's dark 600 is not used for it", () => {
  assert.ok(ACTIVE_LINE.includes("dark:text-text-strong-950"), "full-strength ink in dark, as before");
  assert.ok(!/dark:text-orange/.test(ACTIVE_LINE));
  assert.equal(token(dark, "--text-strong-950"), "#ffffff", "and that token is white in dark: grey to white");
  assert.equal(token(dark, "--text-sub-600"), "#99a0ae");
});

test("orange/600 is the LIGHTEST step of the ramp that reads as text on white-0 (4.5:1), and 500 is not", () => {
  const ground = token(light, "--bg-white-0");
  assert.equal(ground, "#ffffff", "the surface the transcript sits on");
  const passing = RAMP_LIGHT.filter(([, hex]) => contrast(hex, ground) >= 4.5).map(([name]) => name);
  assert.equal(passing[0], "orange/600", `the lightest passing step: ${passing.join(", ")}`);
  assert.ok(contrast("#fa5d19", ground) < 4.5, "orange/500 is 3.16:1: the reason the in-panel buttons went dark");
  assert.ok(Math.abs(contrast("#c83f04", ground) - 5.04) < 0.01, `${contrast("#c83f04", ground)}`);
  assert.ok(contrast("#c83f04", token(light, "--bg-weak-50")) >= 4.5, "and it still passes on the grey well, should a line ever sit there");
});

test("the token is the Figma ramp's, exactly, in both themes, and is wired into the theme", () => {
  assert.equal(token(light, "--orange-600"), "#c83f04", "orange/600 Light");
  assert.equal(token(dark, "--orange-600"), "#e97135", "orange/600 Dark");
  assert.match(css, /--color-orange-600: var\(--orange-600\);/, "so text-orange-600 exists");
});

test("the old light move really was invisible, and the new one has a hue: grey to black moved luminance by under 0.2, orange has a strong chroma where the two inks have none", () => {
  const muted = token(light, "--text-sub-600");
  const strong = token(light, "--text-strong-950");
  // The old move: muted to strong ink. Luminance difference of the two inks is small next to what an orange line does to its neighbours.
  const oldJump = Math.abs(luminance(muted) - luminance(strong));
  const hue = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return { r, g, b, chroma: Math.max(r, g, b) - Math.min(r, g, b) }; };
  assert.ok(hue("#c83f04").chroma > 150 && hue(muted).chroma < 50 && hue(strong).chroma < 30, "grey to ink has no hue; the active line has a strong one");
  assert.ok(oldJump < 0.2, `grey to black moved luminance by only ${oldJump.toFixed(3)}`);
});

test("nothing else about the transcript view moved: same list, same chips, same row spacing and scroll margin", () => {
  const src = read("./MediaReader.tsx");
  assert.ok(src.includes('<li key={s.id} className="flex flex-col items-start gap-1.5" style={rowScroll}>'));
  assert.ok(src.includes("<TimeChip ms={s.start_ms} onSeek={seek} />"));
  assert.ok(src.includes('<ol className="flex flex-col gap-4">'));
  assert.ok(src.includes("const active = segmentAt(segments, position);"), "which line is active is decided exactly as before");
  assert.equal((src.match(/text-text-strong-950/g) ?? []).length >= 3, true);
});

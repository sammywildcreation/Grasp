/**
 * The audio freeze (10 Nov 2026) and the video overlay's rules.
 *
 * THE FREEZE: the player attached its listeners in a mount-only effect that read the element, and the element only exists once a URL does. An audio source
 * whose listening copy finished uploading while its page was open got its element AFTER that effect had run, so nothing was ever wired: no position, no play
 * state, no length until a reload. The real-browser reproduction is `npm run check:player` (it needs Chrome); these are the pieces that run in `verify`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindMediaEvents, controlsShown, keyboardFocus, TOUCH_CONTROLS_MS } from "./media-events.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

/** A media element's surface, as the browser gives it: an event target with the three properties the wiring reads. */
function fakeElement(over = {}) {
  const el = new EventTarget();
  Object.assign(el, { paused: true, readyState: 0, currentTime: 0, duration: NaN }, over);
  return el;
}
function handlers() {
  const calls = [];
  return { calls, h: { onTime: () => calls.push("time"), onMeta: () => calls.push("meta"), onPlay: () => calls.push("play"), onPause: () => calls.push("pause") } };
}

test("each event reaches its handler, and 'ended' counts as a pause", () => {
  const el = fakeElement();
  const { calls, h } = handlers();
  bindMediaEvents(el, h);
  calls.length = 0;
  for (const name of ["timeupdate", "loadedmetadata", "play", "pause", "ended"]) el.dispatchEvent(new Event(name));
  assert.deepEqual(calls, ["time", "meta", "play", "pause", "pause"]);
});

test("the cleanup removes every listener: a replaced element leaves nothing behind", () => {
  const el = fakeElement();
  const { calls, h } = handlers();
  const unbind = bindMediaEvents(el, h);
  unbind();
  calls.length = 0;
  for (const name of ["timeupdate", "loadedmetadata", "play", "pause", "ended"]) el.dispatchEvent(new Event(name));
  assert.deepEqual(calls, []);
});

test("AN ELEMENT THAT APPEARS LATE IS CAUGHT UP: what already happened is not announced again, so binding reads the current state", () => {
  // The listening copy arrives, the element loads its metadata, and only then is it bound (the order the old effect could never reach).
  const loaded = fakeElement({ readyState: 4, duration: 80, currentTime: 12 });
  const a = handlers();
  bindMediaEvents(loaded, a.h);
  assert.ok(a.calls.includes("meta"), "the length is read although 'loadedmetadata' has already fired");
  assert.ok(a.calls.includes("time"), "and the position");
  assert.ok(a.calls.includes("pause"), "and a paused element says so");
  const playing = fakeElement({ paused: false, readyState: 4 });
  const b = handlers();
  bindMediaEvents(playing, b.h);
  assert.ok(b.calls.includes("play") && !b.calls.includes("pause"), "an element already playing says so");
  const fresh = fakeElement();
  const c = handlers();
  bindMediaEvents(fresh, c.h);
  assert.ok(!c.calls.includes("meta"), "an element that knows nothing yet is not asked for a length");
});

test("THE FREEZE: the player does not wire its element in a mount-only effect, and wires it with a callback ref that runs whenever the element appears", () => {
  const src = read("../components/MediaReader.tsx");
  // The old shape, exactly: an effect with no dependencies that reads the element and adds the listeners.
  assert.ok(!/addEventListener\("timeupdate"/.test(src), "no listener is added by the component itself");
  const effects = [...src.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\n  \}, \[([^\]]*)\]\);/g)];
  for (const [, body, deps] of effects) {
    assert.ok(!(deps.trim() === "" && /audio\.current/.test(body)), "no mount-only effect reads the element: it may not exist yet");
  }
  assert.match(src, /const attachMedia = useCallback\(\(el: .*\| null\) => \{\s+audio\.current = el;\s+if \(!el\) return;\s+const unbind = bindMediaEvents\(el, \{/);
  assert.equal([...src.matchAll(/ref=\{attachMedia\}/g)].length, 2, "both the <audio> and the <video> are wired by it");
  assert.ok(!/ref=\{audio\}/.test(src), "and neither is left on a plain ref");
  assert.match(src, /unbind\(\);\s+audio\.current = null;/, "going away unwires it");
});

/* ------------------------------------------------------------------------------------------ the overlay's rules */

test("the controls show while hovered, focused, just tapped, or NOT PLAYING; they fade only when none of those holds", () => {
  const off = { hovered: false, focusedIn: false, touchShown: false, playing: true };
  assert.equal(controlsShown(off), false, "playing and untouched: faded");
  assert.equal(controlsShown({ ...off, hovered: true }), true);
  assert.equal(controlsShown({ ...off, focusedIn: true }), true, "the keyboard and the open menu keep them up");
  assert.equal(controlsShown({ ...off, touchShown: true }), true);
  assert.equal(controlsShown({ ...off, menuOpen: true }), true, "an open menu is never faded out from under the reader");
  assert.equal(controlsShown({ ...off, playing: false }), true, "a paused or never-started video keeps its controls: a still image with nothing to press is a dead end on touch");
});

test("a mouse hovers and a finger taps: touch never sets hover, and a tap after a touch cannot also toggle play", () => {
  const src = read("../components/MediaReader.tsx");
  assert.match(src, /onPointerEnter=\{\(e\) => e\.pointerType === "mouse" && setHovered\(true\)\}/);
  assert.match(src, /onPointerLeave=\{\(e\) => e\.pointerType === "mouse" && setHovered\(false\)\}/);
  assert.match(src, /if \(lastPointer\.current === "mouse"\) togglePlay\(\);/, "the click the browser sends after a tap is not a play/pause");
  assert.ok(TOUCH_CONTROLS_MS >= 2000 && TOUCH_CONTROLS_MS <= 5000, "a few seconds");
  assert.match(src, /setTimeout\(\(\) => setTouchShown\(false\), TOUCH_CONTROLS_MS\)/);
  assert.match(src, /if \(touchTimer\.current\) clearTimeout\(touchTimer\.current\);\s+\},\s+\[\],/, "the timer is cleared when the player goes");
});

test("audio keeps the slim bar: its markup is the card it was, with no stage and no overlay", () => {
  const src = read("../components/MediaReader.tsx");
  const audio = src.slice(src.indexOf(") : (\n          <div className=\"flex flex-col gap-2 rounded-18 bg-bg-weak-50"));
  assert.match(audio, /className="flex flex-col gap-2 rounded-18 bg-bg-weak-50 p-3 sm:gap-3 sm:p-4"/);
  assert.match(audio, /className="flex justify-between text-caption text-text-sub-600"/, "the times under the scrubber");
  assert.match(audio, /\{scrub\}/);
});

test("only the KEYBOARD's focus holds the controls up: a mouse click leaves focus on the button, and that must not keep them there for ever", () => {
  assert.equal(keyboardFocus({ matches: (q) => q === ":focus-visible" }), true);
  assert.equal(keyboardFocus({ matches: () => false }), false, "focus left behind by a click is not the keyboard");
  assert.equal(keyboardFocus({ matches: () => { throw new SyntaxError("unsupported selector"); } }), true, "an engine that cannot tell keeps the controls for a keyboard user");
  const src = read("../components/MediaReader.tsx");
  assert.match(src, /onFocus=\{\(e\) => setFocusedIn\(keyboardFocus\(e\.target as HTMLElement\)\)\}/);
});

test("only the controls take pointer events, and only while shown: a click anywhere else on the picture reaches the video", () => {
  const src = read("../components/MediaReader.tsx");
  assert.match(src, /const hit = controlsVisible \? "pointer-events-auto" : "pointer-events-none";/);
  assert.match(src, /data-media-controls=""\s+className=\{`pointer-events-none absolute inset-0/, "the layer itself takes none");
  assert.equal([...src.matchAll(/\$\{hit\}/g)].length, 3, "the menu, the scrubber and the button row, and nothing else");
});

test("a tap on the picture shows the controls, hides them if they are up and the video plays, and a tap on a control only keeps them up", () => {
  const src = read("../components/MediaReader.tsx");
  assert.match(src, /const onControl = \(e\.target as HTMLElement\)\.closest\("\[data-media-controls\] button, \[data-media-controls\] input"\);\s+if \(onControl \|\| !controlsVisible\) poke\(\);\s+else if \(playing\) \{/);
  assert.match(src, /setTouchShown\(false\);\s+\}\s+\};/, "the second branch hides them");
});

test("leaving the player with the keyboard takes the controls' keyboard hold off, but moving focus WITHIN it does not", () => {
  const src = read("../components/MediaReader.tsx");
  assert.match(src, /onBlur=\{\(e\) => \{\s+if \(!e\.currentTarget\.contains\(e\.relatedTarget as Node \| null\)\) setFocusedIn\(false\);/);
});

test("the dots on a picture are white on the scrim in both themes, and tell the player when their menu is open", () => {
  const menu = read("../components/MediaMenu.tsx");
  assert.match(menu, /onPicture \? "text-art-ink hover:bg-bg-overlay" : "text-text-strong-950 hover:bg-hover-weak"/, "the bar's own ink is unchanged for audio");
  assert.match(menu, /useEffect\(\(\) => \{\s+onOpenChange\?\.\(open\);\s+\}, \[open, onOpenChange\]\);/);
  assert.match(read("../components/MediaReader.tsx"), /onOpenChange=\{setMenuOpen\}/);
});

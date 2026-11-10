/**
 * Video on the player (10 Nov 2026): the picture sits above the pinned bar and tabs and scrolls away with the content; it plays the
 * reader's own file when this tab has it and shows the thumbnail with the ruled sentence when it does not; audio is exactly as it was.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaReader } from "./MediaReader.tsx";
import { SourceCard } from "./SourceCard.tsx";
import { LibraryRow } from "./LibraryRow.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const SEGMENTS = [{ id: 0, text: "The first line.", start_ms: 0, end_ms: 4000 }];
const render = (props) =>
  renderToStaticMarkup(createElement(MediaReader, { audioUrl: null, durationMs: 9000, segments: SEGMENTS, chapters: null, noun: "video", ...props }));
const missing = createElement("p", { "data-test-missing": "" }, "Your video stays on your device.");

test("a later visit: the thumbnail is the poster, the sentence sits under it, and there is no file to play", () => {
  const m = render({ audioUrl: "https://x/listen.webm", video: { poster: "https://x/t.jpg", localSrc: null, missing } });
  assert.match(m, /<video[^>]*poster="https:\/\/x\/t\.jpg"/);
  assert.match(m, /<video[^>]*src="https:\/\/x\/listen\.webm"/, "the sound Grasp kept plays under the picture");
  assert.match(m, /data-test-missing/);
  assert.ok(!/blob:/.test(m));
});

test("the file chosen in this tab plays instead, and the sentence is gone with the need for it", () => {
  const m = render({ audioUrl: "https://x/listen.webm", video: { poster: "https://x/t.jpg", localSrc: "blob:http://localhost/abc", missing: undefined } });
  assert.match(m, /<video[^>]*src="blob:http:\/\/localhost\/abc"/, "the reader's own file wins over the copy");
  assert.ok(!/listen\.webm/.test(m));
  assert.ok(!/data-test-missing/.test(m));
  assert.match(m, /cursor-pointer/, "the picture is a play/pause target when there is a file");
});

test("THE PICTURE IS NOT PINNED: it comes before the pinned bar and tabs, so scrolling carries it away and leaves only them", () => {
  const m = render({ audioUrl: "x", video: { poster: null, localSrc: "blob:a", missing: undefined } });
  const picture = m.indexOf("data-media-picture");
  const pin = m.indexOf("data-media-pin");
  assert.ok(picture > -1 && pin > -1 && picture < pin, "the picture precedes the pinned wrapper");
  // And the pinned wrapper does not CONTAIN the picture: the <video> is not between the pin's opening tag and the tabs.
  const pinned = m.slice(pin, m.indexOf('role="tablist"', pin));
  assert.ok(!pinned.includes("<video"), "the video element is outside the pinned area");
  const dom = read("./MediaReader.tsx");
  assert.ok(!/addEventListener\("scroll"/.test(dom), "no scroll handler: nothing can jump or fight the scroll");
});

test("with nothing to play (no file, no copy) the controls are off; with a file they are on", () => {
  const off = render({ video: { poster: null, localSrc: null, missing } });
  assert.match(off, /aria-label="Play"[^>]*disabled|disabled=""[^>]*aria-label="Play"/);
  const on = render({ video: { poster: null, localSrc: "blob:a", missing: undefined } });
  assert.ok(!/disabled=""[^>]*aria-label="Play"|aria-label="Play"[^>]*disabled=""/.test(on), "play is live when a file is there");
  // Every transport control, not only play: back, forward and the scrubber are driven by the same element.
  for (const label of ["Back 5 seconds", "Forward 5 seconds"]) {
    assert.ok(!new RegExp(`disabled=""[^>]*aria-label="${label}"|aria-label="${label}"[^>]*disabled=""`).test(on), `${label} is live when a file is there`);
    assert.ok(new RegExp(`disabled=""[^>]*aria-label="${label}"|aria-label="${label}"[^>]*disabled=""`).test(off), `${label} is off with nothing to play`);
  }
  assert.ok(!/<input[^>]*type="range"[^>]*disabled=""|<input[^>]*disabled=""[^>]*type="range"/.test(on), "the scrubber is live when a file is there");
});

test("AUDIO IS EXACTLY AS IT WAS: no video element, no picture area, the <audio> element when there is a URL", () => {
  const withUrl = render({ noun: "audio", audioUrl: "https://x/a.webm" });
  assert.match(withUrl, /<audio[^>]*src="https:\/\/x\/a\.webm"/);
  assert.ok(!/<video|data-media-picture/.test(withUrl));
  const none = render({ noun: "audio", audioUrl: null });
  assert.ok(!/<audio|<video|data-media-picture/.test(none));
});

test("the one media element serves both kinds: the controls, seeking and time chips are the audio ones", () => {
  const src = read("./MediaReader.tsx");
  assert.equal([...src.matchAll(/ref=\{audio\}/g)].length, 2, "the <video> and the <audio> share the one ref the controls drive");
  assert.match(src, /const mediaSrc = video\?\.localSrc \?\? audioUrl;/);
  assert.match(src, /onError=\{\(\) => \{\s+if \(video\.localSrc\) video\.onLocalError\?\.\(\);/, "a file the browser refuses falls back to the sound");
});

test("choosing the file again keeps the reader where they were: the position is carried across the change of source", () => {
  const src = read("./MediaReader.tsx");
  assert.match(src, /if \(video\) carry\.current = \{ \.\.\.live\.current \};/);
  assert.match(src, /el\.currentTime = Math\.min\(back\.ms \/ 1000, el\.duration\)/);
  assert.match(src, /if \(back\.play\) void el\.play\(\)/, "and resumes if they were listening");
});

/* ------------------------------------------------------------------------------------------ the chooser */

test("the chooser says the ruled sentence, offers the ruled button, and never uploads the video", () => {
  const c = read("./VideoChooser.tsx");
  assert.match(c, /VIDEO_COPY\.stays/);
  assert.match(c, /VIDEO_COPY\.chooseAgain/);
  assert.match(c, /sameVideo\(file, \{ sizeBytes, durationMs \}, await readVideoDurationMs\(file\)\)/, "checked against the one that was brought");
  assert.match(c, /rememberLocalFile\(sourceId, file\)/, "restoring playback is remembering the file");
  assert.ok(!/uploadToSignedUrl/.test(c), "the video file itself is never uploaded from here");
  // The ONLY upload is the listening copy, the browser's own small copy, and only when it never arrived.
  assert.match(c, /copyState !== null && copyState !== "ready"/);
  assert.match(c, /prepareListeningCopy\(sourceId, file, /);
});

test("the wrong file is refused before anything is remembered", () => {
  const c = read("./VideoChooser.tsx");
  const refuse = c.indexOf("if (!verdict.ok)");
  const remember = c.indexOf("rememberLocalFile(sourceId, file)");
  assert.ok(refuse > -1 && refuse < remember, "the check comes first");
  assert.match(c, /verdict\.reason === "different_file" \? VIDEO_COPY\.notTheSameFile : VIDEO_COPY\.cannotPlay/);
});

/* ------------------------------------------------------------------------------------------ the page */

test("the page signs a video's thumbnail only for a video, and gives the audio notice to audio only", () => {
  const page = read("../app/(app)/sources/[id]/page.tsx");
  assert.match(page, /source\.kind === "video" && source\.thumbnail_path\s+\? time\("thumbnail"/);
  assert.match(page, /poster: thumb\?\.signedUrl \?\? null/);
  assert.match(page, /source\.original_state && source\.kind !== "video"/);
  assert.match(page, /isTimedKind\(source\.kind\) \? \(\s+<MediaReaderLive/, "a video gets the player an audio source gets");
  assert.match(page, /isTimedKind\(source\.kind\)\s+\? time\(\s+"transcript"/, "and its transcript is read the same way");
});

test("the page's noun for a video is 'video' and the player says so", () => {
  const m = render({ noun: "video", chapters: [], audioUrl: "x", video: { poster: null, localSrc: null, missing } });
  assert.match(m, /video/);
  assert.ok(!/recording/i.test(m.replace(/aria-label="[^"]*"/g, "")), "no 'recording' for a video");
});

/* ------------------------------------------------------------------------------------------ Library and Home */

test("Library shows a video's thumbnail where a document shows its icon, and keeps the icon when there is none", () => {
  const base = { id: "1", kind: "video", title: "Lecture", size_bytes: 1000, created_at: "2026-11-10T10:00:00Z", activities: [] };
  const withThumb = renderToStaticMarkup(createElement(LibraryRow, { source: { ...base, thumbnail_url: "https://x/t.jpg" } }));
  assert.match(withThumb, /<img[^>]*src="https:\/\/x\/t\.jpg"[^>]*class="[^"]*object-cover/);
  assert.ok(!/<svg|mask-image/.test(withThumb.slice(0, withThumb.indexOf("Lecture"))) || /<img/.test(withThumb));
  const without = renderToStaticMarkup(createElement(LibraryRow, { source: { ...base, thumbnail_url: null } }));
  assert.ok(!/<img/.test(without), "no thumbnail, no image");
  assert.match(withThumb, /pl-11\.5/, "the phone's second line is indented to the wider picture");
  assert.match(without, /pl-7\.5/);
});

test("the Home card shows the thumbnail in its cover art, and a card without one is as it was", () => {
  const props = { kind: "audio-video", name: "Lecture", size: "1 MB", date: "today", activities: [] };
  const withThumb = renderToStaticMarkup(createElement(SourceCard, { ...props, thumbnail: "https://x/t.jpg" }));
  assert.match(withThumb, /<img[^>]*src="https:\/\/x\/t\.jpg"[^>]*object-cover/);
  const without = renderToStaticMarkup(createElement(SourceCard, props));
  assert.ok(!/<img/.test(without));
});

test("thumbnails are signed in ONE call for a list, on the server, and a failure leaves the icon", () => {
  const t = read("../lib/thumbnails.ts");
  assert.equal([...t.matchAll(/createSignedUrls\(/g)].length, 1);
  assert.match(t, /if \(withPath\.length === 0\) return out;/, "no video, no call");
  for (const p of ["../app/(app)/library/page.tsx", "../app/(app)/home/page.tsx"]) assert.match(read(p), /signThumbnails\(supabase,/, p);
});

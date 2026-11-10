/**
 * The two pills of the Audio & video tab (10 Nov 2026): `Upload Video` and `Upload Audio`, from Sam's frames. The screen needs a session and a router to
 * render, so what is pinned here is its source: the wiring that decides what each pill accepts and says. The decision itself (`classifyForPill`) is
 * tested on its own in `lib/upload.test.mjs`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./DocumentUpload.tsx", import.meta.url), "utf8");

test("the pills exist only in the audio-and-video tab, Video first and pressed, in the segmented control the frame draws", () => {
  assert.match(src, /\{tab === "audio" \? \(\s+\/\/ The frame's "Source Mode Tabs"/);
  assert.match(src, /\["video", "Upload Video"\],\s+\["audio", "Upload Audio"\],/, "the frame's order and words");
  assert.match(src, /useState<MediaPill>\("video"\)/, "Upload Video is the pressed one, as the frame draws it");
  assert.match(src, /role="tablist" aria-label="What are you uploading"/);
  assert.match(src, /aria-selected=\{pill === value\}/);
  // The document tab keeps its own control, which the pills replaced only where the frame replaces it.
  assert.match(src, /Upload file/);
  assert.match(src, /Paste text/);
});

test("each pill's picker offers only its own kind, and its heading and format line are its own", () => {
  assert.match(src, /accept=\{tab === "audio" \? \(pill === "video" \? VIDEO_ACCEPT : AUDIO_ACCEPT\) : "application\/pdf"\}/);
  assert.match(src, /PILL_COPY\[pill\]\.heading/);
  assert.match(src, /PILL_COPY\[pill\]\.formats/);
  assert.match(src, /Drag and drop your \{pill === "video" \? "video" : "audio"\} file/);
});

test("a file of the other kind is refused before anything is squeezed, in the pill's own words; the document tab is untouched", () => {
  const handle = src.slice(src.indexOf("const handleFile = useCallback"));
  const verdict = handle.indexOf("classifyForPill(file.name, file.type, pill)");
  const squeeze = handle.indexOf("await handleAudio(file, upload.kind)");
  assert.ok(verdict > -1 && verdict < squeeze, "decided first");
  assert.match(handle, /if \(!verdict\.ok && verdict\.reason === "wrong_kind"\) \{\s+setError\(verdict\.actual === "audio" \? PILL_COPY\.video\.gotAudio : PILL_COPY\.audio\.gotVideo\);\s+return;/);
  assert.match(handle, /\} else \{\s+upload = classifyUpload\(file\.name, file\.type\);/, "outside the audio tab the file is asked what it is, as before");
  assert.match(src, /\}, \[handleAudio, tab, pill\]\);/, "and the handler follows the pressed pill");
});

test("pressing a pill clears the last error: a refusal belongs to the pill it was said about", () => {
  assert.match(src, /setPill\(value\);\s+setError\(null\);/);
});

test("choosing a video's file again offers only video, and an audio source's notice only audio", () => {
  assert.match(readFileSync(new URL("./VideoChooser.tsx", import.meta.url), "utf8"), /accept=\{VIDEO_ACCEPT\}/);
  assert.match(readFileSync(new URL("./OriginalNotice.tsx", import.meta.url), "utf8"), /accept=\{AUDIO_ACCEPT\}/);
});

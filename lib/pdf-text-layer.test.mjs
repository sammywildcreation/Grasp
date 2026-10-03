/**
 * The two things pdf.js's viewer does around a text layer that we bring across.
 *
 * Neither can be seen working without a PDF and a real selection, but both can
 * fail silently in a way that is expensive: the scale variable going missing
 * made every highlight on a PDF page the wrong size, with nothing erroring. So
 * what is checked here is what the DOM must be handed.
 */
import { strict as assert } from "node:assert";
import test from "node:test";

/** A layer with just enough surface for the module to touch. */
function fakeLayer() {
  const props = new Map();
  const children = [];
  const classes = new Set();
  return {
    props,
    children,
    classes,
    style: { setProperty: (k, v) => props.set(k, v) },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    append: (el) => children.push(el),
    addEventListener() {},
    removeEventListener() {},
  };
}

/** Install a browser of the given Chrome version and import a fresh module. */
async function boot(chrome) {
  const listeners = [];
  globalThis.document = {
    createElement: () => ({ className: "", style: {}, remove() {} }),
    addEventListener: (type) => listeners.push(type),
    getSelection: () => null,
  };
  globalThis.window = { addEventListener: (type) => listeners.push(`window:${type}`) };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent: `Mozilla/5.0 Chrome/${chrome}.0.0.0 Safari/537.36` },
    configurable: true,
  });
  const mod = await import(`./pdf-text-layer.ts?t=${Math.random()}`);
  return { mod, listeners };
}

test("the scale variable the layer's CSS depends on is defined from the viewport", async () => {
  const { mod } = await boot(152);
  const layer = fakeLayer();
  mod.setTextLayerScale(layer, 1.5163);
  assert.equal(layer.props.get("--total-scale-factor"), "1.5163");
  assert.equal(layer.props.get("--scale-round-x"), "1px");
  assert.equal(layer.props.get("--scale-round-y"), "1px");
});

test("Chromium 148+ gets no endOfContent and no listeners", async () => {
  // In Chrome 152 the stretched endOfContent made a drag into the blank page
  // select nothing. See the note at the top of lib/pdf-text-layer.ts.
  const { mod, listeners } = await boot(152);
  const layer = fakeLayer();
  const release = mod.guardTextLayerSelection(layer);
  assert.equal(layer.children.length, 0, "an endOfContent was appended");
  assert.equal(listeners.length, 0, "global listeners were attached");
  assert.doesNotThrow(release);
});

test("an engine that needs it gets endOfContent, and gives it back", async () => {
  const { mod, listeners } = await boot(120);
  const layer = fakeLayer();
  const release = mod.guardTextLayerSelection(layer);
  assert.equal(layer.children.length, 1);
  assert.equal(layer.children[0].className, "endOfContent");
  assert.ok(listeners.includes("selectionchange"), "selection is not being watched");
  release();
  assert.ok(!layer.classList.contains("selecting"));
});

test("PdfDocument defines the scale on every layer it renders, before laying text out", async () => {
  // The component is the only caller that matters and it needs a PDF to run, so
  // this reads it: the variable going missing from here is what made every
  // highlight on a PDF page the wrong size, and nothing errored.
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../components/PdfDocument.tsx", import.meta.url), "utf8");
  const set = source.indexOf("setTextLayerScale(textDiv, viewport.scale)");
  const layout = source.indexOf("new pdfjs.TextLayer(");
  assert.ok(set !== -1, "PdfDocument no longer sets the text layer's scale");
  assert.ok(layout !== -1);
  assert.ok(set < layout, "the scale is set after the text is laid out");
});

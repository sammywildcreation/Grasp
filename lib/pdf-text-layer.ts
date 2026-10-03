/**
 * What pdf.js's own viewer does around a text layer, and the core `TextLayer`
 * we use does not.
 *
 * `new TextLayer(...).render()` lays the spans out and stops. Everything that
 * makes them behave once they are on a page lives in the viewer — its
 * stylesheet and `TextLayerBuilder` — and we ship neither, so two pieces of it
 * had to be brought across by hand. Both are the standard treatment.
 *
 * **1. The scale variable.** The layer's CSS sizes every span as
 * `calc(var(--text-scale-factor) * var(--font-height))`, and
 * `--text-scale-factor` is `--total-scale-factor` times a minimum. The viewer
 * defines `--total-scale-factor` on each `.page`; the extraction in
 * scripts/extract-pdf-text-layer-css.mjs copies only the `.textLayer` rules, so
 * the definition was left behind. Undefined, the whole `font-size` declaration
 * is invalid and every span falls back to the inherited body size — 16px — and
 * each box is the wrong size by a different ratio per font. That is the bug
 * where a selection stopped inside a word, covered one run of a line and not
 * its neighbour, and ran to the page edge on a differently-sized line.
 * `viewport.scale` is the right value: the viewer's is the scale it passes to
 * `getViewport`, which is what ours is too. `setLayerDimensions` also reads
 * `--scale-round-x/y`, which the viewer sets to 1px.
 *
 * **2. `.endOfContent` and `.selecting` — only where the engine needs them.**
 * The spans are absolutely positioned, so a drag that passes through the gaps
 * between them has nothing to land on and the browser picks somewhere
 * arbitrary. The viewer appends an empty `.endOfContent` div to the layer and,
 * while a selection is live, gives the layer `.selecting`, which stretches
 * that div over the whole layer so the pointer always has something of the
 * layer under it; older Chromium and WebKit additionally need the div moved to
 * sit right after the end of the selection.
 *
 * **It is not applied in Chromium 148+ or Firefox, and that is measured, not
 * assumed.** pdf.js's own gate already skips the repositioning there. Beyond
 * that, in Chrome 152 the stretched `.endOfContent` — `user-select: none`,
 * covering the layer — made a drag from a word into the blank part of the page
 * select *nothing* (an empty selection), where the same drag with the layer
 * left alone selected 654 characters and with the stretch disabled again
 * selected the same 654. So on the engines that resolve this themselves the
 * treatment is a regression, and it is left off.
 *
 * **Everywhere else it is a straight port, and it is untested.** There is no
 * WebKit or older Chromium on the machine this was built on. If it misbehaves
 * on Safari, the answer is to return early from `guardTextLayerSelection` for
 * that engine too, not to debug the port.
 */

/** pdf.js's own gate: Chromium from this version resolves it natively. */
const CHROMIUM_NATIVE = 148;

/** Layers that are live, each with the div that backs its selection. */
const layers = new Map<HTMLElement, HTMLElement>();
let global: AbortController | null = null;

/** Define the variables the layer's CSS depends on. See the note above. */
export function setTextLayerScale(div: HTMLElement, scale: number) {
  div.style.setProperty("--total-scale-factor", String(scale));
  div.style.setProperty("--scale-round-x", "1px");
  div.style.setProperty("--scale-round-y", "1px");
}

function reset(end: HTMLElement, layer: HTMLElement) {
  layer.append(end);
  end.style.width = "";
  end.style.height = "";
  layer.classList.remove("selecting");
}

let native: boolean | undefined;

function resolvesNatively(layer: HTMLElement): boolean {
  if (native !== undefined) return native;
  native = detectNative(layer);
  return native;
}

function detectNative(layer: HTMLElement): boolean {
  if (getComputedStyle(layer).getPropertyValue("-moz-user-select") === "none") {
    return true;
  }
  const nav = navigator as Navigator & {
    userAgentData?: { brands: { brand: string; version: string }[] };
  };
  const version = nav.userAgentData
    ? nav.userAgentData.brands.find(({ brand }) => brand === "Chromium")
        ?.version
    : /\bChrome\/(\d+)\b/.exec(navigator.userAgent)?.[1];
  return !!version && parseInt(version, 10) >= CHROMIUM_NATIVE;
}

function enableGlobalListeners() {
  if (global) return;
  const controller = new AbortController();
  global = controller;
  const { signal } = controller;

  let pointerDown = false;
  let previous: Range | undefined;

  const resetAll = () => layers.forEach(reset);

  document.addEventListener("pointerdown", () => (pointerDown = true), {
    signal,
  });
  document.addEventListener(
    "pointerup",
    () => {
      pointerDown = false;
      resetAll();
    },
    { signal },
  );
  window.addEventListener(
    "blur",
    () => {
      pointerDown = false;
      resetAll();
    },
    { signal },
  );
  document.addEventListener(
    "keyup",
    () => {
      if (!pointerDown) resetAll();
    },
    { signal },
  );

  document.addEventListener(
    "selectionchange",
    () => {
      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0) {
        resetAll();
        return;
      }

      // `.selecting` is on exactly the layers the selection touches.
      const active = new Set<HTMLElement>();
      for (let i = 0; i < selection.rangeCount; i++) {
        const range = selection.getRangeAt(i);
        for (const layer of layers.keys()) {
          if (!active.has(layer) && range.intersectsNode(layer)) {
            active.add(layer);
          }
        }
      }
      for (const [layer, end] of layers) {
        if (active.has(layer)) layer.classList.add("selecting");
        else reset(end, layer);
      }

      // Sit the end div right after the end of the selection (or before its
      // start, when the start is the end being moved). Only engines that need
      // it ever register a layer.
      const range = selection.getRangeAt(0);
      const modifyStart =
        previous !== undefined &&
        (range.compareBoundaryPoints(Range.END_TO_END, previous) === 0 ||
          range.compareBoundaryPoints(Range.START_TO_END, previous) === 0);

      let anchor: Node | null = modifyStart
        ? range.startContainer
        : range.endContainer;
      if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode;
      if (anchor instanceof Element && anchor.classList.contains("highlight")) {
        anchor = anchor.parentNode;
      }
      if (!modifyStart && range.endOffset === 0) {
        do {
          while (anchor && !anchor.previousSibling) anchor = anchor.parentNode;
          anchor = anchor?.previousSibling ?? null;
        } while (anchor && !anchor.childNodes.length);
      }

      const layer = (anchor as Element | null)?.parentElement?.closest(
        ".textLayer",
      ) as HTMLElement | null;
      const end = layer ? layers.get(layer) : undefined;
      if (layer && end && anchor) {
        end.style.width = layer.style.width;
        end.style.height = layer.style.height;
        end.style.userSelect = "text";
        (anchor as Element).parentElement?.insertBefore(
          end,
          modifyStart ? anchor : anchor.nextSibling,
        );
      }
      previous = range.cloneRange();
    },
    { signal },
  );
}

/**
 * Give a rendered text layer its `.endOfContent`, and keep `.selecting` on it
 * while it is being selected. Returns the function that undoes it — call it
 * when the layer is emptied or re-rendered, or a registry entry outlives the
 * element it points at.
 */
export function guardTextLayerSelection(layer: HTMLElement): () => void {
  // Chromium 148+ and Firefox resolve this themselves, and the treatment makes
  // a drag into the blank page select nothing there. See the note above.
  if (resolvesNatively(layer)) return () => {};

  const end = document.createElement("div");
  end.className = "endOfContent";
  layer.append(end);

  const onDown = () => layer.classList.add("selecting");
  layer.addEventListener("mousedown", onDown);

  layers.set(layer, end);
  enableGlobalListeners();

  return () => {
    layer.removeEventListener("mousedown", onDown);
    layer.classList.remove("selecting");
    end.remove();
    layers.delete(layer);
    if (layers.size === 0) {
      global?.abort();
      global = null;
    }
  };
}

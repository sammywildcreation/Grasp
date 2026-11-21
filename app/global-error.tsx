"use client";

import { useLayoutEffect } from "react";
import { applyTheme, getTheme } from "@/lib/theme";

/**
 * A crash in the root layout itself (21 Nov 2026). This REPLACES THE WHOLE DOCUMENT, so it cannot lean on anything the
 * layout provides: no `globals.css` (imported by the layout that just failed), no Tailwind classes, no `next/font`, no
 * components that use either, and no theme provider. It is plain markup.
 *
 * **How it is theme-correct without the provider.**
 * 1. **The remembered choice is applied when the page mounts, in a layout effect** (`applyTheme(getTheme())`, the plain functions
 *    from `lib/theme`: they read `grasp-theme` (light, dark or system) and toggle `dark` on `<html>`; no React provider, no
 *    component). Next's own default error page cannot do that: it follows the OS only.
 *    **It cannot be the inline `<script>` the layout uses, and that was found by running it:** a server crash makes Next serve an
 *    empty `<html id="__next_error__">` shell and render this component on the CLIENT, and React never executes a `<script>` it
 *    creates on the client. The served HTML contained no theme script at all, and a dark-mode person got a light page. A layout
 *    effect runs before the first paint of a client render, so there is no flash of the wrong theme either.
 * 2. The colours are CSS custom properties in one `<style>` element, declared for `:root` (light) and `html.dark`. An
 *    inline `style=""` attribute cannot switch on a class, which is why this is a style element and not attributes.
 * 3. **The values are the design tokens' own, copied by hand** because the stylesheet that holds them is not loaded here
 *    ("never hardcode a hex" cannot be kept by reference when the reference is unavailable). A test reads `globals.css` and
 *    fails if any of these drifts from its token, so they are copies that cannot go stale quietly.
 *
 * The look is the existing Notice (a `bg/weak-50` ground with a 3px orange left border, radius 14) in the page panel
 * (`bg/white-0`, radius 18) over the page ground (`bg/soft-200`), with the dark action button (`bg/strong-950`, `text/white-0`,
 * radius 12): the same pieces as `not-found.tsx` and `error.tsx`, drawn by hand. The font is the system's (Onest is a
 * `next/font` the layout loads).
 *
 * Wording is Sam's, verbatim. `Reload` reloads the page: the layout is what failed, so a client-side retry has nothing to
 * retry against.
 */
const STYLE = `
:root{--ground:#f7f7f7;--panel:#ffffff;--notice:#f5f5f5;--accent:#fa5d19;--ink:#0e121b;--sub:#525866;--action:#242424;--action-ink:#ffffff}
html.dark{--ground:#202427;--panel:#18181b;--notice:#101010;--accent:#ff8447;--ink:#ffffff;--sub:#99a0ae;--action:#f9f8f6;--action-ink:#0e121b}
html{background:var(--ground)}
body{margin:0;background:var(--ground);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.page{min-height:100dvh;box-sizing:border-box;padding:8px;display:flex;flex-direction:column}
.panel{flex:1;display:flex;align-items:center;justify-content:center;border-radius:18px;background:var(--panel);padding:64px 16px}
.stack{width:100%;max-width:480px;display:flex;flex-direction:column;align-items:flex-start;gap:16px}
.notice{width:100%;box-sizing:border-box;border-radius:14px;border-left:3px solid var(--accent);background:var(--notice);padding:16px 20px}
.title{margin:0;font-size:14px;line-height:20px;font-weight:500;color:var(--ink)}
.body{margin:4px 0 0;font-size:14px;line-height:20px;color:var(--sub)}
.action{height:42px;padding:0 16px;border:0;border-radius:12px;background:var(--action);color:var(--action-ink);font:inherit;font-size:14px;line-height:20px;font-weight:500;cursor:pointer}
.action:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
`;

export default function GlobalError() {
  // Before the first paint, so the page is never drawn in the wrong theme and corrected.
  useLayoutEffect(() => {
    applyTheme(getTheme());
  }, []);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Grasp</title>
        <style dangerouslySetInnerHTML={{ __html: STYLE }} />
      </head>
      <body suppressHydrationWarning>
        <main className="page">
          <div className="panel">
            <div className="stack">
              <div className="notice" role="alert">
                <p className="title">Grasp couldn&apos;t load</p>
                <p className="body">Reload the page to try again.</p>
              </div>
              <button type="button" className="action" onClick={() => window.location.reload()}>
                Reload
              </button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}

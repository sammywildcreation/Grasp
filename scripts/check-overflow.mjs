/**
 * Nothing may clip at 360.
 *
 * MOBILE.md set 390 as the design width and 360 as a hard floor, and every
 * mobile pass so far has been checked by hand in a browser. This is that check
 * mechanically, so a fixed width creeping back in is caught without anyone
 * looking at a handset.
 *
 * It drives the Chrome already on the machine through playwright-core, so
 * there is no browser download. If Chrome is missing it says so and stops
 * rather than failing as if the app were broken.
 *
 * WHAT IT CANNOT SEE: every route behind a session. /home, /upload and
 * /sources/[id] need a signed-in user, and this has no credentials. Those
 * screens are covered only to the extent their components are on the style
 * guide, which is why the mobile navigation block is there. See the mobile
 * note in CLAUDE.md for what stays unverified.
 *
 * Usage: npm run check:overflow  (BASE_URL overrides the default)
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

/** Public routes only — anything else redirects to /login. */
const ROUTES = [
  "/",
  "/login",
  "/register",
  "/verify?email=sam@gmail.com",
  "/styleguide",
];

const WIDTHS = [360, 390];

/**
 * scrollWidth, not per-element bounds. An element pushed off to the LEFT — the
 * closed nav drawer sits at -100% — does not create a scrollbar in a
 * left-to-right document and is not a clip. Overflow to the right is.
 */
async function measure(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const overflowing = root.scrollWidth > root.clientWidth;
    if (!overflowing) return { overflowing: false, width: root.clientWidth };

    const culprits = [];
    for (const el of document.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > root.clientWidth + 0.5) {
        culprits.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className ?? "").slice(0, 80),
          right: Math.round(r.right),
        });
      }
    }
    return {
      overflowing: true,
      width: root.clientWidth,
      scrollWidth: root.scrollWidth,
      // The outermost offenders are the cause; the rest are their children.
      culprits: culprits.slice(0, 5),
    };
  });
}

// A server that is not running is a setup problem, not a clipping failure, and
// the two should not share an exit code. This check is deliberately NOT part
// of `npm run verify` for the same reason — verify must run without a server.
try {
  const res = await fetch(`${BASE}/login`, { method: "HEAD" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
} catch (e) {
  console.error(
    `Nothing answering at ${BASE} — start the dev server (npm run dev) or ` +
      `point BASE_URL at a running one.\n${e instanceof Error ? e.message : e}`,
  );
  process.exit(2);
}

let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
} catch (e) {
  console.error(
    "Could not start Chrome. playwright-core drives the installed browser " +
      "rather than downloading one, so this needs Google Chrome present.\n" +
      String(e instanceof Error ? e.message : e),
  );
  process.exit(2);
}

const failures = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
  });
  const page = await context.newPage();

  for (const route of ROUTES) {
    const url = `${BASE}${route}`;
    let result;
    try {
      const response = await page.goto(url, { waitUntil: "networkidle" });
      const status = response?.status() ?? 0;
      if (status >= 400) {
        failures.push(`${width}px ${route} — HTTP ${status}`);
        continue;
      }
      result = await measure(page);
    } catch (e) {
      failures.push(
        `${width}px ${route} — ${e instanceof Error ? e.message : e}`,
      );
      continue;
    }

    if (result.overflowing) {
      const lines = result.culprits
        .map((c) => `      ${c.tag}.${c.cls} (right edge ${c.right}px)`)
        .join("\n");
      failures.push(
        `${width}px ${route} — content is ${result.scrollWidth}px wide\n${lines}`,
      );
      console.log(`  ✗ ${width}px ${route}`);
    } else {
      console.log(`  ✓ ${width}px ${route}`);
    }
  }

  await context.close();
}

await browser.close();

if (failures.length > 0) {
  console.error(`\n${failures.length} route(s) clip:\n`);
  for (const f of failures) console.error(`  ${f}\n`);
  process.exit(1);
}

console.log(
  `\nok  ${ROUTES.length} routes x ${WIDTHS.join("/")}px, nothing clips`,
);

/**
 * Sign in with Google and the show/hide eye, driven in a real Chrome against a running dev server and the LIVE Supabase project (12 Nov 2026).
 *
 * It proves what can be proved without a Google account:
 *   - the Google button on sign-in AND register is live (not disabled), and pressing it starts the real round trip: the browser ends up on
 *     accounts.google.com, which only happens if the provider is enabled in Supabase and the redirect URL is accepted. It STOPS there: nothing is typed;
 *   - the redirect URL Grasp asks Google to come back to is `<origin>/auth/callback?from=...` (read off the request to Supabase);
 *   - the callback: a CANCEL (`error=access_denied`) lands back on the screen with NO line at all, another error and a code that will not
 *     exchange land back with the one failure line, a hand-opened callback blames nobody, and nothing can send the browser off the site;
 *   - the password eye: the two states draw DIFFERENT icons (the mask image changes), the words and aria-pressed change, hidden by default,
 *     keyboard operable; light and dark, at 390 and 360, with no horizontal overflow; screenshots into $GOOGLE_SHOTS_DIR.
 *
 * NOT IN `npm run verify`: needs Chrome, a running server (BASE_URL, default http://localhost:3000) and the network. Exits 2 without them.
 * WHAT IT CANNOT SEE: a real Google sign-in, Google's own cancel button, what Supabase redirects with after a real cancel, linking to an existing account.
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.GOOGLE_SHOTS_DIR ?? join(tmpdir(), "grasp-google-shots");
mkdirSync(SHOTS, { recursive: true });
const FAILED_LINE = "Google sign-in didn't finish. Try again, or use your email.";

let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log("FAIL", m); } else console.log("ok  ", m); };

let browser;
try { browser = await chromium.launch({ channel: "chrome" }); } catch (e) { console.log("no Chrome:", e.message); process.exit(2); }
try { const r = await fetch(BASE + "/login"); if (!r.ok) throw new Error(String(r.status)); } catch (e) { console.log("no server at", BASE, e.message); process.exit(2); }

async function fresh(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light", ...opts });
  return { ctx, page: await ctx.newPage() };
}

// ---- the button reaches Google, from both screens ----
for (const screen of ["login", "register"]) {
  const { ctx, page } = await fresh();
  const supaCalls = [];
  page.on("request", (r) => { if (/\/auth\/v1\/authorize/.test(r.url())) supaCalls.push(r.url()); });
  await page.goto(`${BASE}/${screen}`);
  const btn = page.getByRole("button", { name: /with Google/ });
  ok(await btn.isVisible() && await btn.isEnabled(), `${screen}: the Google button is visible and enabled`);
  ok((await page.locator("form button:has-text('with Google')").count()) === 1, `${screen}: exactly one Google button`);
  ok((await page.locator("form form").count()) === 0, `${screen}: no form nested inside a form`);
  await Promise.all([page.waitForURL(/accounts\.google\.com/, { timeout: 20000 }).catch(() => {}), btn.click()]);
  ok(/accounts\.google\.com/.test(page.url()), `${screen}: pressing it lands on accounts.google.com (provider enabled, redirect accepted) — got ${new URL(page.url()).host}`);
  const auth = supaCalls.find(Boolean);
  if (auth) {
    const rt = new URL(auth).searchParams.get("redirect_to");
    ok(rt === `${BASE}/auth/callback?from=${screen}`, `${screen}: Supabase was told to come back to ${rt}`);
  }
  const cookies = await ctx.cookies();
  ok(cookies.some((c) => /code-verifier/.test(c.name)), `${screen}: the PKCE verifier cookie was set (the callback can exchange the code)`);
  await ctx.close();
}

// ---- the callback ----
{
  const { ctx, page } = await fresh();
  const land = async (qs) => { await page.goto(`${BASE}/auth/callback${qs}`); await page.waitForLoadState("networkidle"); return new URL(page.url()); };
  const text = async () => (await page.locator("body").innerText());

  let u = await land("?error=access_denied&error_description=Access+denied&from=login");
  ok(u.pathname === "/login" && u.search === "", `cancel from sign-in: back on /login, clean URL (${u.pathname}${u.search})`);
  ok(!(await text()).includes(FAILED_LINE) && !/error|denied|fail/i.test((await page.getByRole("alert").allInnerTexts()).join()), "cancel: nothing is said, no alert");

  u = await land("?error=access_denied&from=register");
  ok(u.pathname === "/register" && u.search === "", "cancel from register: back on /register, nothing said");
  ok(!(await text()).includes(FAILED_LINE), "cancel from register: no failure line");

  u = await land("?error=server_error&error_code=unexpected_failure&from=register");
  ok(u.pathname === "/register" && u.searchParams.get("oauth") === "failed", "another error: back on /register?oauth=failed");
  ok((await text()).includes(FAILED_LINE), "another error: the one failure line is shown");
  ok(await page.getByRole("alert").filter({ hasText: FAILED_LINE }).count() === 1, "the line is an alert, once");

  u = await land("?code=not-a-real-code&from=login");
  ok(u.pathname === "/login" && u.searchParams.get("oauth") === "failed" && (await text()).includes(FAILED_LINE), "a code that will not exchange: failure line, no session");
  ok((await page.context().cookies()).every((c) => !/auth-token/.test(c.name)), "…and no session cookie was set");

  u = await land("");
  ok(u.pathname === "/login" && u.search === "" && !(await text()).includes(FAILED_LINE), "opened by hand: /login, nobody blamed");

  u = await land("?error=access_denied&from=login&next=%2Flibrary");
  ok(u.pathname === "/login" && u.searchParams.get("next") === "/library", "a cancel keeps the page they were bounced from");
  u = await land("?error=access_denied&from=login&next=%2F%2Fevil.com");
  ok(u.origin === BASE && !u.searchParams.get("next"), "an off-site next is dropped, the browser stays on this site");
  u = await land("?error=access_denied&from=https%3A%2F%2Fevil.com");
  ok(u.origin === BASE && u.pathname === "/login", "from is only ever login or register");

  await page.goto(`${BASE}/login?oauth=failed`);
  ok((await text()).includes(FAILED_LINE), "?oauth=failed on /login shows the line");
  await page.goto(`${BASE}/login`);
  ok(!(await text()).includes(FAILED_LINE), "a plain /login does not");
  await ctx.close();
}

// ---- the eye ----
for (const [scheme, w, h] of [["light", 390, 844], ["dark", 390, 844], ["light", 360, 740], ["dark", 360, 740]]) {
  const { ctx, page } = await fresh({ viewport: { width: w, height: h }, colorScheme: scheme });
  await page.addInitScript((s) => localStorage.setItem("grasp-theme", s), scheme);
  await page.goto(`${BASE}/register`);
  const toggles = page.getByRole("button", { name: /password$/ });
  ok((await toggles.count()) === 2, `${scheme} ${w}: two password toggles on register`);
  const mask = (loc) => loc.locator("span").first().evaluate((e) => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage);
  const t = toggles.first();
  const before = await mask(t);
  ok(/\/icons\/eye\.svg/.test(before), `${scheme} ${w}: hidden by default, plain eye (${before.slice(-18)})`);
  ok((await t.getAttribute("aria-pressed")) === "false" && (await t.innerText()).trim() === "Show", `${scheme} ${w}: reads Show, not pressed`);
  await page.screenshot({ path: join(SHOTS, `register-${scheme}-${w}-hidden.png`), fullPage: true });
  await t.focus(); await page.keyboard.press("Enter");
  const after = await mask(page.getByRole("button", { name: /^Hide password$/ }));
  ok(/\/icons\/eye-off\.svg/.test(after) && after !== before, `${scheme} ${w}: after Enter the icon is a DIFFERENT one (eye-off)`);
  ok((await page.getByRole("button", { name: /^Hide password$/ }).getAttribute("aria-pressed")) === "true", `${scheme} ${w}: pressed, reads Hide`);
  ok((await page.locator('input[name="password"]').getAttribute("type")) === "text", `${scheme} ${w}: the password is shown`);
  const box = await page.getByRole("button", { name: /^Hide password$/ }).boundingBox();
  const iconBox = await page.getByRole("button", { name: /^Hide password$/ }).locator("span").first().boundingBox();
  ok(box.height >= (w < 640 ? 43.5 : 35.5), `${scheme} ${w}: target ${Math.round(box.height)}px tall`);
  ok(Math.abs(iconBox.width - 20) < 0.5, `${scheme} ${w}: the icon stays 20px wide in both states`);
  await page.screenshot({ path: join(SHOTS, `register-${scheme}-${w}-shown.png`), fullPage: true });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${scheme} ${w}: no horizontal overflow`);
  await page.goto(`${BASE}/login?oauth=failed`);
  await page.screenshot({ path: join(SHOTS, `login-failed-${scheme}-${w}.png`), fullPage: true });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${scheme} ${w}: login with the failure line: no horizontal overflow`);
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed", "— screenshots in", SHOTS);
process.exit(failures ? 1 : 0);

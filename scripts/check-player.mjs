/**
 * The audio freeze, reproduced in a real browser (10 Nov 2026).
 *
 * An audio source whose listening copy finishes uploading while its page is open gets its <audio> element AFTER the player has mounted. The player
 * used to wire its listeners in a mount-only effect, found no element, and never wired it: the play button stayed on "Play", the time stayed at 0:00 and
 * the length at 0:00 until a reload. This plays the style guide's `LateAudioPreview` (an element whose URL arrives 600 ms after mount, component kept)
 * and requires the button to flip to "Pause", the clock to move and the length to appear. It FAILS on the old behaviour (proved by putting the old
 * effect back; see CLAUDE.md).
 *
 * NOT IN `npm run verify`: it needs Chrome and a running server (BASE_URL overrides http://localhost:3000). Exits 2 when either is missing.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
} catch (e) {
  console.error("Could not start Chrome.\n" + String(e instanceof Error ? e.message : e));
  process.exit(2);
}
const page = await (await browser.newContext()).newPage();
try {
  await page.goto(BASE + "/styleguide", { waitUntil: "domcontentloaded", timeout: 30000 });
} catch (e) {
  console.error(`No server answering at ${BASE}.\n` + String(e instanceof Error ? e.message : e));
  await browser.close();
  process.exit(2);
}
const failures = [];
const check = (ok, what) => {
  console.log(`  ${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures.push(what);
};

const block = page.locator("[data-late-audio]").first();
await block.scrollIntoViewIfNeeded();
check((await block.locator("audio").count()) === 0, "the player mounts with no <audio> element: there is nothing to play yet");
await page.waitForSelector('[data-late-audio][data-url-arrived="yes"] audio', { state: "attached", timeout: 10000 });
check(true, "then the URL arrives and the <audio> element appears, the component kept");

const play = block.getByRole("button", { name: "Play", exact: true });
check(await play.isEnabled(), "Play is enabled now there is something to play");
await play.click();
let flipped = true;
try {
  await block.getByRole("button", { name: "Pause", exact: true }).waitFor({ timeout: 4000 });
} catch {
  flipped = false;
}
check(flipped, 'the play button flips to "Pause": the element\'s events reach the player (it stayed on "Play" before the fix)');
// The clock must MOVE; poll for it rather than guess how long the browser takes to start a file (a busy dev server made a fixed wait flaky).
await page.waitForFunction(() => { const b = document.querySelector("[data-late-audio]"); const s = b && [...b.querySelectorAll(".text-caption span")].map((x) => x.textContent); return s && s.length === 2 && s[0] !== "0:00"; }, null, { timeout: 6000 }).catch(() => {});
const clock = await block.locator(".text-caption span").allTextContents();
check(clock.length === 2 && clock[0] !== "0:00", `the clock moves: ${JSON.stringify(clock)} (it stayed at 0:00 before the fix)`);
check(clock[1] === "0:03", `and the length appears: ${clock[1]}`);

/* ------------------------------------------------------------------------------------------------ the video player */
// The pane is the style guide's `LocalVideoPreview`: a real six-second WebM built in the page and played from a blob: URL, like a file the reader chose.
const opacityOf = (pg) => pg.locator("[data-local-video] [data-media-controls]").first().evaluate((el) => Number(getComputedStyle(el).opacity));
const settle = (pg, ms = 450) => pg.waitForTimeout(ms);
async function openVideo(ctx, width, height) {
  const pg = await ctx.newPage();
  await pg.setViewportSize({ width, height });
  await pg.goto(BASE + "/styleguide", { waitUntil: "domcontentloaded", timeout: 30000 });
  const pane = pg.locator("[data-local-video]").first();
  await pane.waitFor({ state: "attached" });
  await pg.waitForSelector('[data-local-video][data-ready="yes"]', { state: "attached", timeout: 20000 });
  await pane.scrollIntoViewIfNeeded();
  return { pg, pane };
}

console.log("\nvideo player, mouse:");
{
  const { pg, pane } = await openVideo(await browser.newContext(), 1280, 900);
  const stage = pane.locator("[data-media-stage]");
  check((await opacityOf(pg)) === 1, "paused: the controls are up (a still picture with nothing to press is a dead end)");
  check((await stage.locator("video").getAttribute("src"))?.startsWith("blob:"), "the picture plays from a blob: URL (the file on the reader's own machine)");
  await pg.mouse.move(5, 5);
  await pane.getByRole("button", { name: "Play", exact: true }).click();
  await pane.getByRole("button", { name: "Pause", exact: true }).waitFor({ timeout: 4000 });
  await pg.mouse.move(5, 5);
  await settle(pg);
  check((await opacityOf(pg)) === 0, "playing, pointer away: the controls fade out");
  const box = await stage.boundingBox();
  await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await settle(pg);
  check((await opacityOf(pg)) === 1, "pointer over the picture: they appear");
  await pg.mouse.move(5, 5);
  await settle(pg);
  check((await opacityOf(pg)) === 0, "pointer leaves: they fade again");
  await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
  check((await pane.getByRole("button", { name: "Play", exact: true }).count()) === 1, "a mouse click on the picture pauses it");
  await settle(pg, 200);
  await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 3);
  await settle(pg, 300);
  check((await pane.getByRole("button", { name: "Pause", exact: true }).count()) === 1, "and plays it again");
  await pg.mouse.move(5, 5);
  await pane.getByRole("button", { name: "Pause", exact: true }).click({ force: true }).catch(() => {});

  // keyboard: focus alone brings the controls up
  await pg.mouse.move(5, 5);
  await settle(pg);
  await pg.keyboard.press("Tab");
  await pane.getByRole("button", { name: /^(Play|Pause)$/ }).first().focus();
  await settle(pg);
  check((await opacityOf(pg)) === 1, "keyboard focus on a control brings the controls up");

  // PINNED: scrolling the list carries the lists away and leaves the picture and the tabs
  const geometry = () => pane.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const pin = el.querySelector("[data-media-pin]").getBoundingClientRect();
    const st = el.querySelector("[data-media-stage]").getBoundingClientRect();
    return { scrollTop: el.scrollTop, pinTop: Math.round(pin.top - top), pinH: Math.round(pin.height), stageTop: Math.round(st.top - top), stageH: Math.round(st.height), stageBottom: Math.round(st.bottom - top), paneH: el.clientHeight };
  });
  const at0 = await geometry();
  await pane.evaluate((el) => { el.scrollTop = 1500; });
  await settle(pg, 250);
  const far = await geometry();
  check(far.scrollTop > 800, `the list scrolled (${far.scrollTop}px)`);
  check(far.stageBottom > 100 && far.stageTop >= 0 && far.stageTop < 40, `THE PLAYER STAYS: the picture is still at the top of the pane after scrolling ${far.scrollTop}px (top ${far.stageTop}px)`);
  check(Math.abs(far.pinH - at0.pinH) < 2, `and the pinned block is the same size, ${far.pinH}px (${at0.pinH}px at the top)`);
  console.log(`  · desktop pane ${at0.paneH}px tall: stage ${far.stageH}px of a pinned ${far.pinH}px`);
  await pg.close();
}

console.log("\nvideo player, touch (a finger has no hover):");
{
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const { pg, pane } = await openVideo(ctx, 390, 844);
  const stage = pane.locator("[data-media-stage]");
  await pane.getByRole("button", { name: "Play", exact: true }).tap();
  await pane.getByRole("button", { name: "Pause", exact: true }).waitFor({ timeout: 4000 });
  check((await opacityOf(pg)) === 1, "a tap on Play: the controls are up");
  await settle(pg, 3600);
  check((await opacityOf(pg)) === 0, "a few seconds later, still playing and untouched: they fade");
  const box = await stage.boundingBox();
  await pg.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
  await settle(pg, 350);
  check((await opacityOf(pg)) === 1, "a tap on the picture shows them");
  check((await pane.getByRole("button", { name: "Pause", exact: true }).count()) === 1, "and does NOT also pause it (the click after a tap is not a toggle)");
  await pg.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
  await settle(pg, 350);
  check((await opacityOf(pg)) === 0, "a second tap on the picture, while it plays, hides them again");
  await pg.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
  await settle(pg, 3600);
  check((await opacityOf(pg)) === 0, "and shown by a tap they fade on their own after about three seconds");
  await pane.getByRole("button", { name: "Pause", exact: true }).tap({ force: true }).catch(() => {});
  await pg.close();
  await ctx.close();
}

/* ---- the pinned height at the widths that matter: 360 and 390, a 16px gutter each side ---- */
console.log("\nthe pinned height on a phone (the player plus the tabs; the range row adds to it):");
for (const [vw, vh] of [[360, 740], [390, 844]]) {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: vw, height: vh } });
  const { pg, pane } = await openVideo(ctx, vw, vh);
  // The real source page gives the player `vw - 32` px; the style guide's pane is narrower, so it is widened to exactly that for the measurement.
  await pane.evaluate((el, w) => { el.style.width = `${w + 34}px`; el.style.maxWidth = "none"; el.style.padding = "0"; el.style.border = "0"; el.style.marginLeft = "-0px"; el.style.width = `${w}px`; }, vw - 32);
  const read = () => pane.evaluate((el) => ({ pin: Math.round(el.querySelector("[data-media-pin]").getBoundingClientRect().height), stage: Math.round(el.querySelector("[data-media-stage]").getBoundingClientRect().height), w: Math.round(el.querySelector("[data-media-stage]").getBoundingClientRect().width), sticky: getComputedStyle(el.querySelector("[data-media-pin]")).position }));
  const plain = await read();
  await pane.getByRole("button", { name: "More options", exact: true }).tap();
  await pane.getByRole("menuitem", { name: "Select Part" }).tap();
  await settle(pg, 400);
  const withRange = await read();
  const pct = (n) => `${Math.round((n / vh) * 100)}%`;
  console.log(`  · ${vw}x${vh}: stage ${plain.w}x${plain.stage}, PINNED ${plain.pin}px = ${pct(plain.pin)} of the screen; with a range applied ${withRange.pin}px = ${pct(withRange.pin)} (position: ${plain.sticky} / ${withRange.sticky})`);
  check(plain.sticky === "sticky", `${vw}: it pins`);
  check(plain.pin / vh < 0.4, `${vw}: the pinned player and tabs take under 40% of the screen (${pct(plain.pin)})`);
  // THE FROM/TO ROW DOES NOT PIN (11 Nov 2026): a range changes nothing about the pinned block, on any window, so the short-window special case is gone.
  check(withRange.sticky === "sticky", `${vw}x${vh}: WITH a range applied the block STILL pins (it used to stop pinning under 760px tall)`);
  check(Math.abs(withRange.pin - plain.pin) <= 1, `${vw}: and is the same size with a range, ${withRange.pin}px against ${plain.pin}px (it was +100px)`);
  await pg.close();
  await ctx.close();
}

/* ---- the From/To row scrolls away; the handles, on the pinned scrubber, stay ---- */
console.log("\nthe range row (not pinned) and its handles (pinned):");
for (const [vw, vh] of [[390, 844], [360, 740]]) {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: vw, height: vh } });
  const { pg, pane } = await openVideo(ctx, vw, vh);
  await pane.evaluate((el, w) => { el.style.width = `${w}px`; el.style.maxWidth = "none"; el.style.padding = "0"; el.style.border = "0"; }, vw - 32);
  const rel = (sel) => pane.evaluate((el, s) => { const n = el.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); const p = el.getBoundingClientRect(); return { top: Math.round(r.top - p.top), bottom: Math.round(r.bottom - p.top), h: Math.round(r.height) }; }, sel);
  // Scroll the list well down, THEN press Select Part from the pinned menu: the row must come into view.
  await pane.evaluate((el) => { el.scrollTop = 600; });
  await settle(pg, 250);
  await pane.getByRole("button", { name: "More options", exact: true }).tap();
  await pane.getByRole("menuitem", { name: "Select Part" }).tap();
  await settle(pg, 500);
  const pinBottom = (await rel("[data-media-pin]")).bottom;
  const rowAt = await pane.evaluate((el) => { const f = [...el.querySelectorAll("label")].find((x) => /^From/i.test(x.textContent ?? "")); if (!f) return null; const r = f.getBoundingClientRect(); const p = el.getBoundingClientRect(); return { top: Math.round(r.top - p.top), bottom: Math.round(r.bottom - p.top), paneH: el.clientHeight }; });
  check(rowAt !== null && rowAt.top >= pinBottom - 1 && rowAt.bottom <= rowAt.paneH, `${vw}: pressing Select Part with the list scrolled brings the From/To fields into view, below the pinned block (fields at ${rowAt?.top}-${rowAt?.bottom}px, pinned block ends at ${pinBottom}px)`);
  // Now scroll further: the fields scroll away, the handles do not.
  await pane.evaluate((el) => { el.scrollTop = 2000; });
  await settle(pg, 250);
  const gone = await pane.evaluate((el) => { const f = [...el.querySelectorAll("label")].find((x) => /^From/i.test(x.textContent ?? "")); if (!f) return "absent"; const r = f.getBoundingClientRect(); const p = el.getBoundingClientRect(); return r.bottom <= p.top + 1 ? "scrolled away" : "still showing"; });
  check(gone === "scrolled away", `${vw}: scrolled down, the From/To fields scroll away with the list (${gone})`);
  const handle = await pane.evaluate((el) => { const h = el.querySelector('[aria-label="Part starts at"]'); const pin = el.querySelector("[data-media-pin]"); if (!h) return null; const r = h.getBoundingClientRect(); const p = pin.getBoundingClientRect(); return { inside: pin.contains(h), visible: r.top >= p.top - 1 && r.bottom <= p.bottom + 1 }; });
  check(handle?.inside && handle?.visible, `${vw}: and the handles are still there on the pinned scrubber (so a range is always obvious): ${JSON.stringify(handle)}`);
  const afterScroll = await rel("[data-media-pin]");
  check(Math.abs(afterScroll.h - (await rel("[data-media-pin]")).h) <= 1 && afterScroll.top <= 30, `${vw}: the player is still at the top of the pane`);
  await pg.close();
  await ctx.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log("\nplayer: the late-arriving audio is wired");

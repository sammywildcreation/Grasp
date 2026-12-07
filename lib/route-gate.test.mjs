import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { isStyleguideClosed, isStyleguidePath, rootDestination } from "./route-gate.ts";

test("the style guide is closed on Vercel and open everywhere else", () => {
  assert.equal(isStyleguideClosed({ VERCEL: "1" }), true);
  assert.equal(isStyleguideClosed({}), false);
  assert.equal(isStyleguideClosed({ VERCEL: "" }), false);
});

test("the style guide path matches itself and what is under it, nothing else", () => {
  assert.equal(isStyleguidePath("/styleguide"), true);
  assert.equal(isStyleguidePath("/styleguide/x"), true);
  assert.equal(isStyleguidePath("/styleguides"), false);
  assert.equal(isStyleguidePath("/home"), false);
  assert.equal(isStyleguidePath("/"), false);
});

test("the root goes to Home when signed in and renders the landing page otherwise", () => {
  assert.equal(rootDestination(true), "/home");
  assert.equal(rootDestination(false), null);
});

test("the proxy applies all three, the gate before any auth work", () => {
  const src = readFileSync(new URL("./supabase/proxy.ts", import.meta.url), "utf8");
  const gate = src.indexOf("isStyleguideClosed(process.env)");
  assert.ok(gate > 0 && gate < src.indexOf("isSupabaseConfigured()"));
  assert.match(src, /status: 404/);
  assert.match(src, /rootDestination\(Boolean\(user\)\)/);
  // No auth configured: "/" is public and falls through to the page; the only redirect to /login is for a protected route.
  assert.doesNotMatch(src, /rootDestination\(false\)/);
  const unconfigured = src.slice(src.indexOf("!isSupabaseConfigured()"), src.indexOf("supabaseEnv()"));
  assert.doesNotMatch(unconfigured, /pathname === "\/"/);
  // The landing page has one address. A second public route for it would be a second place to keep right.
  assert.doesNotMatch(src, /\/welcome/);
});

test("the root page is the landing page: static, no redirect, no session", () => {
  const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const code = page.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /redirect\(/);
  assert.doesNotMatch(code, /cookies|headers|supabase|force-dynamic/);
  assert.match(code, /<LandingHero \/>/);
  assert.doesNotMatch(page, /styleguide|Phase 0/);
});

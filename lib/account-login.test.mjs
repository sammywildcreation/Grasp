import { strict as assert } from "node:assert";
import test from "node:test";
import { hasPasswordLogin } from "./account-login.ts";

test("an account that lists email has a password", () => {
  assert.equal(hasPasswordLogin({ provider: "email", providers: ["email"] }), true);
  assert.equal(hasPasswordLogin({ provider: "email", providers: ["email", "google"] }), true);
  assert.equal(hasPasswordLogin({ provider: "google", providers: ["google", "email"] }), true, "Google first, password added since");
});

test("an account that is positively Google-only has none", () => {
  assert.equal(hasPasswordLogin({ provider: "google", providers: ["google"] }), false);
});

test("what the token does not say clearly counts as HAVING a password: never tell someone with one that they have none", () => {
  for (const m of [undefined, null, {}, "x", 5, { providers: [] }, { providers: "google" }, { providers: [1, null] }, { provider: 5 }]) {
    assert.equal(hasPasswordLogin(m), true, JSON.stringify(m));
  }
});

test("a single provider with no list is read as it is", () => {
  assert.equal(hasPasswordLogin({ provider: "google" }), false);
  assert.equal(hasPasswordLogin({ provider: "email" }), true);
});

import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { passwordState } from "./account-password.ts";

test("the database's boolean is the answer", () => {
  assert.equal(passwordState(true, null), "yes");
  assert.equal(passwordState(false, null), "no");
});

test("anything that is not a clear true or false is UNKNOWN, never a guess either way", () => {
  for (const [data, error] of [[null, null], [undefined, null], ["true", null], [1, null], [0, null], [{}, null], [[], null], [true, { message: "x" }], [false, new Error("x")], [null, { code: "PGRST202" }]]) {
    assert.equal(passwordState(data, error), "unknown", JSON.stringify([data, String(error)]));
  }
});

test("nothing infers a password from a token or a login list any more", () => {
  for (const f of ["../app/(app)/settings/privacy/page.tsx", "../components/PrivacySettings.tsx", "./account-password.ts"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    assert.doesNotMatch(src, /app_metadata|providers|identities|hasPasswordLogin/, f);
  }
});

import { strict as assert } from "node:assert";
import test from "node:test";
import { DELETE_ACCOUNT_COPY as C, deleteMessage, deleteResultFrom } from "./delete-account.ts";
import { ACCOUNT_DELETED_PARAM, ACCOUNT_DELETED_VALUE, isAccountDeleted } from "./auth/account-deleted.ts";

test("THE WORDS: Sam's body copy, verbatim, and the frame's heading", () => {
  assert.equal(C.heading, "This action cannot be undone.");
  assert.equal(C.body, "Everything in your account goes with it — every source you've uploaded, and every summary, quiz and set of flashcards made from them.");
  // SAID ONCE: the heading carries "cannot be undone"; the body does not repeat it.
  assert.equal(`${C.heading} ${C.body}`.match(/cannot be undone/gi).length, 1);
  assert.doesNotMatch(C.body, /undone/i);
  assert.equal(C.deleted, "Your account has been deleted.");
  assert.equal(C.title, "Delete Account");
  assert.equal(C.confirm, "Delete Account");
});

test("the copy claims no posts and does not claim we keep nothing anywhere (backups are not ours to speak for)", () => {
  const all = JSON.stringify(C).toLowerCase();
  assert.ok(!/\bposts?\b|personal information|profile,/.test(all));
  assert.ok(!/nothing (is )?(kept|stored|left)|no (copies|backups)|permanently erased|everywhere/.test(all));
  assert.ok(!/password/.test(all), "no password anywhere in this flow (Sam's ruling)");
});

test("each answer of the function becomes one result", () => {
  assert.deepEqual(deleteResultFrom(200, { ok: true }), { ok: true });
  assert.deepEqual(deleteResultFrom(502, { ok: false, error: "storage_failed" }), { ok: false, error: "storage_failed" });
  assert.deepEqual(deleteResultFrom(500, { ok: false, error: "delete_failed" }), { ok: false, error: "delete_failed" });
  assert.deepEqual(deleteResultFrom(401, { ok: false, error: "not_signed_in" }), { ok: false, error: "signed_out" });
  assert.deepEqual(deleteResultFrom(403, {}), { ok: false, error: "signed_out" });
  assert.deepEqual(deleteResultFrom(null, null), { ok: false, error: "unreachable" });
  assert.deepEqual(deleteResultFrom(500, null), { ok: false, error: "failed" });
  assert.deepEqual(deleteResultFrom(200, {}), { ok: false, error: "failed" }, "a 200 that does not say ok is not a deletion");
  assert.deepEqual(deleteResultFrom(200, { ok: false }), { ok: false, error: "failed" });
  assert.deepEqual(deleteResultFrom(200, "ok"), { ok: false, error: "failed" });
});

test("each failure has its own sentence, true of the account NOW, and none carries raw text", () => {
  const errs = ["storage_failed", "delete_failed", "signed_out", "unreachable", "failed"];
  assert.equal(new Set(errs.map(deleteMessage)).size, 5);
  assert.match(deleteMessage("storage_failed"), /still here/);
  assert.match(deleteMessage("storage_failed"), /some of your files may already be gone/);
  assert.match(deleteMessage("delete_failed"), /files are gone/);
  assert.match(deleteMessage("delete_failed"), /couldn't remove the account/);
});

test("the sign-in page's line is asked for by exactly deleted=1", () => {
  assert.equal(ACCOUNT_DELETED_PARAM, "deleted");
  assert.equal(ACCOUNT_DELETED_VALUE, "1");
  assert.equal(isAccountDeleted("1"), true);
  for (const v of [undefined, "", "0", "true", "yes", ["1"], "1 "]) assert.equal(isAccountDeleted(v), false, String(v));
  assert.equal(C.after, "/login?deleted=1");
});

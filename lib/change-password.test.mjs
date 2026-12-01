import { strict as assert } from "node:assert";
import test from "node:test";
import { CHANGE_PASSWORD_COPY, changeMessage, changePassword } from "./change-password.ts";

/** A recording auth client. Each call is logged in order; each answer can be set. */
function client(over = {}) {
  const calls = [];
  const answer = (name, dflt) => async (args) => {
    calls.push([name, args]);
    const v = over[name] ?? dflt;
    if (v instanceof Error) throw v;
    return typeof v === "function" ? v(args) : v;
  };
  return {
    calls,
    auth: {
      signInWithPassword: answer("signIn", { error: null }),
      updateUser: answer("update", { error: null }),
      signOut: answer("signOut", { error: null }),
    },
  };
}
const good = { email: "sam@example.com", current: "OldPass1x", next: "NewPass1x", confirm: "NewPass1x" };
const names = (c) => c.calls.map((x) => x[0]);

test("the happy path: verify the current password with a real sign-in, set the new one, end every other session, in that order", async () => {
  const c = client();
  assert.deepEqual(await changePassword(c, good), { ok: true, othersSignedOut: true });
  assert.deepEqual(names(c), ["signIn", "update", "signOut"]);
  assert.deepEqual(c.calls[0][1], { email: "sam@example.com", password: "OldPass1x" });
  assert.deepEqual(c.calls[1][1], { password: "NewPass1x" });
  assert.deepEqual(c.calls[2][1], { scope: "others" });
});

test("a wrong current password is refused BEFORE anything is changed and no session is ended", async () => {
  const c = client({ signIn: { error: { status: 400, code: "invalid_credentials", message: "Invalid login credentials" } } });
  assert.deepEqual(await changePassword(c, good), { ok: false, error: "wrong_current" });
  assert.deepEqual(names(c), ["signIn"]);
});

test("an empty current password is refused without asking the server", async () => {
  const c = client();
  assert.deepEqual(await changePassword(c, { ...good, current: "" }), { ok: false, error: "wrong_current" });
  assert.deepEqual(c.calls, []);
});

test("the new password must follow THE rule and match its confirmation, checked before any call", async () => {
  for (const [patch, error] of [
    [{ next: "short1A", confirm: "short1A" }, "rule"],
    [{ next: "alllowercase1", confirm: "alllowercase1" }, "rule"],
    [{ next: "ALLUPPERCASE1", confirm: "ALLUPPERCASE1" }, "rule"],
    [{ next: "NoNumbersHere", confirm: "NoNumbersHere" }, "rule"],
    [{ confirm: "NewPass1y" }, "mismatch"],
  ]) {
    const c = client();
    assert.deepEqual(await changePassword(c, { ...good, ...patch }), { ok: false, error }, JSON.stringify(patch));
    assert.deepEqual(c.calls, []);
  }
});

test("a mismatch is reported before a rule failure (the person typed two different things)", async () => {
  assert.deepEqual(await changePassword(client(), { ...good, next: "x", confirm: "y" }), { ok: false, error: "mismatch" });
});

test("a new password equal to the current one is refused in words and changes nothing", async () => {
  const c = client();
  assert.deepEqual(await changePassword(c, { ...good, current: "NewPass1x" }), { ok: false, error: "same" });
  assert.deepEqual(names(c), ["signIn"]);
});

test("no signed-in email is a dead session", async () => {
  assert.deepEqual(await changePassword(client(), { ...good, email: null }), { ok: false, error: "signed_out" });
});

test("the connection: no answer to the sign-in, to the update, or a throw, is 'unreachable' and never 'wrong password'", async () => {
  for (const over of [
    { signIn: { error: { name: "AuthRetryableFetchError", status: 0 } } },
    { signIn: new Error("boom") },
    { update: { error: { name: "AuthRetryableFetchError", status: 0 } } },
    { update: new Error("boom") },
  ]) {
    assert.deepEqual(await changePassword(client(over), good), { ok: false, error: "unreachable" }, JSON.stringify(Object.keys(over)));
  }
});

test("a rate limit or a server error at the sign-in is a failure, not a claim that the password is wrong", async () => {
  for (const status of [429, 500, 503]) {
    const logs = [];
    assert.deepEqual(await changePassword(client({ signIn: { error: { status } } }), good, (l) => logs.push(l)), { ok: false, error: "failed" });
    assert.equal(logs.length, 1);
    assert.match(logs[0], new RegExp(String(status)));
  }
});

test("what the server says about the update: same password, a weak one, a dead session, anything else", async () => {
  const run = (error) => changePassword(client({ update: { error } }), good);
  assert.deepEqual(await run({ status: 422, code: "same_password" }), { ok: false, error: "same" });
  assert.deepEqual(await run({ status: 422, code: "weak_password" }), { ok: false, error: "rule" });
  assert.deepEqual(await run({ status: 401 }), { ok: false, error: "signed_out" });
  assert.deepEqual(await run({ status: 403 }), { ok: false, error: "signed_out" });
  const logs = [];
  assert.deepEqual(await changePassword(client({ update: { error: { status: 500, code: "unexpected" } } }), good, (l) => logs.push(l)), { ok: false, error: "failed" });
  assert.equal(logs.length, 1);
});

test("a failed update ends NO other session", async () => {
  const c = client({ update: { error: { status: 500 } } });
  await changePassword(c, good);
  assert.ok(!names(c).includes("signOut"));
});

test("if ending the other sessions fails the password IS changed, and the screen is not told others were signed out", async () => {
  for (const over of [{ signOut: { error: { status: 500 } } }, { signOut: new Error("boom") }]) {
    const logs = [];
    const r = await changePassword(client(over), good, (l) => logs.push(l));
    assert.deepEqual(r, { ok: true, othersSignedOut: false });
    assert.equal(logs.length, 1);
  }
});

test("no raw error text ever leaves: every outcome is a code, and the words are ours", async () => {
  const secret = "RAW_SERVER_TEXT_9f3";
  for (const over of [{ signIn: { error: { status: 400, message: secret } } }, { update: { error: { status: 500, message: secret, code: "x" } } }]) {
    const r = await changePassword(client(over), good);
    assert.equal(r.ok, false);
    assert.ok(!JSON.stringify(r).includes(secret));
    assert.ok(!changeMessage(r.error).includes(secret));
  }
});

test("THE WORDS: wrong current is Sam's sentence; success says other devices were signed out", () => {
  assert.equal(CHANGE_PASSWORD_COPY.wrongCurrent, "That isn't your current password.");
  assert.equal(CHANGE_PASSWORD_COPY.done, "Password changed. You've been signed out on your other devices.");
  assert.equal(CHANGE_PASSWORD_COPY.doneOthersKept, "Password changed.");
  assert.equal(changeMessage("wrong_current"), "That isn't your current password.");
  for (const e of ["wrong_current", "rule", "mismatch", "same", "signed_out", "unreachable", "failed"]) assert.ok(changeMessage(e).length > 10);
  assert.equal(new Set(["wrong_current", "rule", "mismatch", "same", "signed_out", "unreachable", "failed"].map(changeMessage)).size, 7, "each outcome has its own sentence");
});

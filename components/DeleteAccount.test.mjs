import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivacySettings } from "./PrivacySettings.tsx";
import { DELETE_ACCOUNT_COPY as C } from "../lib/delete-account.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const render = (preview = {}, extra = {}) => renderToStaticMarkup(createElement(PrivacySettings, { fixture: true, hasPassword: true, preview, ...extra }));
const panel = (h) => h.slice(h.indexOf("data-delete-panel"));

test("the row, closed: title and line as drawn, a red Delete button with the trash glyph, under a hairline, below Change Password", () => {
  const h = render();
  const row = h.slice(h.indexOf("data-delete-account"));
  assert.match(row, /<h3[^>]*>Delete Account<\/h3>/);
  assert.match(row, /Manage the process of deleting account\./);
  assert.match(row, />Delete<\/button>/);
  assert.match(row, /delete-02\.svg/, "the exported trash glyph");
  assert.match(row, /text-state-error-text/, "red ink on the token that carries 14px text");
  assert.doesNotMatch(row, /data-delete-panel|This action cannot be undone/);
  assert.ok(h.indexOf("data-change-password") < h.indexOf("<hr") && h.indexOf("<hr") < h.indexOf("data-delete-account"));
});

test("the row is there for EVERY account: with a password, without one, and when the database could not say", () => {
  for (const hasPassword of [true, false, null]) {
    const h = render({}, { hasPassword });
    assert.match(h, /data-delete-account/, String(hasPassword));
    assert.match(h, />Delete<\/button>/, String(hasPassword));
  }
});

test("the warning panel: the frame's heading in the error treatment, Sam's body, Discard, and a red Delete Account", () => {
  const h = render({ deleteOpen: true });
  const p = panel(h);
  assert.match(p, /<h3[^>]*>Delete Account<\/h3>/);
  assert.match(p, /data-inline-error[^>]*>[\s\S]*This action cannot be undone\./);
  assert.match(p, /data-delete-body[^>]*>Everything in your account goes with it — every source you&#x27;ve uploaded, and every summary, quiz and set of flashcards made from them\.<\/p>/);
  assert.equal((p.match(/cannot be undone/gi) ?? []).length, 1, "said once, in the heading"); 
  assert.match(p, />Discard<\/button>/);
  assert.match(p, /bg-fill-error[^>]*>Delete Account<\/button>/, "the destructive button");
  assert.doesNotMatch(p, />Delete<\/button>/, "the row's own button gives way to the panel");
});

test("NO PASSWORD, for anyone: the panel has no field of any kind, no 'Confirm Deletion', nothing to type", () => {
  for (const hasPassword of [true, false, null]) {
    const p = panel(render({ deleteOpen: true }, { hasPassword }));
    assert.doesNotMatch(p, /<input|<textarea|type="password"|Confirm Deletion|Provide your password|By entering your password/, String(hasPassword));
  }
  const src = strip(read("./PrivacySettings.tsx"));
  const del = src.slice(src.indexOf("data-delete-account"));
  assert.doesNotMatch(del, /AuthField|type="password"|Confirm Deletion|currentPassword/);
});

test("the frame's 'posts' wording is gone, and nothing claims we keep nothing", () => {
  const h = render({ deleteOpen: true });
  assert.doesNotMatch(h, /posts|personal information/i);
  assert.doesNotMatch(h, /nothing is (kept|stored)|permanently erased from|no backups/i);
});

test("a failure is said in the panel, in words true of the account, and the panel stays", () => {
  for (const [key, text] of [["storage", "We couldn&#x27;t finish deleting your account. It&#x27;s still here, though some of your files may already be gone. Try again."], ["account", "Your files are gone, but we couldn&#x27;t remove the account itself. Try again."], ["unreachable", "We couldn&#x27;t reach the server. Check your connection and try again."]]) {
    const failure = { storage: C.storageFailed, account: C.deleteFailed, unreachable: C.unreachable }[key];
    const h = render({ deleteOpen: true, deleteFailure: failure });
    const p = panel(h);
    assert.ok(p.includes(text), key);
    assert.equal((p.match(/data-inline-error/g) ?? []).length, 2, "the standing warning and the failure");
    assert.match(p, />Delete Account<\/button>/, "still there to try again");
  }
});

test("WIRING: the press calls the action; a result of ok is a FULL page load to the sign-in page; a failure is shown; Discard is off and Delete is busy while it runs", () => {
  const s = strip(read("./PrivacySettings.tsx"));
  assert.match(s, /await deleteMyAccount\(\)/);
  assert.match(s, /window\.location\.assign\(D\.after\)/, "a full load, so nothing of the signed-in app stays in memory");
  assert.match(s, /if \(fixture\) \{\s*setDeletedFixture\(true\);\s*setConfirming\(false\);\s*\} else \{\s*window\.location\.assign\(D\.after\);\s*\}/, "the style guide never navigates, the app always does");
  assert.doesNotMatch(s, /router\.push|useRouter/);
  assert.match(s, /setDeleteFailure\(deleteMessage\(result\.error\)\)/);
  assert.match(s, /setDeleteFailure\(D\.unreachable\)/, "a thrown error is the connection line, never its own text");
  assert.match(s, /if \(deleting\) return;/, "a second press cannot send twice");
  assert.match(s, /onClick=\{closeDelete\} disabled=\{deleting\}/);
  assert.match(s, /disabled=\{deleting\} aria-busy=\{deleting \|\| undefined\}/);
  assert.match(s, /\{deleting \? D\.deleting : D\.confirm\}/);
  // The fixture never sends anything.
  assert.match(s, /fixture\s*\?\s*await new Promise<DeleteResult>/);
});

test("focus opens on Discard, the safe button (as the source delete's confirm does)", () => {
  const s = strip(read("./PrivacySettings.tsx"));
  assert.match(s, /if \(confirming\) deleteButtons\.current\?\.querySelector<HTMLButtonElement>\("button"\)\?\.focus\(\);/);
  const p = panel(render({ deleteOpen: true }));
  const first = /<button[^>]*>([^<]*)<\/button>/.exec(p);
  assert.equal(first[1], "Discard", "Discard is the first button in the panel");
});

test("THE ACTION: asks the function, never takes an id from the caller, ends the session only on success, and does not redirect", () => {
  const a = strip(read("../app/(app)/actions.ts"));
  const fn = a.slice(a.indexOf("export async function deleteMyAccount"));
  assert.match(fn, /functions\.invoke\("delete-account", \{ body: \{\} \}\)/, "an EMPTY body: there is no way to name someone else");
  assert.doesNotMatch(fn, /deleteMyAccount\([^)]+\)/, "no argument");
  assert.match(fn, /if \(!claims\?\.claims\) return \{ ok: false, error: "signed_out" \}/);
  assert.ok(fn.indexOf("signOut") > fn.indexOf("if (result.ok)"), "the session is ended only after a success");
  assert.match(fn, /if \(result\.ok\) \{\s*try \{\s*await supabase\.auth\.signOut\(\);/);
  assert.doesNotMatch(fn, /redirect\(/);
  assert.match(fn, /FunctionsFetchError/);
});

test("THE SIGN-IN PAGE says the account is gone, in the existing Notice, one line, above the form, only for deleted=1", () => {
  const p = strip(read("../app/(auth)/login/page.tsx"));
  assert.match(p, /\[ACCOUNT_DELETED_PARAM\]: deleted/);
  assert.match(p, /if \(isAccountDeleted\(deleted\)\) \{[\s\S]*<Notice title=\{DELETE_ACCOUNT_COPY\.deleted\} \/>[\s\S]*\{form\}/);
  assert.ok(p.indexOf("isSessionEnded(session)") < p.indexOf("isAccountDeleted(deleted)"), "a session that ended is still said first");
  assert.match(read("../components/Notice.tsx"), /export function Notice/, "an existing component, no new one");
});

test("the Edge Function is in the type-check and the harness list, and the browser never holds the service key", () => {
  assert.match(read("../package.json"), /delete-account\/index\.ts/);
  const all = ["PrivacySettings.tsx", "../lib/delete-account.ts", "../app/(app)/actions.ts"].map((f) => strip(read(f))).join("\n");
  assert.doesNotMatch(all, /SERVICE_ROLE|service_role|admin\.deleteUser/);
});

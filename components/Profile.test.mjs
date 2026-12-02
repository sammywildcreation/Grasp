/**
 * Profile Settings (slice 2, 25 Nov 2026): three fields (picture, Full Name editable, Email read-only), Discard and Save as drawn, the picture shown in
 * the sidebar, the account menu and the phone's top bar with the initials as the fallback, and the pieces behind it.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileSettings } from "./ProfileSettings.tsx";
import { Avatar, initialsOf } from "./Avatar.tsx";
import { AccountMenuView } from "./AccountMenu.tsx";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const profileSrc = read("./ProfileSettings.tsx");
const actions = read("../app/(app)/actions.ts");
const layout = read("../app/(app)/layout.tsx");
const page = read("../app/(app)/settings/profile/page.tsx");
const avatarImage = read("../lib/avatar-image.ts");
const migration = read("../supabase/migrations/20261125125601_profile_avatar.sql");

const INITIAL = { fullName: "Samuel Balogun", avatarUrl: null, email: "sam@gmail.com" };
const form = (over = {}, props = {}) => renderToStaticMarkup(createElement(ProfileSettings, { initial: { ...INITIAL, ...over }, fixture: true, ...props }));

test("three things: the picture, Full Name and Email Address, under the frame's heading", () => {
  const html = form();
  assert.match(html, />Profile Settings</);
  assert.match(html, />Upload Image</);
  assert.match(html, />Min 400x400px, PNG or JPEG</);
  assert.match(html, /for="profile-name"[^>]*>Full Name/);
  assert.match(html, /for="profile-email"[^>]*>Email Address/);
});

test("Gender, Phone Number and Address are not in the section at all", () => {
  const html = form({}, { feedbackAddress: "" }); // CHANGED ON PURPOSE (2 Dec 2026): the shipped address is set now, so the "no address" wording is tested with an explicit empty one
  assert.doesNotMatch(html.replace(/Email Address/g, "").replace(/To change your email address, get in touch\./, ""), /Gender|Phone|Address|billing|receipt/i);
  assert.doesNotMatch(strip(profileSrc), /gender|phone|billing|textarea/i);
});

test("Full Name is an editable box capped at 80, prefilled", () => {
  const html = form();
  assert.match(html, /<input[^>]*id="profile-name"[^>]*/);
  const tag = html.match(/<input[^>]*id="profile-name"[^>]*>/)[0];
  assert.match(tag, /maxLength="80"/);
  assert.match(tag, /value="Samuel Balogun"/);
  assert.doesNotMatch(tag, /readOnly|\sdisabled=/);
  assert.match(html, /Full Name<span aria-hidden="true"[^>]*>\*</); // required, as drawn
});

test("Email is READ-ONLY for everyone, shows the address, has no Change button and no asterisk", () => {
  const html = form();
  const tag = html.match(/<input[^>]*id="profile-email"[^>]*>/)[0];
  assert.match(tag, /readOnly/);
  assert.match(tag, /aria-readonly="true"/);
  assert.match(tag, /value="sam@gmail.com"/);
  assert.doesNotMatch(tag, /\sdisabled=/);
  assert.doesNotMatch(html, />\s*Change|Change email|Verify|confirm/i);
  assert.doesNotMatch(html, /Email Address<span aria-hidden/);
});

test("under the address one line says to get in touch: no address yet, then pointing at the feedback address once it is set", () => {
  // CHANGED ON PURPOSE (2 Dec 2026): the shipped constant is set, so "no address" is an explicit empty one; the default now points at the real address.
  assert.match(form({}, { feedbackAddress: "" }), /data-email-contact[^>]*>To change your email address, get in touch\.</);
  assert.doesNotMatch(form({}, { feedbackAddress: "" }), /mailto:/);
  assert.match(form(), /To change your email address, write to/);
  const set = form({}, { feedbackAddress: "feedback@grasp.test" });
  assert.match(set, /To change your email address, write to/);
  assert.match(set, /<a href="mailto:feedback@grasp\.test\?subject=Grasp%20feedback"[^>]*>feedback@grasp\.test<\/a>/);
  assert.doesNotMatch(form({}, { feedbackAddress: "not an address" }), /mailto:/);
});

test("Discard and Save Changes are drawn, and both start disabled (nothing to discard or save)", () => {
  const html = form();
  assert.match(html, /<button[^>]*disabled=""[^>]*>Discard</);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Save Changes</);
});

test("the picture takes PNG and JPEG only, through a hidden labelled input", () => {
  const html = form();
  assert.match(html, /<input[^>]*type="file"[^>]*accept="image\/png,image\/jpeg"/);
  assert.match(html, /<input[^>]*type="file"[^>]*aria-label="Upload Image"/);
  assert.match(html, /<button[^>]*>Upload</);
});

test("with no picture: initials in the disc and no Remove; with one: the picture and a Remove", () => {
  const none = form();
  assert.match(none, /data-profile-picture[\s\S]*?>SB</);
  assert.doesNotMatch(none, /<img|>Remove</);
  const has = form({ avatarUrl: "https://x.test/p.jpg" });
  assert.match(has, /<img[^>]*src="https:\/\/x\.test\/p\.jpg"[^>]*data-avatar-image/);
  assert.match(has, />Remove</);
});

test("the Profile buttons are the frame's ghost and the dark primary (not orange: New source is the one orange button)", () => {
  const code = strip(profileSrc);
  assert.match(code, /variant="primary" onClick=\{save\}/);
  assert.match(code, /variant="ghost" onClick=\{discard\}/);
  assert.doesNotMatch(code, /fill-primary|orange/);
});

test("Save is wired to the picture's ticket and the save action, and only after the picture is up", () => {
  const code = strip(profileSrc);
  assert.match(code, /createAvatarTicket\(\)/);
  assert.match(code, /uploadToSignedUrl\(ticket\.path, ticket\.token, staged\.blob, \{ contentType: "image\/jpeg" \}\)/);
  assert.ok(code.indexOf("uploadToSignedUrl") < code.indexOf("saveProfile({"), "upload first, then save");
  assert.match(code, /avatar = \{ path: ticket\.path, bytes: staged\.blob\.size \}/);
  assert.match(code, /staged === "removed"\) avatar = "remove"/);
});

test("nothing is written until Save: choosing a picture only stages it, and the fixture sends nothing", () => {
  const code = strip(profileSrc);
  const choose = code.slice(code.indexOf("async function choose"), code.indexOf("function discard"));
  assert.doesNotMatch(choose, /createAvatarTicket|saveProfile|uploadToSignedUrl|fetch/);
  const fixture = code.slice(code.indexOf("if (fixture)"), code.indexOf("let avatar"));
  assert.doesNotMatch(fixture, /createAvatarTicket|saveProfile|uploadToSignedUrl/);
});

test("a failed save never shows the raw error and never claims Saved", () => {
  const code = strip(profileSrc);
  assert.doesNotMatch(code, /\{[a-z.]*message\}/); // no raw error text is ever rendered
  assert.match(code, /setFailure\(PROFILE_COPY\.saveFailed\)/);
  const afterSave = code.slice(code.indexOf("const res = await saveProfile"));
  assert.ok(afterSave.indexOf("if (!res.ok)") >= 0 && afterSave.indexOf("if (!res.ok)") < afterSave.indexOf("setSaved(true)"), "Saved only after a good answer");
  assert.match(afterSave, /if \(!res\.ok\) \{\s*setFailure\(res\.error === "signed_out" \? PROFILE_COPY\.signedOut : PROFILE_COPY\.saveFailed\);\s*return;/);
});

test("after a good save the saved values become the baseline, so the form is clean again", () => {
  const code = strip(profileSrc);
  assert.match(code, /setBaseline\(\{ fullName: res\.fullName, avatarUrl: res\.avatarUrl \}\);\s*setName\(res\.fullName\);\s*setStaged\(null\);\s*setSaved\(true\);/);
});

test("the button says Saving… while it works, and Save Changes otherwise", () => {
  assert.match(strip(profileSrc), /\{saving \? PROFILE_COPY\.saving : PROFILE_COPY\.save\}/);
  assert.match(strip(profileSrc), /aria-busy=\{saving \|\| undefined\}/);
});

test("a picture that is not a square is cropped, not squeezed or letterboxed: object-cover on the disc", () => {
  assert.match(strip(read("./Avatar.tsx")), /className="size-full object-cover"/);
});

test("the layout signs a picture only for someone who has one", () => {
  assert.match(layout, /if \(profile\?\.avatar_url\) \{\s*const \{ data: signed \} = await supabase\.storage/);
});

test("a picture's size is checked after it opens and before anything is drawn", () => {
  const code = strip(avatarImage);
  assert.match(code, /const size = checkAvatarSource\(file\.type, bitmap\.width, bitmap\.height\);\s*if \(!size\.ok\) return \{ ok: false, reason: size\.reason \};/);
  assert.ok(code.indexOf("if (!size.ok)") < code.indexOf("drawImage"));
});

test("a picture URL is released when it is replaced or the form goes", () => {
  assert.match(strip(profileSrc), /URL\.revokeObjectURL\(previewUrl\)/);
});

test("the prepared picture: type checked first, a white ground, the file's own orientation, a centred square at 512, a JPEG at 0.85", () => {
  const code = strip(avatarImage);
  assert.ok(code.indexOf("checkAvatarSource(file.type") < code.indexOf("createImageBitmap"), "type before decoding");
  assert.match(code, /imageOrientation: "from-image"/);
  assert.match(code, /ctx\.fillStyle = "#ffffff";\s*ctx\.fillRect\(0, 0, AVATAR_SIZE, AVATAR_SIZE\)/);
  assert.match(code, /squareCrop\(bitmap\.width, bitmap\.height\)/);
  assert.match(code, /drawImage\(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE\)/);
  assert.match(code, /toBlob\(resolve, AVATAR_MIME, 0\.85\)/);
  assert.match(code, /bitmap\.close\(\)/);
});

// ---- the server half

test("saveProfile checks the name on the server, the path's owner, and the object's real size before it writes", () => {
  const body = actions.slice(actions.indexOf("export async function saveProfile"));
  assert.match(body, /checkName\(input\?\.fullName\)/);
  assert.match(body, /if \(!name\.ok\) return \{ ok: false, error: "name" \}/);
  assert.match(body, /isAvatarPath\(path, userId\)/);
  assert.match(body, /bytes > AVATAR_MAX_BYTES/);
  assert.match(body, /\.list\(path\.slice\(0, slash\), \{ search: file \}\)/);
  assert.match(body, /size !== bytes\) return \{ ok: false, error: "picture" \}/);
  assert.match(body, /\.update\(update\)\.eq\("id", userId\)/);
});

test("saveProfile writes the object PATH to profiles.avatar_url, removes the old object, and revalidates the layout", () => {
  const body = actions.slice(actions.indexOf("export async function saveProfile"));
  assert.match(body, /update\.avatar_url = path/);
  assert.match(body, /update\.avatar_url = null/);
  assert.match(body, /if \(before && before !== after\) await supabase\.storage\.from\(AVATAR_BUCKET\)\.remove\(\[before\]\)/);
  assert.match(body, /revalidateRecent\(\);/);
  assert.match(body, /createSignedUrl\(after, AVATAR_URL_SECONDS\)/);
});

test("the ticket is for a path in the person's own folder that is new every time", () => {
  const body = actions.slice(actions.indexOf("export async function createAvatarTicket"), actions.indexOf("export type SaveProfileInput"));
  assert.match(body, /const path = `\$\{userId\}\/\$\{Date\.now\(\)\}\.jpg`/);
  assert.match(body, /from\(AVATAR_BUCKET\)\.createSignedUploadUrl\(path\)/);
  assert.doesNotMatch(body, /upsert/);
});

test("the avatars never touch the sources bucket, in either direction", () => {
  const body = actions.slice(actions.indexOf("export type AvatarTicket"));
  assert.doesNotMatch(body, /from\("sources"\)/);
  for (const f of ["../lib/profile.ts", "../lib/avatar-image.ts", "./ProfileSettings.tsx", "../app/(app)/settings/profile/page.tsx"]) assert.doesNotMatch(strip(read(f)), /"sources"/, f);
});

// ---- the picture where it shows

test("the layout selects the picture, signs it from the avatars bucket and hands it to the shell", () => {
  assert.match(layout, /\.select\("full_name, avatar_url"\)/);
  assert.match(layout, /from\(AVATAR_BUCKET\)\.createSignedUrl\(profile\.avatar_url, AVATAR_URL_SECONDS\)/);
  assert.match(layout, /const account = \{ name: fullName, email: String\(user\.email \?\? ""\), avatarUrl \}/);
});

test("one disc everywhere: nothing but Avatar draws the purple initials disc", () => {
  const offenders = [];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = `${dir}${e.name}`;
    if (e.isDirectory()) walk(`${p}/`);
    else if (/\.tsx$/.test(e.name) && !p.includes("styleguide") && /bg-purple-200/.test(strip(read(p)))) offenders.push(p);
  } };
  walk("../components/"); walk("../app/");
  assert.deepEqual(offenders, ["../components/Avatar.tsx"]);
});

test("the account menu's row, the sidebar's and the phone's top bar all draw the picture", () => {
  const menu = renderToStaticMarkup(createElement(AccountMenuView, { user: { name: "Samuel Balogun", email: "s@x.co", avatarUrl: "https://x.test/p.jpg" }, initials: "SB", open: false }));
  assert.match(menu, /<img[^>]*src="https:\/\/x\.test\/p\.jpg"/);
  assert.doesNotMatch(menu, />SB</);
  const noPic = renderToStaticMarkup(createElement(AccountMenuView, { user: { name: "Samuel Balogun", email: "s@x.co" }, initials: "SB", open: false }));
  assert.match(noPic, />SB</);
  assert.doesNotMatch(noPic, /<img/);
  assert.match(strip(read("./MobileNav.tsx")), /<Avatar initials=\{initials\} url=\{user\.avatarUrl\} className="size-8" textClass="text-caption" \/>/);
  assert.match(strip(read("./Sidebar.tsx")), /<AccountMenu user=\{user\}/);
});

test("Avatar: the picture when there is a URL, the initials when there is not, and a fallback for one that fails", () => {
  assert.match(renderToStaticMarkup(createElement(Avatar, { initials: "AB", url: "https://x.test/a.jpg" })), /<img[^>]*src="https:\/\/x\.test\/a\.jpg"[^>]*alt=""/);
  assert.match(renderToStaticMarkup(createElement(Avatar, { initials: "AB", url: null })), />AB</);
  assert.match(renderToStaticMarkup(createElement(Avatar, { initials: "AB" })), />AB</);
  const code = strip(read("./Avatar.tsx"));
  assert.match(code, /onError=\{\(\) => setFailed\(url \?\? null\)\}/);
  assert.match(code, /el\.complete && el\.naturalWidth === 0\) setFailed\(url\)/); // a failure before hydration
  assert.match(code, /const showImage = Boolean\(url\) && failed !== url/);
});

test("initials: the first letter of the first two words, upper case", () => {
  assert.equal(initialsOf("Samuel Balogun"), "SB");
  assert.equal(initialsOf("ada"), "A");
  assert.equal(initialsOf("a b c"), "AB");
  assert.equal(initialsOf(""), "");
});

// ---- the route, the cap, the migration

test("the route reads the profile and signs the picture; Profile is a real section", () => {
  assert.match(page, /\.from\("profiles"\)\.select\("full_name, avatar_url"\)/);
  assert.match(page, /createSignedUrl\(profile\.avatar_url, AVATAR_URL_SECONDS\)/);
  assert.match(page, /<ProfileSettings initial=\{\{ fullName: profile\?\.full_name \?\? "", avatarUrl, email \}\} \/>/);
  assert.match(read("../components/MobileNav.tsx"), /"\/settings\/profile": "Settings"/);
});

test("the register form and signup cap the name too, by cutting, never refusing", () => {
  assert.match(read("./AuthForm.tsx"), /maxLength=\{NAME_MAX\}/);
  assert.match(read("./AuthField.tsx"), /maxLength=\{maxLength\}/);
  assert.match(read("../app/(auth)/actions.ts"), /const fullName = clipName\(formData\.get\("fullName"\)\)/);
});

test("the migration: a PRIVATE avatars bucket limited to JPEG and 1 MB, four owner-only policies, and the trigger cut to 80", () => {
  assert.match(migration, /values \('avatars', 'avatars', false, 1000000, array\['image\/jpeg'\]\)/);
  assert.equal((migration.match(/create policy "users (read|upload|update|delete) their own avatar"/g) ?? []).length, 4);
  assert.equal((migration.match(/bucket_id = 'avatars' and \(storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/g) ?? []).length, 5); // update has two clauses
  assert.match(migration, /values \(new\.id, left\(new\.raw_user_meta_data ->> 'full_name', 80\)\)/);
  assert.match(migration, /security definer\s*set search_path = ''/);
  assert.doesNotMatch(strip(migration.replace(/--.*$/gm, "")), /bucket_id = 'sources'/);
  assert.match(migration, /STAYS in the bucket/); // the account-deletion consequence is written where the next slice will read it
});

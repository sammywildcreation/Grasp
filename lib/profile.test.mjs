/**
 * The Profile section's rules (Settings slice 2, 25 Nov 2026): the name, the cap, the picture's limits and the crop.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  AVATAR_BUCKET, AVATAR_MAX_BYTES, AVATAR_URL_SECONDS, AVATAR_MIME, AVATAR_MIN, AVATAR_SIZE, AVATAR_TYPES, NAME_MAX, PROFILE_COPY,
  checkAvatarSource, checkName, clipName, isAvatarPath, squareCrop,
} from "./profile.ts";

test("the cap is 80 characters", () => assert.equal(NAME_MAX, 80));

test("a name is trimmed and its runs of whitespace collapse to one space", () => {
  assert.deepEqual(checkName("  Ada   Lovelace \n"), { ok: true, name: "Ada Lovelace" });
  assert.deepEqual(checkName("Ada\tLovelace"), { ok: true, name: "Ada Lovelace" });
});

test("empty, blank and non-string names are refused as empty", () => {
  for (const v of ["", "   ", "\n\t", null, undefined]) assert.deepEqual(checkName(v), { ok: false, reason: "empty" }, JSON.stringify(v));
});

test("80 characters is kept and 81 is refused (the boundary, exactly)", () => {
  assert.equal(checkName("a".repeat(80)).ok, true);
  assert.deepEqual(checkName("a".repeat(81)), { ok: false, reason: "too_long" });
});

test("the cap counts characters, not UTF-16 units: 80 emoji are kept", () => {
  assert.equal(checkName("😀".repeat(80)).ok, true);
  assert.deepEqual(checkName("😀".repeat(81)), { ok: false, reason: "too_long" });
  assert.equal(checkName("Yorùbá Adéwálé").ok, true);
});

test("the cap applies to the TIDIED name (padding does not count against it)", () => {
  assert.equal(checkName(`   ${"a".repeat(80)}   `).ok, true);
});

test("clipName cuts to the cap without refusing, tidies, and never splits a character", () => {
  assert.equal(clipName("x".repeat(300)).length, 80);
  assert.equal([...clipName("😀".repeat(100))].length, 80);
  assert.equal(clipName("😀".repeat(100)), "😀".repeat(80));
  assert.equal(clipName("  Ada   L  "), "Ada L");
  assert.equal(clipName(null), "");
  assert.equal(clipName("a".repeat(80)), "a".repeat(80));
});

test("the picture's limits: PNG or JPEG, at least 400 on each side", () => {
  assert.deepEqual([...AVATAR_TYPES], ["image/png", "image/jpeg"]);
  assert.equal(AVATAR_MIN, 400);
  assert.deepEqual(checkAvatarSource("image/png", 400, 400), { ok: true });
  assert.deepEqual(checkAvatarSource("image/jpeg", 4000, 3000), { ok: true });
  assert.deepEqual(checkAvatarSource("image/png", 399, 400), { ok: false, reason: "small" });
  assert.deepEqual(checkAvatarSource("image/png", 400, 399), { ok: false, reason: "small" });
  for (const t of ["image/gif", "image/webp", "image/svg+xml", "application/pdf", "text/plain", ""]) assert.deepEqual(checkAvatarSource(t, 1000, 1000), { ok: false, reason: "type" }, t);
});

test("a wrong type is reported as the type even when it is also small (type first)", () => {
  assert.deepEqual(checkAvatarSource("image/gif", 10, 10), { ok: false, reason: "type" });
});

test("the prepared picture is a 512 square JPEG, and the bucket takes up to 1 MB", () => {
  assert.equal(AVATAR_SIZE, 512);
  assert.equal(AVATAR_MIME, "image/jpeg");
  assert.equal(AVATAR_MAX_BYTES, 1_000_000);
  assert.equal(AVATAR_BUCKET, "avatars");
  assert.equal(AVATAR_URL_SECONDS, 86_400); // a signed picture URL lasts a day (a session outlives a short one)
});

test("the crop is the centred square, and stays inside the picture, for any shape", () => {
  assert.deepEqual(squareCrop(1600, 900), { sx: 350, sy: 0, side: 900 });
  assert.deepEqual(squareCrop(900, 1600), { sx: 0, sy: 350, side: 900 });
  assert.deepEqual(squareCrop(500, 500), { sx: 0, sy: 0, side: 500 });
  assert.deepEqual(squareCrop(401, 400), { sx: 0, sy: 0, side: 400 });
  for (let i = 0; i < 500; i++) {
    const w = 400 + Math.floor(Math.random() * 6000), h = 400 + Math.floor(Math.random() * 6000);
    const { sx, sy, side } = squareCrop(w, h);
    assert.equal(side, Math.min(w, h));
    assert.ok(sx >= 0 && sy >= 0 && sx + side <= w && sy + side <= h, `${w}x${h}`);
    // centred to within a pixel
    assert.ok(Math.abs(sx - (w - side) / 2) <= 0.5 && Math.abs(sy - (h - side) / 2) <= 0.5);
  }
});

test("only a path in the person's own folder, shaped like a ticket's, is ever stored", () => {
  const me = "00000000-0000-4000-8000-0000000000aa", other = "00000000-0000-4000-8000-0000000000bb";
  assert.equal(isAvatarPath(`${me}/1732540000000.jpg`, me), true);
  assert.equal(isAvatarPath(`${other}/1732540000000.jpg`, me), false, "someone else's folder");
  for (const bad of [`${me}/../${other}/1732540000000.jpg`, `${me}/1732540000000.png`, `${me}/avatar.jpg`, `${me}/1732540000000.jpg/x`, `${me}/`, `/${me}/1.jpg`, `x${me}/1732540000000.jpg`, null, undefined, 5, {}]) assert.equal(isAvatarPath(bad, me), false, String(bad));
});

test("the words: the frame's, and mine", () => {
  assert.equal(PROFILE_COPY.picture, "Upload Image");
  assert.equal(PROFILE_COPY.pictureHint, "Min 400x400px, PNG or JPEG");
  assert.equal(PROFILE_COPY.fullName, "Full Name");
  assert.equal(PROFILE_COPY.email, "Email Address");
  assert.equal(PROFILE_COPY.discard, "Discard");
  assert.equal(PROFILE_COPY.save, "Save Changes");
  assert.doesNotMatch(JSON.stringify(PROFILE_COPY), /gender|phone/i);
});

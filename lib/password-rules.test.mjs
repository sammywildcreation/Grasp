import { strict as assert } from "node:assert";
import test from "node:test";
import { PASSWORD_MAX, PASSWORD_MIN, PASSWORD_RULES, PASSWORD_SENTENCE, passwordOk, passwordStatus, rulesMet } from "./password-rules.ts";

test("the rule is Supabase's own setting: 8 characters, a lowercase letter, an uppercase letter and a digit", () => {
  const cases = [
    ["Abcdefg1", true],
    ["abcdefg1", false], // no uppercase
    ["ABCDEFG1", false], // no lowercase (the server requires it; the frame's three lines did not show it)
    ["Abcdefgh", false], // no number
    ["Abcdef1", false], // 7 characters
    ["Abcdefg12", true],
    ["Pass word 1", true], // spaces are characters
    ["Abcdefg1!", true], // a symbol is allowed, not required
    ["", false],
    ["12345678", false],
  ];
  for (const [pw, ok] of cases) assert.equal(passwordOk(pw), ok, JSON.stringify(pw));
});

test("exactly 8 characters passes and 7 does not; the length is counted in characters, never fewer than the server's bytes", () => {
  assert.equal(PASSWORD_MIN, 8);
  assert.equal(passwordOk("Abcdef1" + "x"), true);
  assert.equal(passwordOk("Abcde1" + "x"), false);
  // 4 emoji are 4 characters (16 bytes): short, however many bytes they are.
  assert.equal(passwordOk("Aa1" + "😀😀😀😀"), false);
  assert.equal(passwordOk("Aa1" + "😀😀😀😀😀"), true);
});

test("the letter classes are ASCII, as the server's are: an accented capital does not count as an uppercase letter", () => {
  assert.equal(passwordOk("éééééééé1a"), false);
  assert.equal(passwordOk("Éééééééé1"), false, "É is not in A-Z");
  assert.equal(passwordOk("Éééééééé1A"), false, "é is not in a-z either");
  assert.equal(passwordOk("Éééééééé1Aa"), true, "an ASCII capital and an ASCII lowercase make it pass");
  assert.equal(passwordOk("abcdefgh1٣"), false, "an Arabic-Indic digit is not 0-9, and there is no uppercase");
});

test("nothing over 72 characters passes (bcrypt cannot hash more), and non-strings never do", () => {
  assert.equal(PASSWORD_MAX, 72);
  assert.equal(passwordOk("Aa1" + "x".repeat(69)), true);
  assert.equal(passwordOk("Aa1" + "x".repeat(70)), false);
  for (const v of [undefined, null, 12345678, {}, ["Abcdefg1"]]) assert.equal(passwordOk(v), false);
});

test("the checklist has four lines, each from the rule, in the frame's order with lowercase beside uppercase", () => {
  assert.deepEqual(PASSWORD_RULES.map((r) => r.id), ["upper", "lower", "number", "length"]);
  assert.deepEqual(PASSWORD_RULES.map((r) => r.label), ["At least 1 uppercase", "At least 1 lowercase", "At least 1 number", "At least 8 characters"]);
  assert.deepEqual(passwordStatus("Ab").map((r) => r.met), [true, true, false, false]);
  assert.equal(rulesMet(""), 0);
  assert.equal(rulesMet("a"), 1);
  assert.equal(rulesMet("aB"), 2);
  assert.equal(rulesMet("aB1"), 3);
  assert.equal(rulesMet("aB1xxxxx"), 4);
});

test("a password passes the checklist exactly when passwordOk says so (the screen and the server cannot disagree)", () => {
  const alphabet = ["a", "Z", "5", "!", " ", "é"];
  let n = 0;
  for (let i = 0; i < 3000; i++) {
    let pw = "";
    const len = Math.floor(Math.random() * 12);
    for (let k = 0; k < len; k++) pw += alphabet[Math.floor(Math.random() * alphabet.length)];
    assert.equal(passwordStatus(pw).every((r) => r.met), passwordOk(pw), JSON.stringify(pw));
    n++;
  }
  assert.equal(n, 3000);
});

test("the sentence is built from the rule", () => {
  assert.equal(PASSWORD_SENTENCE, "Use at least 8 characters, with a lowercase letter, an uppercase letter and a number.");
});

/**
 * THE PASSWORD RULE (1 Dec 2026, Sam's ruling): ONE rule, in this one file, used by register, the reset form and Change Password (and checked again on the
 * server in each). It used to be nowhere: register and reset only checked that the two fields matched, so the frame, the reset copy and the server
 * disagreed.
 *
 * **It matches Supabase's own setting exactly** (Authentication > Policies, set by Sam in the dashboard on 1 Dec 2026): at least 8 characters, with a
 * lowercase letter, an uppercase letter and a digit. The aim is that nobody can pass the checklist and fail the server or the other way round, so the
 * letter classes are ASCII, as GoTrue's required-character sets are (an accented capital would pass a Unicode test and be refused by the server).
 * Length is counted in characters (code points), which is never more than the server's count in bytes, so a password that passes here is never short
 * there.
 *
 * **The frame draws three lines (uppercase, number, 8 characters). There are four here:** the dashboard also requires a lowercase letter, and a rule the
 * server enforces and the screen does not show is exactly how a person passes the checklist and is refused. The fourth line is "At least 1 lowercase".
 *
 * **If the dashboard setting changes, this file changes with it.** `PASSWORD_MAX` is bcrypt's limit: it cannot hash more than 72 bytes, so the boxes stop at 72 characters.
 */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export type PasswordRule = { id: "upper" | "lower" | "number" | "length"; label: string; met: (password: string) => boolean };

/** In the frame's order (uppercase, number, 8 characters), with lowercase beside uppercase. */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  { id: "upper", label: "At least 1 uppercase", met: (p) => /[A-Z]/.test(p) },
  { id: "lower", label: "At least 1 lowercase", met: (p) => /[a-z]/.test(p) },
  { id: "number", label: "At least 1 number", met: (p) => /[0-9]/.test(p) },
  { id: "length", label: `At least ${PASSWORD_MIN} characters`, met: (p) => [...p].length >= PASSWORD_MIN },
];

export type RuleStatus = { id: PasswordRule["id"]; label: string; met: boolean };

export function passwordStatus(password: string): RuleStatus[] {
  return PASSWORD_RULES.map((r) => ({ id: r.id, label: r.label, met: r.met(password) }));
}

/** How many of the rules a password meets, for the strength bar. */
export function rulesMet(password: string): number {
  return passwordStatus(password).filter((r) => r.met).length;
}

/** True only for a password that meets every rule and fits what can be stored. */
export function passwordOk(password: unknown): password is string {
  return typeof password === "string" && [...password].length <= PASSWORD_MAX && PASSWORD_RULES.every((r) => r.met(password));
}

/** The rule as one sentence, for the reset screen's subtitle and for a refusal that has to say what was wrong. Built from the rules, so it cannot drift. */
export const PASSWORD_SENTENCE = `Use at least ${PASSWORD_MIN} characters, with a lowercase letter, an uppercase letter and a number.`;

/** Shown over the checklist. The frame's "Must contain at least;" has a stray semicolon (a typo); it is a colon here. */
export const PASSWORD_RULES_HEADING = "Must contain at least:";

/**
 * Does the signed-in person have a password? (Settings > Privacy & Security.) The answer comes from the database, exactly:
 * `public.current_user_has_password()` (migration `20261201155207`) returns one boolean about the caller, read from `auth.users.encrypted_password`.
 *
 * It REPLACES a guess from the sign-in token's `app_metadata.providers` (1 Dec 2026), which showed a brand-new Google account the Change Password form:
 * the list says which logins are linked, not whether a password exists, and it is as old as the token. Do not go back to inferring it from a token or from
 * `identities`.
 *
 * Three answers, and the third is the point: a question the database could not answer (the function is missing because the migration is not applied, the
 * network, a bad session) is `unknown`, and the page SAYS it could not tell. It does not fall back to a guess in either direction: guessing "has one" is the
 * bug this fixed, and guessing "has none" would hide the form from everyone with a password.
 */
export type PasswordState = "yes" | "no" | "unknown";

export function passwordState(data: unknown, error: unknown): PasswordState {
  if (error) return "unknown";
  if (data === true) return "yes";
  if (data === false) return "no";
  return "unknown";
}

/**
 * The sign-in page after an account was deleted (Settings slice four): `/login?deleted=1` shows one line, "Your account has been deleted.", above the form. Nothing else
 * rides on it: the value reveals nothing and offers nothing, so anyone typing it sees only that line.
 */
export const ACCOUNT_DELETED_PARAM = "deleted";
export const ACCOUNT_DELETED_VALUE = "1";

export function isAccountDeleted(value: string | string[] | undefined): boolean {
  return value === ACCOUNT_DELETED_VALUE;
}

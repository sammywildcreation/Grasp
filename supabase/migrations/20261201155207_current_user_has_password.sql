-- Does the signed-in person have a password? (Settings > Privacy & Security, 1 Dec 2026.)
--
-- THE BUG THIS ANSWERS: the page decided "this account has no password" from the sign-in token's `app_metadata.providers`. A person who had signed up with a
-- new Google account was shown the Change Password form, asking for a current password they had never had. The token's list says which logins are LINKED, not
-- whether a password exists: setting a password on an account that signed up with Google does not reliably add an email login, so the list can be wrong in
-- both directions, and it is only as fresh as the token (up to an hour old), so it could not flip when a password was set either.
--
-- THE EXACT ANSWER is `auth.users.encrypted_password`: set when there is a password, empty or null when there is not. The browser may not read `auth.users`
-- (it holds every account), so this is a security-definer function that returns ONE boolean about the CALLING user and nothing else: it takes no argument
-- (so nobody can ask about someone else), reads the caller's own row by `auth.uid()`, and never returns the hash. No row (no session) is `false`, never an error.
-- It is read fresh on every visit to the page, so it flips the moment a password is set, with nothing cached and no sign-out.
--
-- `set search_path = ''` and every name qualified: the standing rule (a SQL function body is resolved again on every call, and an unqualified name is a runtime
-- error under an empty path). Not callable by `anon` or by the public role; only a signed-in user.
create or replace function public.current_user_has_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.encrypted_password <> '' from auth.users u where u.id = auth.uid()), false)
$$;

revoke all on function public.current_user_has_password() from public, anon;
grant execute on function public.current_user_has_password() to authenticated;

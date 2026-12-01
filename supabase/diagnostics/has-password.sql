-- What does GoTrue really store in encrypted_password for each kind of account? Run in the Supabase SQL Editor (it reads auth.users, which only the
-- editor's role may). The proof of `current_user_has_password()` (1 Dec 2026) treats an EMPTY or NULL hash as "no password" and could not check that against a real
-- Google account. A Google-only account should show has_password = false; an email-and-password account true. If a Google-only account shows TRUE, GoTrue stores a
-- placeholder hash for it and the function must be changed.
select
  email,
  raw_app_meta_data -> 'providers' as providers,
  (encrypted_password is not null and encrypted_password <> '') as has_password,
  (encrypted_password is null) as hash_is_null,
  (encrypted_password = '') as hash_is_empty,
  created_at
from auth.users
order by created_at desc
limit 10;

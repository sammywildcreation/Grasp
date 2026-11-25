-- Profile pictures, and a cap on names (Settings slice 2, 25 Nov 2026).
--
-- THE PICTURE LIVES IN ITS OWN PRIVATE BUCKET, `avatars` (not in `sources`: an avatar is not a source file, and the sources bucket's
-- cleanup, listing and size reasoning are about sources). Layout: avatars/{user_id}/{timestamp}.jpg. Private like `sources`: nothing is
-- served from a public URL, the app hands out signed URLs. `profiles.avatar_url` (it has existed since 22 Sep, unused) holds the OBJECT PATH,
-- not a URL, because the bucket is private and a URL would expire; the name is kept (renaming a column is a migration for no behaviour).
--
-- The browser always sends a JPEG of 512 by 512 (tens of kilobytes), so the bucket refuses anything that is not a JPEG or is over 1 MB.
--
-- WHAT HAPPENS TO AN AVATAR WHEN THE ACCOUNT IS DELETED: NOTHING DOES. profiles cascades from auth.users, but storage objects have no foreign key
-- to anything Grasp owns, so the file STAYS in the bucket. Nothing in the app deletes an account yet; the slice that adds it must remove the
-- user's objects in BOTH buckets first (`avatars/{id}/` and `sources/{id}/`).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1000000, array['image/jpeg'])
on conflict (id) do nothing;

create policy "users read their own avatar"
  on storage.objects for select
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "users upload their own avatar"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "users update their own avatar"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "users delete their own avatar"
  on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- A name is cut to 80 characters when the profile row is made. This is the trigger's one change: it used to copy the metadata's full_name as it
-- came, so a very long name (from the register form, which had no limit, or from Google) went into profiles untouched. Cutting, not refusing:
-- a signup must never fail because of a name. Everything else about the function is as it was (security definer, empty search_path, qualified).
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(new.raw_user_meta_data ->> 'full_name', 80));
  return new;
end;
$$;

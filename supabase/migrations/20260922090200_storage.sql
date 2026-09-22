-- Storage for original files.
--
-- Layout: sources/{user_id}/{source_id}/original.{ext}, plus audio.m4a
-- alongside it where the original needed converting for transcription.
--
-- The bucket is private. Nothing is ever served from a public URL — the app
-- hands out signed URLs, which also means a user cannot download a video they
-- pasted, because a linked video never lands in storage in the first place.

insert into storage.buckets (id, name, public)
values ('sources', 'sources', false)
on conflict (id) do nothing;

-- The first path segment is the owner's id, so ownership is checked on the
-- path rather than by joining back to the sources table. That keeps uploads
-- working before the source row exists.
create policy "users read their own source files"
  on storage.objects for select
  using (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users upload their own source files"
  on storage.objects for insert
  with check (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users update their own source files"
  on storage.objects for update
  using (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users delete their own source files"
  on storage.objects for delete
  using (
    bucket_id = 'sources'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

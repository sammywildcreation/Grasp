-- Profiles.
--
-- The Register frame asks for a full name and there was nowhere to put it, so
-- it lived in auth.users.raw_user_meta_data. Metadata is fine as a transport —
-- it is the only way to get a value through signUp — but it is a poor store:
-- it is not queryable alongside sources and nothing constrains its shape.
--
-- The row is created by a trigger on auth.users rather than by the app, because
-- at signup there is not yet a session to satisfy RLS with.

create table profiles (
  id         uuid primary key references auth.users on delete cascade,
  full_name  text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on profiles
  for each row execute function set_updated_at();

alter table profiles enable row level security;

create policy "profiles are readable by their owner"
  on profiles for select
  using (auth.uid() = id);

create policy "profiles are updated by their owner"
  on profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- No insert or delete policy on purpose. The row arrives with the user and
-- leaves with them; nothing else should be creating or destroying one.

-- security definer so it can write to a table the signing-up user cannot yet
-- see, and an empty search_path so the function body cannot be hijacked by a
-- schema earlier on someone else's path.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

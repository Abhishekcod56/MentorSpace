-- Run this file in Supabase SQL Editor.
-- IMPORTANT: this design permits exactly one profile with role mentor
-- and exactly one profile with role student. Deleting a profile frees its slot.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('mentor', 'student')),
  created_at timestamptz not null default now()
);

-- A unique role means only one mentor and one student can exist.
create unique index if not exists profiles_one_account_per_role
on public.profiles(role);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null,
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.messages enable row level security;

-- Users can read their own profile. The backend uses service-role access
-- for room membership and message history.
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
on public.profiles for select
to authenticated
using (auth.uid() = id);

-- Users can read chat history after login. Inserts are performed by the backend.
drop policy if exists "Authenticated users read messages" on public.messages;
create policy "Authenticated users read messages"
on public.messages for select
to authenticated
using (true);

-- Create a profile automatically from registration metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_role text;
  chosen_name text;
begin
  chosen_role := new.raw_user_meta_data ->> 'role';
  chosen_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'User');

  if chosen_role not in ('mentor', 'student') then
    raise exception 'Choose either mentor or student role.';
  end if;

  insert into public.profiles (id, full_name, role)
  values (new.id, chosen_name, chosen_role);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Optional: allow a logged-in user to see the other participant's public profile.
-- This is useful for showing the mentor/student name in the room.
drop policy if exists "Authenticated users read profiles" on public.profiles;
create policy "Authenticated users read profiles"
on public.profiles for select
to authenticated
using (true);

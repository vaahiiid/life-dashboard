-- Multi-user: every sign-up gets its own profile. All data tables are already private per user (0001).

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  display_name text,
  timezone text not null default 'Europe/London',
  digest_hour int not null default 7 check (digest_hour between 0 and 23),
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;
create policy "own profile: read" on profiles for select using (id = auth.uid());
create policy "own profile: update" on profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Create the profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

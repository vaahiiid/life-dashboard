-- Habits: things the user wants to do regularly (e.g. brain training in another app), ticked per day.
create table habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  link text,                                   -- optional link to open the app or site
  weekdays int[] not null default '{1,2,3,4,5,6,7}', -- 1 = Monday ... 7 = Sunday
  minutes int,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table habit_checks (
  habit_id uuid not null references habits on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  primary key (habit_id, day)
);

alter table habits enable row level security;
alter table habit_checks enable row level security;
create policy "owner only" on habits for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner only" on habit_checks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on habit_checks (user_id, day);

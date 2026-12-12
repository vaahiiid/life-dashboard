-- Personal dates: birthdays, anniversaries and other yearly or one-off events, with reminders.
create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,                          -- e.g. "Sara's birthday"
  kind text not null default 'birthday' check (kind in ('birthday', 'anniversary', 'other')),
  month int not null check (month between 1 and 12),
  day int not null check (day between 1 and 31),
  year int check (year between 1900 and 2100),  -- optional for yearly (shows age), needed for one-off
  repeats text not null default 'yearly' check (repeats in ('yearly', 'once')),
  remind_days int not null default 7 check (remind_days between 0 and 60),
  notes text,                                   -- gift ideas etc.
  created_at timestamptz not null default now()
);
alter table events enable row level security;
create policy "owner only" on events for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on events (user_id, month, day);

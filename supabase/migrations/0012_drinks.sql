-- Drinks: the user's own drink types (water, tea, coffee...) and each drink logged.
alter table profiles
  add column water_goal_ml int not null default 2000 check (water_goal_ml between 250 and 8000),
  add column caffeine_limit_mg int not null default 400 check (caffeine_limit_mg between 0 and 2000);

create table drink_types (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  emoji text not null default '💧',
  ml int not null default 250 check (ml between 10 and 3000),      -- usual size
  water_pct int not null default 100 check (water_pct between 0 and 100), -- how much counts towards water
  caffeine_mg int not null default 0 check (caffeine_mg between 0 and 1000), -- per usual size
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table drink_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type_id uuid references drink_types on delete set null,
  name text not null,
  emoji text not null default '💧',
  ml int not null check (ml between 1 and 5000),
  water_ml int not null default 0,
  caffeine_mg int not null default 0,
  day date not null,
  at timestamptz not null default now()
);

alter table drink_types enable row level security;
alter table drink_logs enable row level security;
create policy "owner only" on drink_types for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner only" on drink_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on drink_logs (user_id, day);

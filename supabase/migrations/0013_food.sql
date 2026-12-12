-- Calorie counter: the user's saved foods, what they eat each day, goals, and calories in drinks.
alter table profiles
  add column calorie_goal int not null default 2000 check (calorie_goal between 800 and 6000),
  add column protein_goal_g int not null default 0 check (protein_goal_g between 0 and 400); -- 0 = no protein goal

create table foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  emoji text not null default '🍽️',
  portion text,                         -- e.g. "1 bowl", "150 g"
  kcal int not null default 0 check (kcal between 0 and 5000),
  protein_g numeric(6,1) not null default 0 check (protein_g between 0 and 500),
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  food_id uuid references foods on delete set null,
  name text not null,
  emoji text not null default '🍽️',
  meal text not null default 'snack' check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  kcal int not null default 0 check (kcal between 0 and 10000),
  protein_g numeric(6,1) not null default 0,
  day date not null,
  at timestamptz not null default now()
);

alter table drink_types add column kcal int not null default 0 check (kcal between 0 and 2000); -- per usual size
alter table drink_logs add column kcal int not null default 0;

alter table foods enable row level security;
alter table food_logs enable row level security;
create policy "owner only" on foods for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner only" on food_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on food_logs (user_id, day);

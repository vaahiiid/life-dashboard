-- Cups and bottles, caffeine per 100 ml (so any size works), and decaf.
alter table drink_types
  add column caffeine_per_100ml numeric(6,1) not null default 0 check (caffeine_per_100ml between 0 and 500),
  add column kcal_per_100ml numeric(6,1) not null default 0 check (kcal_per_100ml between 0 and 1000),
  add column decaf_option boolean not null default false,
  add column decaf_per_100ml numeric(6,1) not null default 2 check (decaf_per_100ml between 0 and 50);

update drink_types set
  caffeine_per_100ml = round(caffeine_mg * 100.0 / ml, 1),
  kcal_per_100ml = round(kcal * 100.0 / ml, 1),
  decaf_option = name ~* '(coffee|tea|espresso|latte|cappuccino|americano|flat white|mocha|macchiato)',
  decaf_per_100ml = case when name ~* 'tea' then 3 else 2 end;

-- Starter Tea and Coffee that were never edited get the EFSA averages (black tea 22, coffee 45 mg per 100 ml).
update drink_types set caffeine_per_100ml = 22 where name = 'Tea' and caffeine_mg = 40 and ml = 250;
update drink_types set caffeine_per_100ml = 45 where name = 'Coffee' and caffeine_mg = 95 and ml = 250;

create table drink_sizes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  emoji text not null default '🥤',
  ml int not null check (ml between 5 and 5000),
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
alter table drink_sizes enable row level security;
create policy "owner only" on drink_sizes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table drink_logs add column decaf boolean not null default false;

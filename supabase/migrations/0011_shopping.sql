-- Shopping: each trip to a shop (from a receipt or typed in) and the items bought.
create table shopping_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  shop text not null,
  day date not null default current_date,
  receipt_total numeric(10,2),          -- total printed on the receipt, if known
  notes text,
  created_at timestamptz not null default now()
);

create table shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  trip_id uuid not null references shopping_trips on delete cascade,
  name text not null,
  category text not null default 'Groceries',
  qty numeric(10,3) not null default 1,
  price numeric(10,2) not null default 0, -- line total paid
  created_at timestamptz not null default now()
);

alter table shopping_trips enable row level security;
alter table shopping_items enable row level security;
create policy "owner only" on shopping_trips for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner only" on shopping_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on shopping_trips (user_id, day desc);
create index on shopping_items (user_id, lower(name));
create index on shopping_items (trip_id);

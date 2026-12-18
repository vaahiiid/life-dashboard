-- Groceries v2 (additive only): a shopping list to tick off, and a weekly grocery budget.
create table if not exists shopping_list (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  category text not null default 'Groceries',
  qty text,                                   -- free text, e.g. "2", "1 kg", "a big one"
  done boolean not null default false,        -- ticked = in the basket
  done_at timestamptz,
  cleared_at timestamptz,                     -- hidden from the list (kept for 'buy again' history, never deleted)
  created_at timestamptz not null default now()
);
alter table shopping_list enable row level security;
create policy "owner only" on shopping_list for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists shopping_list_user_idx on shopping_list (user_id, done, created_at);

alter table profiles add column if not exists grocery_budget numeric(10,2);  -- per week, null = not set

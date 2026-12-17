-- Money v2: fixed monthly bills (rent, phone, subscriptions...) with the day of the month they go out.
-- ADDITIVE ONLY: one new table and four new columns. No existing row is changed or removed.
-- Each month the app copies every fixed bill into money_items (one row per bill per month),
-- so the calendar, reminders and insights keep reading bills from money_items as before.

create table if not exists fixed_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  amount_gbp numeric(12, 2) not null check (amount_gbp >= 0),
  due_day int not null check (due_day between 1 and 31),   -- 31 = last day in shorter months
  emoji text,
  notes text,
  starts_month date not null,                              -- first month it applies (1st of month)
  ended_month date,                                        -- first month it no longer applies; null = still running
  created_at timestamptz not null default now()
);
alter table fixed_bills enable row level security;
drop policy if exists "owner only" on fixed_bills;
create policy "owner only" on fixed_bills for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists fixed_bills_user on fixed_bills (user_id);

alter table money_items
  add column if not exists fixed_bill_id uuid references fixed_bills on delete set null,
  add column if not exists bill_month date,                -- 1st of the month this copy belongs to
  add column if not exists paid_at timestamptz,
  add column if not exists skipped boolean not null default false;   -- "not this month"

-- One copy per fixed bill per month (rows without a fixed bill are not affected: nulls never clash).
create unique index if not exists money_items_fixed_month on money_items (fixed_bill_id, bill_month);

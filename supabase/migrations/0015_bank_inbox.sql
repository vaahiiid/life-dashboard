-- Bank statements (CSV upload) and the Gmail inbox link.

-- One row per bank statement line. No sort codes or account numbers are stored.
create table bank_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  account text not null default 'Main',          -- the user's own label, e.g. "Lloyds current"
  day date not null,
  description text not null,                     -- as on the statement
  merchant text not null,                        -- cleaned name, used for grouping
  amount numeric(12,2) not null,                 -- money in is positive, money out negative
  tx_type text,                                  -- bank code, e.g. DD, DEB, FPI
  balance numeric(12,2),
  category text not null default 'Other',
  hash text not null,                            -- stops the same line being added twice
  created_at timestamptz not null default now(),
  unique (user_id, hash)
);
alter table bank_transactions enable row level security;
create policy "owner only" on bank_transactions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on bank_transactions (user_id, day);

-- "Always put this shop in this category", set by the user.
create table bank_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  merchant text not null,
  category text not null,
  created_at timestamptz not null default now(),
  unique (user_id, merchant)
);
alter table bank_rules enable row level security;
create policy "owner only" on bank_rules for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Secret link for the Gmail script. Only a SHA-256 of the token is stored.
create table inbox_tokens (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table inbox_tokens enable row level security;
create policy "owner only" on inbox_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Emails the script sent over: bills, interviews and other things to act on.
create table inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  message_id text not null,
  from_addr text,
  subject text not null,
  received_at timestamptz,
  snippet text,
  guess text not null default 'other' check (guess in ('meeting', 'bill', 'job', 'other')),
  amount numeric(12,2),
  due_date date,
  link text,
  status text not null default 'new' check (status in ('new', 'done', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (user_id, message_id)
);
alter table inbox_items enable row level security;
create policy "owner only" on inbox_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on inbox_items (user_id, status, received_at desc);

-- Meeting invites that arrive by email go into a calendar of their own.
alter table calendar_feeds add column kind text not null default 'ics' check (kind in ('ics', 'email'));
alter table calendar_feeds alter column ics_url drop not null;

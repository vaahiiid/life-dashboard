-- Life dashboard: initial schema.
-- Run once in Supabase > SQL Editor. Every table is private to the signed-in user (row level security).

create type area as enum ('work', 'money', 'health', 'job_search', 'learning', 'personal');

create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  area area not null,
  quarter text,                       -- e.g. '2027-Q1'
  target text,                        -- measurable target, in words
  status text not null default 'active' check (status in ('active', 'done', 'dropped')),
  review_date date,
  created_at timestamptz not null default now()
);

create table learning_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  kind text not null default 'course' check (kind in ('course', 'book', 'skill')),
  progress_pct int not null default 0 check (progress_pct between 0 and 100),
  next_session date,
  link text,
  goal_id uuid references goals on delete set null,
  created_at timestamptz not null default now()
);

create table job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  company text not null,
  role text not null,
  stage text not null default 'applied'
    check (stage in ('applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  applied_on date,
  next_step text,
  next_step_at timestamptz,
  job_link text,
  created_at timestamptz not null default now()
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  area area not null default 'personal',
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority int not null default 2 check (priority between 1 and 3),
  due_date date,
  remind_at timestamptz,
  notes text,
  goal_id uuid references goals on delete set null,
  job_application_id uuid references job_applications on delete set null,
  learning_item_id uuid references learning_items on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz
);

create table workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  kind text not null default 'gym' check (kind in ('gym', 'crossfit', 'other')),
  done boolean not null default false,
  duration_min int,
  notes text,
  goal_id uuid references goals on delete set null,
  created_at timestamptz not null default now()
);

create table money_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null check (kind in ('bill', 'income', 'expense_total')),
  amount_gbp numeric(12, 2) not null,
  due_date date,
  repeats text not null default 'none' check (repeats in ('monthly', 'yearly', 'none')),
  paid boolean not null default false,
  goal_id uuid references goals on delete set null,
  created_at timestamptz not null default now()
);

-- Calendar feeds: the private iCal address of each calendar. Treat it like a password.
create table calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  ics_url text not null,
  created_at timestamptz not null default now()
);

-- Meetings copied from the calendar feeds (never typed by hand), so reminders can be sent.
create table meetings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  feed_id uuid not null references calendar_feeds on delete cascade,
  source_uid text not null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  join_link text,
  job_application_id uuid references job_applications on delete set null,
  unique (feed_id, source_uid, starts_at)
);

-- Which reminders have already been emailed, so none is sent twice.
create table reminders_sent (
  user_id uuid not null references auth.users on delete cascade,
  item_type text not null,
  item_id uuid not null,
  kind text not null,                 -- e.g. 'meeting-30m', 'task-due', 'digest'
  sent_at timestamptz not null default now(),
  primary key (item_type, item_id, kind)
);

-- Row level security: each row is visible and editable only by its owner.
do $$
declare t text;
begin
  foreach t in array array['goals','learning_items','job_applications','tasks','workouts',
                           'money_items','calendar_feeds','meetings','reminders_sent']
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "owner only" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

create index on tasks (user_id, status, due_date);
create index on meetings (user_id, starts_at);
create index on workouts (user_id, day);

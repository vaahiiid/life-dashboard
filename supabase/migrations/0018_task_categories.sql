-- Task categories the user names themselves (Family, Work, Personal …), with an icon and colour.
create table task_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  emoji text not null default '📁',
  color text not null default '#465fff' check (color ~ '^#[0-9a-fA-F]{6}$'),
  area area not null default 'personal',   -- links to the dashboard's life areas (goals, scores)
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
alter table task_categories enable row level security;
create policy "owner only" on task_categories for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on task_categories (user_id, sort);

alter table tasks
  add column category_id uuid references task_categories on delete set null,
  add column someday boolean not null default false;
create index on tasks (user_id, category_id);

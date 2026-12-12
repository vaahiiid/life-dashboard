-- Weekly gym/CrossFit plan that each user builds and edits themselves.
-- "Fill this week from my plan" on the Gym page turns it into dated sessions.
create table workout_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  weekday int not null check (weekday between 1 and 7),   -- 1 = Monday, 7 = Sunday
  kind text not null default 'gym' check (kind in ('gym', 'crossfit', 'other')),
  notes text,
  duration_min int,
  created_at timestamptz not null default now()
);

alter table workout_plan enable row level security;
create policy "owner only" on workout_plan for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on workout_plan (user_id, weekday);

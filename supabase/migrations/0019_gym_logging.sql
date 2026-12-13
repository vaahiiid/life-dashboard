-- Gym v2: an exercise library, sets (weight x reps, time, distance), CrossFit WOD scores and weekly plan exercises.
create table exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  muscle text not null default 'full_body'
    check (muscle in ('chest','back','legs','shoulders','arms','core','full_body','cardio')),
  measure text not null default 'weight_reps'
    check (measure in ('weight_reps','reps','time','distance')),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
alter table exercises enable row level security;
create policy "owner only" on exercises for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on exercises (user_id, name);

create table workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  workout_id uuid not null references workouts on delete cascade,
  exercise_id uuid not null references exercises on delete cascade,
  position int not null default 0,          -- order of the exercise in the session
  set_no int not null default 1,
  weight_kg numeric(6,2) check (weight_kg between 0 and 1000),
  reps int check (reps between 0 and 1000),
  seconds int check (seconds between 0 and 86400),
  distance_m numeric(8,1) check (distance_m between 0 and 1000000),
  warmup boolean not null default false,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table workout_sets enable row level security;
create policy "owner only" on workout_sets for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on workout_sets (user_id, exercise_id, created_at);
create index on workout_sets (workout_id, position, set_no);

alter table workouts
  add column started_at timestamptz,
  add column finished_at timestamptz,
  add column rpe int check (rpe between 1 and 10),
  add column comment text,
  add column wod_name text,
  add column wod_type text check (wod_type in ('for_time','amrap','emom','load','reps','other')),
  add column wod_description text,
  add column wod_score text,
  add column wod_rx boolean,
  add column template jsonb not null default '[]';  -- planned exercises: [{exercise_id, sets, reps, weight_kg}]

alter table workout_plan
  add column template jsonb not null default '[]';

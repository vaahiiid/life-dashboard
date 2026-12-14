-- Gym v3: one score per movement per log (weight, reps, time, distance, calories or rounds).
-- Each kind of score is kept separately so every movement has its own trend for each kind.
create table gym_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  exercise_id uuid not null references exercises on delete cascade,
  day date not null,
  kind text not null check (kind in ('weight','reps','time','distance','calories','rounds')),
  value numeric(10,2) not null check (value >= 0 and value <= 10000000), -- kg, reps, seconds, metres, kcal or rounds
  reps int check (reps between 0 and 10000),   -- weight: reps per set; rounds: extra reps
  sets int check (sets between 1 and 100),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
alter table gym_scores enable row level security;
create policy "owner only" on gym_scores for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create index on gym_scores (user_id, exercise_id, kind, day);
create index on gym_scores (user_id, day);

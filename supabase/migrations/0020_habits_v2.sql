-- Habits v2: look (emoji, colour), goal per day (e.g. 8 glasses), "X times a week", time of day,
-- identity line ("I am someone who..."), order; per-day progress, skip (rest day) and a note.
alter table habits
  add column emoji text,
  add column color text,
  add column target numeric(8,2) not null default 1 check (target > 0 and target <= 100000),
  add column unit text,
  add column times_per_week int check (times_per_week between 1 and 7),
  add column time_of_day text not null default 'anytime'
    check (time_of_day in ('morning','afternoon','evening','anytime')),
  add column identity text,
  add column sort int not null default 0;

alter table habit_checks
  add column status text not null default 'done' check (status in ('done','partial','skip')),
  add column count numeric(8,2),
  add column note text,
  add column updated_at timestamptz not null default now();

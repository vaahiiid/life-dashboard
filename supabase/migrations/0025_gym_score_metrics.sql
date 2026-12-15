-- One gym log can hold several numbers at once (e.g. weight + reps + time).
-- Additive only: a new nullable column. Old rows keep kind/value/reps/sets and are read as before.
-- metrics keys (all optional numbers): weight (kg), reps, sets, time (seconds), distance (metres),
-- calories, rounds, extra (extra reps after the last full round).
alter table gym_scores
  add column if not exists metrics jsonb
  check (metrics is null or (jsonb_typeof(metrics) = 'object' and pg_column_size(metrics) <= 1000));

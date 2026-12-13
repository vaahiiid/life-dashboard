-- Unified calendar: keep all-day events from Google (holidays, days off, trips) too.
-- Timed reminders and the morning email ignore them (they filter all_day = false).
alter table meetings add column all_day boolean not null default false;

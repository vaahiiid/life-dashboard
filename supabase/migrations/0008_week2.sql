-- Week 2: Money, Goals, Learning. Tables exist since 0001; these add a few user-editable fields.
alter table goals
  add column progress_pct int not null default 0 check (progress_pct between 0 and 100),
  add column notes text;
alter table money_items
  add column notes text;
alter table learning_items
  add column notes text,
  add column done boolean not null default false;

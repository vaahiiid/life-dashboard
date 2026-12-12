-- Evening recap email: what got done, what is open, and tomorrow. Default 9pm UK, changeable in Settings.
alter table profiles
  add column recap_enabled boolean not null default true,
  add column recap_hour int not null default 21 check (recap_hour between 12 and 23);

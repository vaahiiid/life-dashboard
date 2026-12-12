-- Morning email defaults to 5am UK time (Vahid's request, 12 Dec 2026). Each user can change it in Settings.
alter table profiles alter column digest_hour set default 5;
update profiles set digest_hour = 5 where digest_hour = 7;

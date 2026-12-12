-- Day 5: morning email and reminders.
-- Every 5 minutes the database calls the app's /api/cron with a one-time token it just created.
-- The app checks the token in this table (only the server key can read it), then sends any due emails.
-- No shared password is stored anywhere.

alter table profiles
  add column digest_enabled boolean not null default true,
  add column reminders_enabled boolean not null default true;

create table cron_tokens (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table cron_tokens enable row level security;   -- no policies: invisible to signed-in users

create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.call_reminder_job()
returns void
language plpgsql
security definer set search_path = ''
as $$
declare t uuid;
begin
  delete from public.cron_tokens where created_at < now() - interval '1 hour';
  insert into public.cron_tokens default values returning token into t;
  perform net.http_post(
    url := 'https://life-dashboard-xi-roan.vercel.app/api/cron',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-token', t::text),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;
revoke all on function public.call_reminder_job() from public, anon, authenticated;

select cron.schedule('life-dashboard-reminders', '*/5 * * * *', 'select public.call_reminder_job()');

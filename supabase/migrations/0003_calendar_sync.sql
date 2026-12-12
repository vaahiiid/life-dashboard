-- Calendar sync bookkeeping.
alter table calendar_feeds
  add column last_synced_at timestamptz,
  add column last_error text;

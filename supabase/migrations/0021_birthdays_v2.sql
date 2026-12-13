-- Birthdays v2: who they are to you, a picture emoji/colour, phone (for a WhatsApp/text wish),
-- gift ideas checklist, which years you already sent wishes, and your own message template.
alter table events
  add column relation text check (relation in ('family','friend','work','other')),
  add column emoji text,
  add column color text,
  add column phone text check (char_length(phone) <= 30),
  add column gifts jsonb not null default '[]',      -- [{ "text": "Book", "done": false }]
  add column wished_years int[] not null default '{}',
  add column message text check (char_length(message) <= 500);

-- Where a logged food came from, so recent foods can be opened again with their real portions.
-- ref: 'usda:<fdc_id>' for the built-in food list, 'off:<barcode>' for packs, null for typed-in food.
alter table food_logs
  add column ref text check (char_length(ref) <= 40),
  add column portion text check (char_length(portion) <= 60);
create index on food_logs (user_id, at desc);

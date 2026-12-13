-- Full nutrition: protein, carbs, sugar, fat, saturates, fibre and salt on saved foods and on what you eat.
-- Barcode scan fills them from Open Food Facts. Goals are optional (0 = no goal).
alter table foods
  add column carbs_g numeric(6,1) not null default 0 check (carbs_g between 0 and 1000),
  add column sugar_g numeric(6,1) not null default 0 check (sugar_g between 0 and 1000),
  add column fat_g numeric(6,1) not null default 0 check (fat_g between 0 and 1000),
  add column sat_fat_g numeric(6,1) not null default 0 check (sat_fat_g between 0 and 1000),
  add column fibre_g numeric(6,1) not null default 0 check (fibre_g between 0 and 1000),
  add column salt_g numeric(6,2) not null default 0 check (salt_g between 0 and 100),
  add column grams numeric(7,1),            -- portion weight in g or ml, when known
  add column barcode text,
  add column brand text,
  add column image_url text;

alter table food_logs
  add column carbs_g numeric(6,1) not null default 0,
  add column sugar_g numeric(6,1) not null default 0,
  add column fat_g numeric(6,1) not null default 0,
  add column sat_fat_g numeric(6,1) not null default 0,
  add column fibre_g numeric(6,1) not null default 0,
  add column salt_g numeric(6,2) not null default 0,
  add column grams numeric(7,1),
  add column barcode text;

alter table profiles
  add column carbs_goal_g int not null default 0 check (carbs_goal_g between 0 and 1000),
  add column fat_goal_g int not null default 0 check (fat_goal_g between 0 and 500),
  add column fibre_goal_g int not null default 30 check (fibre_goal_g between 0 and 200),
  add column sugar_limit_g int not null default 0 check (sugar_limit_g between 0 and 500),
  add column salt_limit_g numeric(4,1) not null default 6 check (salt_limit_g between 0 and 50);

create index on foods (user_id, barcode);

-- Receipt discounts (additive only). price stays "what was paid for the line" (after its discount).
alter table shopping_items add column if not exists discount numeric(10,2) not null default 0; -- saved on this line (positive), e.g. More Card / Clubcard price
alter table shopping_items add column if not exists discount_label text;                       -- e.g. "More Card price", "3 for £2"
alter table shopping_items add column if not exists kind text not null default 'item';         -- 'item', or 'discount' for a receipt-wide saving (price is negative)

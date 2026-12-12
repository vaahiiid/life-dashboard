-- Revenue by source: each money item can carry a free-text source the user chooses
-- (e.g. a business name, "Salary", "Personal"). The list is built from what they type.
alter table money_items add column source text;
create index on money_items (user_id, kind, due_date);

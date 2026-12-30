-- Reception enters the day's expenses (a supplier delivers food, a repair...) in the same table as the
-- admin's, so they count in the admin's expenses and reports at once (clinic's decision, 2026-12-30).
-- Reception sees only what was entered at reception, never salaries or rent, and changes only today's:
-- the box of an earlier day is already counted, so the admin corrects those.

alter table public.expenses
  add column at_reception boolean not null default false,   -- entered on reception's daily expenses page
  add column from_cash_box boolean not null default false;  -- paid with cash from the box: taken off the day's cash

-- New kind: goods bought from a supplier.
alter table public.expenses drop constraint expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (category in
  ('salaries', 'rent', 'electricity', 'water', 'internet_phone', 'stock', 'supplies', 'maintenance', 'other'));
alter table public.recurring_expenses drop constraint recurring_expenses_category_check;
alter table public.recurring_expenses add constraint recurring_expenses_category_check check (category in
  ('salaries', 'rent', 'electricity', 'water', 'internet_phone', 'stock', 'supplies', 'maintenance', 'other'));

create policy "reception read daily expenses" on public.expenses for select to authenticated
  using ((select has_role('reception')) and at_reception and category not in ('salaries', 'rent'));

create policy "reception add daily expenses" on public.expenses for insert to authenticated
  with check ((select has_role('reception')) and at_reception and category not in ('salaries', 'rent')
    and staff_member_id is null and recurring_expense_id is null
    and spent_on = (now() at time zone 'Asia/Beirut')::date);

create policy "reception edit daily expenses" on public.expenses for update to authenticated
  using ((select has_role('reception')) and at_reception and category not in ('salaries', 'rent')
    and recurring_expense_id is null and spent_on = (now() at time zone 'Asia/Beirut')::date)
  with check ((select has_role('reception')) and at_reception and category not in ('salaries', 'rent')
    and staff_member_id is null and recurring_expense_id is null
    and spent_on = (now() at time zone 'Asia/Beirut')::date);

create policy "reception delete daily expenses" on public.expenses for delete to authenticated
  using ((select has_role('reception')) and at_reception and category not in ('salaries', 'rent')
    and recurring_expense_id is null and spent_on = (now() at time zone 'Asia/Beirut')::date);

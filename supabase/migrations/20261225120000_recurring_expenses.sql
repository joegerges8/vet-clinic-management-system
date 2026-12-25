-- Monthly expenses: rent, salaries, bills... that come back every month with the same amount
-- until the admin changes or stops them. Each is copied into `expenses` on the 1st of every
-- new month by generate_recurring_expenses(), which the admin pages call when they load.

create table public.recurring_expenses (
  id              uuid primary key default gen_random_uuid(),
  category        text not null check (category in
                    ('salaries', 'rent', 'electricity', 'water', 'internet_phone', 'supplies', 'maintenance', 'other')),
  description     text check (char_length(description) <= 200),
  amount          numeric(12, 2) not null check (amount > 0),
  staff_member_id uuid references public.staff_members (id),
  active          boolean not null default true,
  -- The last month ('YYYY-MM') already in `expenses`; the next copy goes on the 1st of the month after.
  last_month      text not null check (last_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint recurring_expenses_staff_only_salaries check (staff_member_id is null or category = 'salaries')
);
-- One running salary per person.
create unique index recurring_expenses_one_salary_idx on public.recurring_expenses (staff_member_id)
  where active and staff_member_id is not null;

alter table public.recurring_expenses enable row level security;
create policy "admin manage recurring expenses" on public.recurring_expenses for all to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));
grant select, insert, update, delete on public.recurring_expenses to authenticated;
grant select, insert, update, delete on public.recurring_expenses to service_role;

create trigger recurring_expenses_updated_at before update on public.recurring_expenses
  for each row execute function set_updated_at();

-- Which monthly expense a row was copied from (or started).
alter table public.expenses add column recurring_expense_id uuid
  references public.recurring_expenses (id) on delete set null;
create unique index expenses_recurring_month_idx on public.expenses (recurring_expense_id, spent_on);

-- Copies every running monthly expense into each month since its last one, up to this month
-- (Beirut time), dated the 1st. Safe to call often and from several pages at once.
create or replace function public.generate_recurring_expenses()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  this_month text := to_char(now() at time zone 'Asia/Beirut', 'YYYY-MM');
  r record;
  m text;
  added integer := 0;
begin
  if not has_role('admin') then
    return 0;
  end if;
  for r in
    select * from recurring_expenses where active and last_month < this_month for update skip locked
  loop
    m := r.last_month;
    while m < this_month loop
      m := to_char((m || '-01')::date + interval '1 month', 'YYYY-MM');
      insert into expenses (spent_on, category, description, amount, staff_member_id, recurring_expense_id)
      values ((m || '-01')::date, r.category, r.description, r.amount, r.staff_member_id, r.id)
      on conflict (recurring_expense_id, spent_on) do nothing;
      added := added + 1;
    end loop;
    update recurring_expenses set last_month = this_month where id = r.id;
  end loop;
  return added;
end;
$$;

revoke all on function public.generate_recurring_expenses() from public, anon;
grant execute on function public.generate_recurring_expenses() to authenticated;

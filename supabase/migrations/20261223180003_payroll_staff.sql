-- Payroll: the people the clinic pays a salary to, and which salary expense is whose.
-- Separate from logins (the vets share one login, and not everyone paid has one). Admin-only.

create table public.staff_members (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(trim(name)) between 1 and 80),
  role           text not null default 'other'
                   check (role in ('vet', 'reception', 'assistant', 'cleaner', 'other')),
  monthly_salary numeric(12, 2) check (monthly_salary > 0),   -- the usual salary, filled in when paying
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.staff_members enable row level security;
create policy "admin manage staff members" on public.staff_members for all to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));
grant select, insert, update, delete on public.staff_members to authenticated;
grant select, insert, update, delete on public.staff_members to service_role;

create trigger staff_members_updated_at before update on public.staff_members
  for each row execute function set_updated_at();

-- A salary expense names who was paid.
alter table public.expenses add column staff_member_id uuid references public.staff_members (id);
create index expenses_staff_member_idx on public.expenses (staff_member_id);
alter table public.expenses add constraint expenses_staff_only_salaries
  check (staff_member_id is null or category = 'salaries');

-- Start with the vets and reception (Vera owns the clinic and takes no salary).
-- monthly_salary is the amount paid last time, filled in the next time salaries are paid.
insert into public.staff_members (name, role) values
  ('Hayat', 'vet'), ('George', 'vet'), ('Jacky', 'reception');

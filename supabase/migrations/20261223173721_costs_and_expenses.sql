-- Net profit: what the clinic pays for price-list items, and its running expenses.
-- Both are admin-only: vets and reception never see costs or margins.

-- -----------------------------------------------------------------------------
-- Item costs, with history. A new row each time the admin changes an item's cost; a bill line
-- costs what was in force when it was billed (lines billed before the first cost use that one).
-- -----------------------------------------------------------------------------
create table public.item_costs (
  id              uuid primary key default gen_random_uuid(),
  catalog_item_id uuid not null references public.catalog_items (id),
  cost            numeric(10, 2) not null check (cost >= 0),
  valid_from      timestamptz not null default now(),
  created_by      uuid references public.profiles (id) default auth.uid()
);
create index item_costs_item_idx on public.item_costs (catalog_item_id, valid_from desc);

alter table public.item_costs enable row level security;
create policy "admin manage item costs" on public.item_costs for all to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));
grant select, insert, update, delete on public.item_costs to authenticated;
grant select, insert, update, delete on public.item_costs to service_role;

-- -----------------------------------------------------------------------------
-- Running expenses: salaries, rent, electricity, water...
-- -----------------------------------------------------------------------------
create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  spent_on    date not null default current_date,
  category    text not null check (category in
                ('salaries', 'rent', 'electricity', 'water', 'internet_phone', 'supplies', 'maintenance', 'other')),
  description text check (char_length(description) <= 200),
  amount      numeric(12, 2) not null check (amount > 0),
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index expenses_spent_on_idx on public.expenses (spent_on);
create index expenses_created_by_idx on public.expenses (created_by);
create index item_costs_created_by_idx on public.item_costs (created_by);

alter table public.expenses enable row level security;
create policy "admin manage expenses" on public.expenses for all to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.expenses to service_role;

create trigger expenses_updated_at before update on public.expenses
  for each row execute function set_updated_at();

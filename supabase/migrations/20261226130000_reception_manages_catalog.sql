-- Reception manages the price list like an admin (clinic's decision, 2026-12-26): adds, edits, deactivates and
-- reactivates items, and sees and enters costs. Items are still deleted by admins only (the app never deletes),
-- and cost history can only be changed or removed by admins. Profit, expenses and payroll stay admin-only.
drop policy "admin and reception edit catalog" on public.catalog_items;
create policy "admin and reception edit catalog" on public.catalog_items for update to authenticated
  using ((select has_role('admin', 'reception')))
  with check ((select has_role('admin', 'reception')));

drop policy "admin add catalog" on public.catalog_items;
create policy "admin and reception add catalog" on public.catalog_items for insert to authenticated
  with check ((select has_role('admin', 'reception')));

create policy "reception read item costs" on public.item_costs for select to authenticated
  using ((select has_role('reception')));
create policy "reception add item costs" on public.item_costs for insert to authenticated
  with check ((select has_role('reception')));

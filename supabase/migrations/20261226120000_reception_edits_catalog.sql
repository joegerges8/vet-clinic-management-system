-- Reception may edit the items on the price list (name, type, price, unit...). Adding, deactivating and
-- deleting items stay with admins, and so do costs (item_costs has its own admin-only policy).
-- Reception only reaches active items and must leave them active. Every change is in audit_log.
drop policy "admin edit catalog" on public.catalog_items;
create policy "admin and reception edit catalog" on public.catalog_items for update to authenticated
  using ((select has_role('admin')) or (active and (select has_role('reception'))))
  with check ((select has_role('admin')) or (active and (select has_role('reception'))));

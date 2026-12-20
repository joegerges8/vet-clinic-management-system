-- =============================================================================
-- Fixes from the Supabase security / performance advisors after the first push.
-- (app_role, has_role and is_staff stay callable by signed-in users on purpose:
--  they only reveal the caller's own role, and the RLS policies need them.)
-- =============================================================================

-- Pin search_path on trigger functions so a caller cannot redirect table names.
alter function set_updated_at()              set search_path = public;
alter function owners_opt_in_stamp()         set search_path = public;
alter function appointments_before()         set search_path = public;
alter function visits_before()               set search_path = public;
alter function visits_complete_appointment() set search_path = public;
alter function guard_closed_visit()          set search_path = public;
alter function vaccinations_before()         set search_path = public;
alter function invoice_items_before()        set search_path = public;

-- Evaluate auth.uid() once per query, not once per row.
drop policy "staff read profiles" on profiles;
create policy "staff read profiles" on profiles for select to authenticated
  using (id = (select auth.uid()) or (select is_staff()));

-- Catalog: one SELECT policy only; admin write policies split by action.
drop policy "admin manage catalog" on catalog_items;
create policy "admin add catalog"    on catalog_items for insert to authenticated with check ((select has_role('admin')));
create policy "admin edit catalog"   on catalog_items for update to authenticated using ((select has_role('admin'))) with check ((select has_role('admin')));
create policy "admin delete catalog" on catalog_items for delete to authenticated using ((select has_role('admin')));

-- Indexes for foreign keys the app looks up by.
create index appointments_owner_idx    on appointments (owner_id);
create index visits_appointment_idx    on visits (appointment_id);
create index vaccinations_visit_idx    on vaccinations (visit_id);
create index reminders_owner_idx       on reminders (owner_id);
create index invoice_items_catalog_idx on invoice_items (catalog_item_id);

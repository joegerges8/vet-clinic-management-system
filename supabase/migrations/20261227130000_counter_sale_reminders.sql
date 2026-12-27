-- Deworming, tick and flea items sold on a counter bill can have a reminder, like the ones the vet gives.
-- The dose is a vaccinations row tied to its bill line, so the existing WhatsApp reminders work the same.

-- Removing the line from the bill removes the dose, and with it the reminder.
alter table public.vaccinations
  add column invoice_item_id uuid unique references public.invoice_items (id) on delete cascade;

-- Reception may record a dose only for a deworming/tick/flea line of a counter bill, for that bill's pet.
create policy "reception add sale doses" on public.vaccinations for insert to authenticated
  with check (
    (select has_role('reception')) and exists (
      select 1 from public.invoice_items i
        join public.visits v on v.id = i.visit_id
        join public.catalog_items c on c.id = i.catalog_item_id
       where i.id = vaccinations.invoice_item_id
         and i.visit_id = vaccinations.visit_id
         and i.catalog_item_id = vaccinations.catalog_item_id
         and v.pet_id = vaccinations.pet_id
         and v.counter_sale and c.parasite_control));
create policy "reception edit sale doses" on public.vaccinations for update to authenticated
  using ((select has_role('reception')) and invoice_item_id is not null)
  with check (
    (select has_role('reception')) and exists (
      select 1 from public.invoice_items i
        join public.visits v on v.id = i.visit_id
        join public.catalog_items c on c.id = i.catalog_item_id
       where i.id = vaccinations.invoice_item_id
         and i.visit_id = vaccinations.visit_id
         and i.catalog_item_id = vaccinations.catalog_item_id
         and v.pet_id = vaccinations.pet_id
         and v.counter_sale and c.parasite_control));
create policy "reception delete sale doses" on public.vaccinations for delete to authenticated
  using ((select has_role('reception')) and invoice_item_id is not null);

-- A cancelled counter bill sold nothing: its doses and their reminders go too.
-- Before the update, while the bill's records are still unlocked.
create function public.visits_cancel_sale_doses() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.counter_sale and new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    delete from vaccinations where visit_id = new.id and invoice_item_id is not null;
  end if;
  return new;
end $$;
revoke execute on function public.visits_cancel_sale_doses() from public, anon, authenticated;
create trigger visits_cancel_sale_doses before update of status on public.visits
  for each row execute function public.visits_cancel_sale_doses();

-- Cancelling a visit deletes everything recorded in it: vaccines and dewormings (their reminders go
-- with them), the consultation, prescriptions, hospital notes and bill lines. The visit itself stays
-- in the history as cancelled, with its reason, and the audit log keeps a copy of what was deleted.
-- Before: only the doses of counter bills were deleted, so a cancelled visit kept sending reminders.
drop trigger visits_cancel_sale_doses on public.visits;
drop function public.visits_cancel_sale_doses();

-- Runs before the update, while the visit's records are still unlocked, and after visits_cancel_guard
-- (triggers run in name order), which refuses a visit that has a payment.
create function public.visits_cancel_records() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    delete from vaccinations   where visit_id = new.id;
    delete from prescriptions  where visit_id = new.id;
    delete from consultations  where visit_id = new.id;
    delete from hospital_notes where visit_id = new.id;
    -- Only an admin can cancel a paid visit: the bill then stays, to explain the money received.
    if not exists (select 1 from payments where visit_id = new.id) then
      delete from invoice_items where visit_id = new.id;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.visits_cancel_records() from public, anon, authenticated;
create trigger visits_cancel_records before update of status on public.visits
  for each row execute function public.visits_cancel_records();

-- Deleting a dose brings back the reminder it had replaced. Now also when the earlier dose was another
-- vaccine pointing to this one (PCH -> PCHR), and never a reminder that staff deleted.
create or replace function public.vaccinations_restore_reminder() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  prev    vaccinations;
  o_id    uuid;
  opted   boolean;
  send_ts timestamptz;
begin
  if old.catalog_item_id is null then
    return null;
  end if;

  select * into prev from vaccinations
   where pet_id = old.pet_id and id <> old.id
     and (catalog_item_id = old.catalog_item_id or next_catalog_item_id = old.catalog_item_id)
   order by date_given desc, created_at desc
   limit 1;
  if prev.id is null or prev.next_due_date is null then
    return null;
  end if;

  select o.id, o.whatsapp_opt_in into o_id, opted
    from pets p join owners o on o.id = p.owner_id
   where p.id = prev.pet_id;

  send_ts := ((prev.next_due_date - 3) + time '10:00') at time zone 'Asia/Beirut';
  if coalesce(opted, false) and send_ts > now()
     and not exists (select 1 from reminders
                      where vaccination_id = prev.id
                        and (status = 'pending' or error = 'Not sent: reminder deleted by staff')) then
    insert into reminders (vaccination_id, owner_id, type, send_at)
    values (prev.id, o_id, 'vaccine_due', send_ts);
  end if;
  return null;
end $$;

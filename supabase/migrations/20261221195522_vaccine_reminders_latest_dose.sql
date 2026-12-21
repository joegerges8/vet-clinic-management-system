-- Vaccine reminders follow the most recent dose only.
-- Before: recording any dose cancelled the pending reminder of every other dose of the same
-- vaccine, so typing in an OLDER dose from paper records cancelled the current dose's reminder.
-- Now an older dose leaves the newer dose's reminder alone and queues none of its own.
create or replace function public.vaccinations_sync_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o_id    uuid;
  opted   boolean;
  send_ts timestamptz;
begin
  if tg_op = 'UPDATE' then
    if new.next_due_date is not distinct from old.next_due_date then
      return null;
    end if;
    update reminders set status = 'cancelled'
     where vaccination_id = new.id and status = 'pending';
  end if;

  if new.catalog_item_id is not null then
    if exists (select 1 from vaccinations v
                where v.pet_id = new.pet_id
                  and v.catalog_item_id = new.catalog_item_id
                  and v.id <> new.id
                  and v.date_given > new.date_given) then
      return null;  -- a newer dose exists: its reminder stays
    end if;

    update reminders r set status = 'cancelled'
      from vaccinations v
     where r.vaccination_id = v.id
       and v.pet_id = new.pet_id
       and v.catalog_item_id = new.catalog_item_id
       and v.id <> new.id
       and r.status = 'pending';
  end if;

  if new.next_due_date is null then
    return null;
  end if;

  select o.id, o.whatsapp_opt_in into o_id, opted
    from pets p join owners o on o.id = p.owner_id
   where p.id = new.pet_id;

  send_ts := ((new.next_due_date - 7) + time '10:00') at time zone 'Asia/Beirut';
  if coalesce(opted, false) and send_ts > now() then
    insert into reminders (vaccination_id, owner_id, type, send_at)
    values (new.id, o_id, 'vaccine_due', send_ts);
  end if;
  return null;
end $$;

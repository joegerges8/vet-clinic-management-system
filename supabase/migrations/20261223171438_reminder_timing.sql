-- Reminder timing chosen by the clinic (2026-12-23):
--   * no 24-hour appointment reminder, only the confirmation right after booking
--   * the vaccine-due reminder goes out 3 days before the due date (was 7), at 10:00 Beirut time

-- Appointments: confirmation only.
create or replace function public.appointments_sync_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  opted      boolean;
  is_active  boolean := new.status in ('scheduled', 'confirmed');
begin
  if tg_op = 'UPDATE' then
    if new.scheduled_at is not distinct from old.scheduled_at
       and is_active = (old.status in ('scheduled', 'confirmed')) then
      return null;  -- nothing that affects reminders changed (e.g. scheduled -> confirmed)
    end if;
    update reminders set status = 'cancelled'
     where appointment_id = new.id and status = 'pending';
  end if;

  select whatsapp_opt_in into opted from owners where id = new.owner_id;
  if not is_active or not coalesce(opted, false) then
    return null;
  end if;

  insert into reminders (appointment_id, owner_id, type, send_at)
  values (new.id, new.owner_id, 'confirmation', now());
  return null;
end $$;

-- Vaccines: 3 days before the due date.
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

  send_ts := ((new.next_due_date - 3) + time '10:00') at time zone 'Asia/Beirut';
  if coalesce(opted, false) and send_ts > now() then
    insert into reminders (vaccination_id, owner_id, type, send_at)
    values (new.id, o_id, 'vaccine_due', send_ts);
  end if;
  return null;
end $$;

-- Deleting a dose by mistake brings back the previous dose's reminder: same 3 days.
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
   where pet_id = old.pet_id and catalog_item_id = old.catalog_item_id and id <> old.id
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
     and not exists (select 1 from reminders where vaccination_id = prev.id and status = 'pending') then
    insert into reminders (vaccination_id, owner_id, type, send_at)
    values (prev.id, o_id, 'vaccine_due', send_ts);
  end if;
  return null;
end $$;

-- Reminders already waiting: drop 24-hour reminders, move vaccine reminders to the new time.
update public.reminders set status = 'cancelled', error = 'Not sent: 24-hour reminders turned off'
 where status = 'pending' and type = 'appt_24h';

update public.reminders r
   set send_at = ((v.next_due_date - 3) + time '10:00') at time zone 'Asia/Beirut'
  from public.vaccinations v
 where r.vaccination_id = v.id and r.status = 'pending' and r.type = 'vaccine_due';

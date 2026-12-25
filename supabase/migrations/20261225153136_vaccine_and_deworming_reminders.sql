-- WhatsApp reminders chosen by the clinic (2026-12-25): only two kinds are sent.
--   * vaccine due    (a vaccine from the price list, or an old paper record)
--   * deworming due  (a deworming pill: price-list item that is not a vaccine)
-- Both go out 3 days before the due date at 10:00 Beirut time, from the "remind after"
-- option the vet picks. Appointments no longer send a WhatsApp confirmation.

-- Appointments: no WhatsApp message. Moving or cancelling one still clears anything pending.
create or replace function public.appointments_sync_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    update reminders set status = 'cancelled'
     where appointment_id = new.id and status = 'pending';
  end if;
  return null;
end $$;

update public.reminders set status = 'cancelled', error = 'Not sent: appointment messages turned off'
 where status = 'pending' and type in ('confirmation', 'appt_24h');

-- The sender now also learns whether the reminder is for a vaccine or a deworming treatment.
drop function public.claim_due_reminders(integer, text[]);

create function public.claim_due_reminders(p_limit integer default 50, p_only_phones text[] default null)
returns table (
  id            uuid,
  type          reminder_type,
  attempts      integer,
  phone         text,
  first_name    text,
  pet_name      text,
  scheduled_at  timestamptz,
  vaccine_name  text,
  next_due_date date,
  is_vaccine    boolean
)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  update reminders r set status = 'cancelled', error = 'Not sent: more than a day late'
   where r.status = 'pending' and r.type = 'confirmation' and r.send_at < now() - interval '1 day';

  update reminders r set status = 'cancelled', error = 'Not sent: the appointment has passed'
    from appointments a
   where r.appointment_id = a.id and r.status = 'pending' and a.scheduled_at <= now();

  update reminders r set status = 'cancelled', error = 'Not sent: the due date has passed'
    from vaccinations v
   where r.vaccination_id = v.id and r.status = 'pending'
     and v.next_due_date < (now() at time zone 'Asia/Beirut')::date;

  update reminders r set status = 'cancelled', error = 'Not sent: the pet is deceased'
    from vaccinations v join pets p on p.id = v.pet_id
   where r.vaccination_id = v.id and r.status = 'pending' and p.deceased_at is not null;
  update reminders r set status = 'cancelled', error = 'Not sent: the pet is deceased'
    from appointments a join pets p on p.id = a.pet_id
   where r.appointment_id = a.id and r.status = 'pending' and p.deceased_at is not null;

  update reminders r set status = 'cancelled', error = 'Not sent: no phone number or WhatsApp turned off'
    from owners o
   where r.owner_id = o.id and r.status = 'pending' and r.send_at <= now()
     and (o.phone = '0' or not o.whatsapp_opt_in);

  return query
  with due as (
    select r.id
      from reminders r join owners o on o.id = r.owner_id
     where r.status = 'pending'
       and r.send_at <= now()
       and (r.last_attempt_at is null or r.last_attempt_at < now() - interval '5 minutes')
       and (p_only_phones is null or o.phone = any (p_only_phones))
     order by r.send_at
     limit p_limit
       for update of r skip locked
  ), claimed as (
    update reminders r set last_attempt_at = now()
      from due where r.id = due.id
    returning r.id, r.type, r.attempts, r.owner_id, r.appointment_id, r.vaccination_id
  )
  select c.id, c.type, c.attempts, o.phone, o.first_name,
         coalesce(pa.name, pv.name), a.scheduled_at,
         coalesce(v.next_vaccine_name, v.vaccine_name), v.next_due_date,
         -- the item that is due next decides; an old paper record (no item) is a vaccine
         coalesce(nci.type, ci.type, 'vaccine') = 'vaccine'
    from claimed c
    join owners o on o.id = c.owner_id
    left join appointments a   on a.id = c.appointment_id
    left join pets pa          on pa.id = a.pet_id
    left join vaccinations v   on v.id = c.vaccination_id
    left join pets pv          on pv.id = v.pet_id
    left join catalog_items ci  on ci.id = v.catalog_item_id
    left join catalog_items nci on nci.id = v.next_catalog_item_id;
end $$;
revoke execute on function public.claim_due_reminders(integer, text[]) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer, text[]) to service_role;

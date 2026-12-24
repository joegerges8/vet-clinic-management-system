-- Reminder schedule chosen by the clinic (2026-12-24).
-- Each price-list item can have one or more "remind after" options; the vet picks one
-- when recording the dose. An option can name a different next vaccine (PCH -> PCHR).
--
--   CAT  ANTIKYSTE   6 months, same
--        PCH         1 month, PCHR
--        PCHR        1 month PCHR, or 1 year PCHR (vet chooses)
--        DEWORMING   15 days, 1 month or 3 months, same (vet chooses)
--   DOG  DP          15 days, DHPPIL
--        DHPPIL      1 month, DHPPILR
--        DHPPILR     1 month DHPPILR, or 1 year DHPPILR (vet chooses)
--        ANTIKYSTE   6 months, same
--        DEWORMING   15 days, 1 month or 3 months, same (vet chooses)

create table public.vaccine_schedules (
  id                   uuid primary key default gen_random_uuid(),
  catalog_item_id      uuid not null references public.catalog_items (id) on delete cascade,
  months               integer not null default 0 check (months >= 0),
  days                 integer not null default 0 check (days >= 0),
  -- null: the same item again
  next_catalog_item_id uuid references public.catalog_items (id) on delete set null,
  sort                 integer not null default 0,
  created_at           timestamptz not null default now(),
  check (months > 0 or days > 0)
);
create index vaccine_schedules_item_idx on public.vaccine_schedules (catalog_item_id, sort);

alter table public.vaccine_schedules enable row level security;
create policy "staff read vaccine schedules" on public.vaccine_schedules
  for select to authenticated using ((select is_staff()));
create policy "admin add vaccine schedules" on public.vaccine_schedules
  for insert to authenticated with check ((select has_role('admin')));
create policy "admin edit vaccine schedules" on public.vaccine_schedules
  for update to authenticated using ((select has_role('admin'))) with check ((select has_role('admin')));
create policy "admin delete vaccine schedules" on public.vaccine_schedules
  for delete to authenticated using ((select has_role('admin')));
grant select, insert, update, delete on public.vaccine_schedules to authenticated;
grant select, insert, update, delete on public.vaccine_schedules to service_role;

-- Which vaccine the next-due reminder is for (null: the same one).
alter table public.vaccinations
  add column next_catalog_item_id uuid references public.catalog_items (id) on delete set null,
  add column next_vaccine_name    text;
create index vaccinations_next_item_idx on public.vaccinations (next_catalog_item_id) where next_catalog_item_id is not null;
create index vaccine_schedules_next_item_idx on public.vaccine_schedules (next_catalog_item_id);

-- Seed, matching the price list by name.
with item as (
  select id, lower(name) as n, type from public.catalog_items where active
), rule (item_name, item_type, months, days, next_name, sort) as (
  values
    ('antikyste chat',  'vaccine',    6, 0,  null,      0),
    ('pch',             'vaccine',    1, 0,  'pchr',    0),
    ('pchr',            'vaccine',    1, 0,  null,      0),
    ('pchr',            'vaccine',   12, 0,  null,      1),
    ('deworming',       'medication', 0, 15, null,      0),
    ('deworming',       'medication', 1, 0,  null,      1),
    ('deworming',       'medication', 3, 0,  null,      2),
    ('dp',              'vaccine',    0, 15, 'dhppil',  0),
    ('dhppil',          'vaccine',    1, 0,  'dhppilr', 0),
    ('dhppilr',         'vaccine',    1, 0,  null,      0),
    ('dhppilr',         'vaccine',   12, 0,  null,      1),
    ('antikyste chien', 'vaccine',    6, 0,  null,      0),
    ('deworming dog',   'medication', 0, 15, null,      0),
    ('deworming dog',   'medication', 1, 0,  null,      1),
    ('deworming dog',   'medication', 3, 0,  null,      2)
)
insert into public.vaccine_schedules (catalog_item_id, months, days, next_catalog_item_id, sort)
select i.id, r.months, r.days, nx.id, r.sort
  from rule r
  join item i on i.n = r.item_name and i.type::text = r.item_type
  left join item nx on nx.n = r.next_name and nx.type = 'vaccine';

-- Vaccine reminders: a dose also ends the reminder of an earlier dose that pointed to it
-- (giving PCHR stops the "PCHR due" reminder left by PCH).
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
       and (v.catalog_item_id = new.catalog_item_id
            or (v.next_catalog_item_id = new.catalog_item_id and v.date_given <= new.date_given))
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

-- The WhatsApp message names the vaccine that is due next.
create or replace function public.claim_due_reminders(p_limit integer default 50, p_only_phones text[] default null)
returns table (
  id            uuid,
  type          reminder_type,
  attempts      integer,
  phone         text,
  first_name    text,
  pet_name      text,
  scheduled_at  timestamptz,
  vaccine_name  text,
  next_due_date date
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
         coalesce(pa.name, pv.name), a.scheduled_at, coalesce(v.next_vaccine_name, v.vaccine_name), v.next_due_date
    from claimed c
    join owners o on o.id = c.owner_id
    left join appointments a  on a.id = c.appointment_id
    left join pets pa         on pa.id = a.pet_id
    left join vaccinations v  on v.id = c.vaccination_id
    left join pets pv         on pv.id = v.pet_id;
end $$;
revoke execute on function public.claim_due_reminders(integer, text[]) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer, text[]) to service_role;

-- =============================================================================
-- Vet Clinic Management System: initial schema
-- Postgres / Supabase. All times are timestamptz (UTC); display in Asia/Beirut.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm    with schema extensions;   -- fast fuzzy search on names/phones
create extension if not exists btree_gist with schema extensions;  -- no double-booking constraint

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type user_role          as enum ('reception', 'vet', 'admin');
create type visit_status       as enum ('waiting', 'in_consultation', 'ready_for_payment', 'closed', 'cancelled');
create type item_type          as enum ('service', 'vaccine', 'medication', 'product');
create type appointment_status as enum ('scheduled', 'confirmed', 'cancelled', 'no_show', 'completed');
create type reminder_type      as enum ('confirmation', 'appt_24h', 'vaccine_due', 'post_visit');
create type reminder_status    as enum ('pending', 'sent', 'failed', 'cancelled');
create type payment_method     as enum ('cash', 'card', 'transfer', 'other');

-- -----------------------------------------------------------------------------
-- Staff profiles (one row per Supabase auth user)
-- -----------------------------------------------------------------------------
create table profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  role       user_role,                     -- null = no access until an admin assigns a role
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Role helpers used by RLS policies and triggers.
create function app_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create function has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app_role()::text = any (roles), false)
$$;

create function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select app_role() is not null
$$;

-- Create a profile automatically for each new auth user (no role yet).
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Generic updated_at trigger.
create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Customers and pets
-- -----------------------------------------------------------------------------
create table owners (
  id                 uuid primary key default gen_random_uuid(),
  first_name         text not null,
  last_name          text not null,
  phone              text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),  -- E.164, e.g. +96171123456
  phone_alt          text check (phone_alt ~ '^\+[1-9][0-9]{6,14}$'),
  email              text,
  address            text,
  notes              text,
  whatsapp_opt_in    boolean not null default false,
  whatsapp_opt_in_at timestamptz,
  created_by         uuid references profiles (id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index owners_name_trgm  on owners using gin ((first_name || ' ' || last_name) extensions.gin_trgm_ops);
create index owners_phone_trgm on owners using gin (phone extensions.gin_trgm_ops);

create table pets (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references owners (id),
  name               text not null,
  species            text not null default 'dog' check (species in ('dog', 'cat')),  -- clinic treats cats and dogs only
  breed              text,
  sex                text not null default 'unknown' check (sex in ('male', 'female', 'unknown')),
  neutered           boolean,
  birth_date         date,
  color              text,
  microchip_no       text unique,
  allergies          text,
  chronic_conditions text,
  notes              text,
  deceased_at        date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index pets_owner_idx on pets (owner_id);
create index pets_name_trgm on pets using gin (name extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- Catalog (services, vaccines, medications, products) with prices
-- -----------------------------------------------------------------------------
create table catalog_items (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  type               item_type not null,
  price              numeric(10, 2) not null check (price >= 0),
  unit               text,                    -- dose, tablet, box, session...
  stock_qty          integer,                 -- null = stock not tracked
  vaccine_valid_days integer check (vaccine_valid_days > 0),  -- used to compute next_due_date
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (name, type)
);

-- -----------------------------------------------------------------------------
-- Appointments (booked by reception, usually at checkout)
-- -----------------------------------------------------------------------------
create table appointments (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references owners (id),
  pet_id          uuid not null references pets (id),
  scheduled_at    timestamptz not null,
  duration_min    integer not null default 20 check (duration_min between 5 and 480),
  ends_at         timestamptz not null,       -- set by trigger from scheduled_at + duration
  reason          text not null,
  vet_id          uuid references profiles (id),
  status          appointment_status not null default 'scheduled',
  source_visit_id uuid,                       -- FK added after visits exists
  created_by      uuid references profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- the same vet cannot have two active appointments that overlap
  constraint no_double_booking exclude using gist (
    vet_id with =,
    tstzrange(scheduled_at, ends_at) with &&
  ) where (vet_id is not null and status in ('scheduled', 'confirmed'))
);
create index appointments_time_idx on appointments (scheduled_at);
create index appointments_pet_idx  on appointments (pet_id);

-- -----------------------------------------------------------------------------
-- Visits: the backbone of the workflow
-- waiting -> in_consultation -> ready_for_payment -> closed  (or cancelled)
-- -----------------------------------------------------------------------------
create table visits (
  id                      uuid primary key default gen_random_uuid(),
  pet_id                  uuid not null references pets (id),
  owner_id                uuid not null references owners (id),  -- filled from the pet by trigger
  appointment_id          uuid references appointments (id),     -- set when checking in an appointment
  status                  visit_status not null default 'waiting',
  reason                  text not null,                         -- written by reception
  vet_id                  uuid references profiles (id),
  arrived_at              timestamptz not null default now(),
  consultation_started_at timestamptz,
  ready_at                timestamptz,
  closed_at               timestamptz,
  created_by              uuid references profiles (id) default auth.uid(),
  updated_at              timestamptz not null default now()
);
create index visits_status_idx on visits (status, arrived_at);
create index visits_pet_idx    on visits (pet_id, arrived_at desc);
create index visits_owner_idx  on visits (owner_id);

alter table appointments
  add constraint appointments_source_visit_fk foreign key (source_visit_id) references visits (id);

-- -----------------------------------------------------------------------------
-- Medical records (written by the vet)
-- -----------------------------------------------------------------------------
create table consultations (
  id             uuid primary key default gen_random_uuid(),
  visit_id       uuid not null unique references visits (id),
  vet_id         uuid not null references profiles (id) default auth.uid(),
  weight_kg      numeric(6, 2) check (weight_kg > 0),
  temperature_c  numeric(4, 1),
  diagnosis      text,
  treatment_done text,
  notes          text,
  follow_up_days integer check (follow_up_days > 0),  -- suggests the next appointment date
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table vaccinations (
  id              uuid primary key default gen_random_uuid(),
  pet_id          uuid not null references pets (id),
  visit_id        uuid references visits (id),          -- null for vaccines given before the system existed
  catalog_item_id uuid references catalog_items (id),
  vaccine_name    text not null,                        -- snapshot of the name at the time
  date_given      date not null default current_date,
  batch_no        text,
  next_due_date   date,                                 -- auto-filled from vaccine_valid_days if empty
  vet_id          uuid references profiles (id) default auth.uid(),
  created_at      timestamptz not null default now()
);
create index vaccinations_pet_idx on vaccinations (pet_id, date_given desc);
create index vaccinations_due_idx on vaccinations (next_due_date);

create table prescriptions (
  id              uuid primary key default gen_random_uuid(),
  visit_id        uuid not null references visits (id),
  catalog_item_id uuid references catalog_items (id),
  medication      text not null,
  dose            text,
  frequency       text,
  duration        text,
  route           text,                                 -- oral, topical, injection...
  instructions    text,
  created_by      uuid references profiles (id) default auth.uid(),
  created_at      timestamptz not null default now()
);
create index prescriptions_visit_idx on prescriptions (visit_id);

-- -----------------------------------------------------------------------------
-- Billing
-- -----------------------------------------------------------------------------
create table invoice_items (
  id              uuid primary key default gen_random_uuid(),
  visit_id        uuid not null references visits (id),
  catalog_item_id uuid references catalog_items (id),
  description     text not null,                         -- snapshot, filled from catalog if empty
  qty             numeric(10, 2) not null default 1 check (qty > 0),
  unit_price      numeric(10, 2) not null check (unit_price >= 0),
  discount        numeric(10, 2) not null default 0 check (discount >= 0),
  line_total      numeric(12, 2) generated always as (qty * unit_price - discount) stored,
  added_by        uuid references profiles (id) default auth.uid(),
  created_at      timestamptz not null default now()
);
create index invoice_items_visit_idx on invoice_items (visit_id);

create table payments (
  id          uuid primary key default gen_random_uuid(),
  visit_id    uuid not null references visits (id),
  amount      numeric(12, 2) not null check (amount > 0),
  method      payment_method not null default 'cash',
  reference   text,
  paid_at     timestamptz not null default now(),
  received_by uuid references profiles (id) default auth.uid()
);
create index payments_visit_idx on payments (visit_id);
create index payments_date_idx  on payments (paid_at);

-- -----------------------------------------------------------------------------
-- WhatsApp reminders (rows are created by triggers; an Edge Function sends them)
-- -----------------------------------------------------------------------------
create table reminders (
  id              uuid primary key default gen_random_uuid(),
  appointment_id  uuid references appointments (id) on delete cascade,
  vaccination_id  uuid references vaccinations (id) on delete cascade,
  owner_id        uuid not null references owners (id),
  type            reminder_type not null,
  send_at         timestamptz not null,
  status          reminder_status not null default 'pending',
  attempts        integer not null default 0,
  last_attempt_at timestamptz,
  wa_message_id   text,
  error           text,
  sent_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index reminders_queue_idx on reminders (status, send_at);
create unique index reminders_one_pending_appt on reminders (appointment_id, type) where status = 'pending';
create unique index reminders_one_pending_vacc on reminders (vaccination_id, type) where status = 'pending';

-- -----------------------------------------------------------------------------
-- Audit log
-- -----------------------------------------------------------------------------
create table audit_log (
  id         bigint generated always as identity primary key,
  user_id    uuid,
  action     text not null,           -- insert | update | delete
  table_name text not null,
  record_id  uuid,
  old_data   jsonb,
  new_data   jsonb,
  changed_at timestamptz not null default now()
);
create index audit_log_record_idx on audit_log (table_name, record_id);

-- =============================================================================
-- Triggers
-- =============================================================================

-- updated_at
create trigger owners_updated_at        before update on owners        for each row execute function set_updated_at();
create trigger pets_updated_at          before update on pets          for each row execute function set_updated_at();
create trigger catalog_items_updated_at before update on catalog_items for each row execute function set_updated_at();
create trigger appointments_updated_at  before update on appointments  for each row execute function set_updated_at();
create trigger visits_updated_at        before update on visits        for each row execute function set_updated_at();
create trigger consultations_updated_at before update on consultations for each row execute function set_updated_at();

-- Owners: record when WhatsApp consent was given.
create function owners_opt_in_stamp() returns trigger language plpgsql as $$
begin
  if new.whatsapp_opt_in and (tg_op = 'INSERT' or not old.whatsapp_opt_in) then
    new.whatsapp_opt_in_at := now();
  elsif not new.whatsapp_opt_in then
    new.whatsapp_opt_in_at := null;
  end if;
  return new;
end $$;
create trigger owners_opt_in before insert or update of whatsapp_opt_in on owners
  for each row execute function owners_opt_in_stamp();

-- Appointments: compute ends_at and check the pet belongs to the owner.
create function appointments_before() returns trigger language plpgsql as $$
begin
  new.ends_at := new.scheduled_at + make_interval(mins => new.duration_min);
  if not exists (select 1 from pets where id = new.pet_id and owner_id = new.owner_id) then
    raise exception 'Pet % does not belong to owner %', new.pet_id, new.owner_id;
  end if;
  return new;
end $$;
create trigger appointments_before before insert or update on appointments
  for each row execute function appointments_before();

-- Appointments: create / cancel WhatsApp reminders.
create function appointments_sync_reminders() returns trigger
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

  if new.scheduled_at - interval '24 hours' > now() then
    insert into reminders (appointment_id, owner_id, type, send_at)
    values (new.id, new.owner_id, 'appt_24h', new.scheduled_at - interval '24 hours');
  end if;
  return null;
end $$;
create trigger appointments_reminders after insert or update on appointments
  for each row execute function appointments_sync_reminders();

-- Visits: fill owner from pet, block edits after close, stamp status times.
create function visits_before() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    select owner_id into new.owner_id from pets where id = new.pet_id;
  else
    if old.status in ('closed', 'cancelled') and not has_role('admin') then
      raise exception 'Visit is % and can no longer be changed', old.status;
    end if;
    new.owner_id := old.owner_id;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    case new.status
      when 'in_consultation'   then new.consultation_started_at := coalesce(new.consultation_started_at, now());
                                    new.vet_id := coalesce(new.vet_id, auth.uid());
      when 'ready_for_payment' then new.ready_at := now();
      when 'closed'            then new.closed_at := now();
      else null;
    end case;
  end if;
  return new;
end $$;
create trigger visits_before before insert or update on visits
  for each row execute function visits_before();

-- Visits: checking in an appointment marks it completed.
create function visits_complete_appointment() returns trigger language plpgsql as $$
begin
  if new.appointment_id is not null then
    update appointments set status = 'completed' where id = new.appointment_id;
  end if;
  return null;
end $$;
create trigger visits_complete_appointment after insert on visits
  for each row execute function visits_complete_appointment();

-- Medical and billing rows cannot change once their visit is closed (admins excepted).
create function guard_closed_visit() returns trigger language plpgsql as $$
declare
  v_id uuid;
  s    visit_status;
begin
  if tg_op = 'DELETE' then v_id := old.visit_id; else v_id := new.visit_id; end if;
  if v_id is not null and not has_role('admin') then
    select status into s from visits where id = v_id;
    if s in ('closed', 'cancelled') then
      raise exception 'Visit is % and its records can no longer be changed', s;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger consultations_guard before insert or update or delete on consultations for each row execute function guard_closed_visit();
create trigger vaccinations_guard  before insert or update or delete on vaccinations  for each row execute function guard_closed_visit();
create trigger prescriptions_guard before insert or update or delete on prescriptions for each row execute function guard_closed_visit();
create trigger invoice_items_guard before insert or update or delete on invoice_items for each row execute function guard_closed_visit();
create trigger payments_guard      before insert or update or delete on payments      for each row execute function guard_closed_visit();

-- Vaccinations: fill pet, name and next due date.
create function vaccinations_before() returns trigger language plpgsql as $$
declare
  c catalog_items;
begin
  if new.pet_id is null and new.visit_id is not null then
    select pet_id into new.pet_id from visits where id = new.visit_id;
  end if;
  if new.catalog_item_id is not null then
    select * into c from catalog_items where id = new.catalog_item_id;
    new.vaccine_name := coalesce(new.vaccine_name, c.name);
    if new.next_due_date is null and c.vaccine_valid_days is not null then
      new.next_due_date := new.date_given + c.vaccine_valid_days;
    end if;
  end if;
  return new;
end $$;
create trigger vaccinations_before before insert or update on vaccinations
  for each row execute function vaccinations_before();

-- Vaccinations: schedule a "vaccine due" reminder 7 days before, at 10:00 Beirut time,
-- and cancel the reminder of the previous dose of the same vaccine.
create function vaccinations_sync_reminders() returns trigger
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
create trigger vaccinations_reminders after insert or update on vaccinations
  for each row execute function vaccinations_sync_reminders();

-- Invoice items: fill description and price from the catalog.
create function invoice_items_before() returns trigger language plpgsql as $$
declare
  c catalog_items;
begin
  if new.catalog_item_id is not null then
    select * into c from catalog_items where id = new.catalog_item_id;
    new.description := coalesce(new.description, c.name);
    new.unit_price  := coalesce(new.unit_price, c.price);
  end if;
  return new;
end $$;
create trigger invoice_items_before before insert on invoice_items
  for each row execute function invoice_items_before();

-- Audit every change to business tables.
create function audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into audit_log (user_id, action, table_name, record_id, new_data)
    values (auth.uid(), 'insert', tg_table_name, new.id, to_jsonb(new));
  elsif tg_op = 'UPDATE' then
    insert into audit_log (user_id, action, table_name, record_id, old_data, new_data)
    values (auth.uid(), 'update', tg_table_name, new.id, to_jsonb(old), to_jsonb(new));
  else
    insert into audit_log (user_id, action, table_name, record_id, old_data)
    values (auth.uid(), 'delete', tg_table_name, old.id, to_jsonb(old));
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['owners', 'pets', 'catalog_items', 'appointments', 'visits',
                           'consultations', 'vaccinations', 'prescriptions',
                           'invoice_items', 'payments', 'profiles']
  loop
    execute format('create trigger %I_audit after insert or update or delete on %I
                    for each row execute function audit_row()', t, t);
  end loop;
end $$;

-- =============================================================================
-- Views and search (security_invoker so RLS still applies)
-- =============================================================================

-- "New vs returning" is derived, never stored.
create view owner_overview with (security_invoker = true) as
select
  o.*,
  o.first_name || ' ' || o.last_name as full_name,
  (select count(*) from pets p where p.owner_id = o.id and p.deceased_at is null) as pet_count,
  (select max(v.arrived_at) from visits v where v.owner_id = o.id and v.status <> 'cancelled') as last_visit_at,
  exists (select 1 from visits v where v.owner_id = o.id and v.status = 'closed') as is_returning
from owners o;

create view visit_balance with (security_invoker = true) as
select
  v.id as visit_id,
  coalesce(i.total, 0)                        as total,
  coalesce(p.paid, 0)                         as paid,
  coalesce(i.total, 0) - coalesce(p.paid, 0)  as balance
from visits v
left join (select visit_id, sum(line_total) as total from invoice_items group by visit_id) i on i.visit_id = v.id
left join (select visit_id, sum(amount)     as paid  from payments      group by visit_id) p on p.visit_id = v.id;

-- Reception search box: name, last name, phone digits or pet name.
create function search_owners(q text) returns setof owner_overview
language sql stable set search_path = public, extensions as $$
  select oo.*
    from owner_overview oo
   where oo.full_name ilike '%' || q || '%'
      or (length(regexp_replace(q, '\D', '', 'g')) >= 3
          and oo.phone like '%' || regexp_replace(q, '\D', '', 'g') || '%')
      or exists (select 1 from pets p where p.owner_id = oo.id and p.name ilike '%' || q || '%')
   order by extensions.similarity(oo.full_name, q) desc, oo.last_visit_at desc nulls last
   limit 20
$$;

-- =============================================================================
-- Row Level Security
-- reception: customers, visits, appointments, billing
-- vet:       medical records, visit status, billable items
-- admin:     everything, catalog, staff, audit log
-- =============================================================================
alter table profiles      enable row level security;
alter table owners        enable row level security;
alter table pets          enable row level security;
alter table catalog_items enable row level security;
alter table appointments  enable row level security;
alter table visits        enable row level security;
alter table consultations enable row level security;
alter table vaccinations  enable row level security;
alter table prescriptions enable row level security;
alter table invoice_items enable row level security;
alter table payments      enable row level security;
alter table reminders     enable row level security;
alter table audit_log     enable row level security;

-- profiles
create policy "staff read profiles"  on profiles for select to authenticated using (id = auth.uid() or (select is_staff()));
create policy "admin manage profiles" on profiles for update to authenticated using ((select has_role('admin')));

-- owners and pets
create policy "staff read owners"   on owners for select to authenticated using ((select is_staff()));
create policy "reception add owners" on owners for insert to authenticated with check ((select has_role('reception', 'admin')));
create policy "reception edit owners" on owners for update to authenticated using ((select has_role('reception', 'admin')));
create policy "admin delete owners" on owners for delete to authenticated using ((select has_role('admin')));

create policy "staff read pets"     on pets for select to authenticated using ((select is_staff()));
create policy "staff add pets"      on pets for insert to authenticated with check ((select is_staff()));
create policy "staff edit pets"     on pets for update to authenticated using ((select is_staff()));
create policy "admin delete pets"   on pets for delete to authenticated using ((select has_role('admin')));

-- catalog
create policy "staff read catalog"  on catalog_items for select to authenticated using ((select is_staff()));
create policy "admin manage catalog" on catalog_items for all to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));

-- appointments
create policy "staff read appointments" on appointments for select to authenticated using ((select is_staff()));
create policy "staff add appointments"  on appointments for insert to authenticated with check ((select is_staff()));
create policy "staff edit appointments" on appointments for update to authenticated using ((select is_staff()));
create policy "admin delete appointments" on appointments for delete to authenticated using ((select has_role('admin')));

-- visits
create policy "staff read visits"     on visits for select to authenticated using ((select is_staff()));
create policy "reception open visits" on visits for insert to authenticated with check ((select has_role('reception', 'admin')));
create policy "staff update visits"   on visits for update to authenticated using ((select is_staff()));
create policy "admin delete visits"   on visits for delete to authenticated using ((select has_role('admin')));

-- medical records: everyone reads, only vets write, only admins delete
create policy "staff read consultations" on consultations for select to authenticated using ((select is_staff()));
create policy "vet add consultations"    on consultations for insert to authenticated with check ((select has_role('vet', 'admin')));
create policy "vet edit consultations"   on consultations for update to authenticated using ((select has_role('vet', 'admin')));
create policy "admin delete consultations" on consultations for delete to authenticated using ((select has_role('admin')));

create policy "staff read vaccinations" on vaccinations for select to authenticated using ((select is_staff()));
create policy "vet add vaccinations"    on vaccinations for insert to authenticated with check ((select has_role('vet', 'admin')));
create policy "vet edit vaccinations"   on vaccinations for update to authenticated using ((select has_role('vet', 'admin')));
create policy "admin delete vaccinations" on vaccinations for delete to authenticated using ((select has_role('admin')));

create policy "staff read prescriptions" on prescriptions for select to authenticated using ((select is_staff()));
create policy "vet add prescriptions"    on prescriptions for insert to authenticated with check ((select has_role('vet', 'admin')));
create policy "vet edit prescriptions"   on prescriptions for update to authenticated using ((select has_role('vet', 'admin')));
create policy "vet delete prescriptions" on prescriptions for delete to authenticated using ((select has_role('vet', 'admin')));

-- billing: vets add what they used, reception adjusts and takes payment
create policy "staff read invoice items"   on invoice_items for select to authenticated using ((select is_staff()));
create policy "staff add invoice items"    on invoice_items for insert to authenticated with check ((select is_staff()));
create policy "staff edit invoice items"   on invoice_items for update to authenticated using ((select is_staff()));
create policy "staff delete invoice items" on invoice_items for delete to authenticated using ((select is_staff()));

create policy "staff read payments"      on payments for select to authenticated using ((select is_staff()));
create policy "reception take payments"  on payments for insert to authenticated with check ((select has_role('reception', 'admin')));
create policy "admin edit payments"      on payments for update to authenticated using ((select has_role('admin')));
create policy "admin delete payments"    on payments for delete to authenticated using ((select has_role('admin')));

-- reminders are written by triggers and the sender (service role); staff can only read
create policy "staff read reminders" on reminders for select to authenticated using ((select is_staff()));

-- audit log: admins only
create policy "admin read audit log" on audit_log for select to authenticated using ((select has_role('admin')));

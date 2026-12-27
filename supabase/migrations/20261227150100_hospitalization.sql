-- Hospitalization, part 2: when the stay began, its daily notes, and the rules around the new status.
alter table public.visits add column hospitalized_at timestamptz;

-- A hospitalized pet has an open visit: no second one meanwhile.
drop index public.visits_one_open_per_pet;
create unique index visits_one_open_per_pet on public.visits (pet_id)
  where status in ('waiting', 'in_consultation', 'hospitalized', 'ready_for_payment') and not counter_sale;

-- Stamp the start of the stay. A stay closed directly by reception ends (ready_at) when it is closed.
create or replace function public.visits_before() returns trigger
language plpgsql set search_path = public as $$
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
      when 'hospitalized'      then new.hospitalized_at := coalesce(new.hospitalized_at, now());
      when 'ready_for_payment' then new.ready_at := now();
      when 'closed'            then new.closed_at := now();
                                    if new.hospitalized_at is not null then
                                      new.ready_at := coalesce(new.ready_at, now());
                                    end if;
      else null;
    end case;
  end if;
  return new;
end $$;

-- Closing: once the vet has finished, or straight from hospitalization (admins always).
create or replace function public.visits_close() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  y integer;
  n integer;
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    if old.status not in ('ready_for_payment', 'hospitalized') and not has_role('admin') then
      raise exception 'Only a visit that is ready to pay can be closed'
        using errcode = 'P0001', hint = 'visit_not_ready';
    end if;
    if new.receipt_no is null then
      y := extract(year from now() at time zone 'Asia/Beirut');
      insert into receipt_counters (year, last_no) values (y, 1)
        on conflict (year) do update set last_no = receipt_counters.last_no + 1
        returning last_no into n;
      new.receipt_no := y || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
    end if;
  end if;
  return new;
end $$;

-- What was done each day of the stay. Written by the vets and reception; locked once the visit is closed.
create table public.hospital_notes (
  id         uuid primary key default gen_random_uuid(),
  visit_id   uuid not null references public.visits (id),
  day        date not null default (now() at time zone 'Asia/Beirut')::date,
  note       text not null check (length(trim(note)) between 1 and 2000),
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hospital_notes_visit_idx on public.hospital_notes (visit_id, day desc, created_at desc);

alter table public.hospital_notes enable row level security;
create policy "staff read hospital notes"   on public.hospital_notes for select to authenticated using ((select is_staff()));
create policy "staff add hospital notes"    on public.hospital_notes for insert to authenticated with check ((select is_staff()));
create policy "staff edit hospital notes"   on public.hospital_notes for update to authenticated using ((select is_staff())) with check ((select is_staff()));
create policy "staff delete hospital notes" on public.hospital_notes for delete to authenticated using ((select is_staff()));
revoke all on public.hospital_notes from anon;
grant select, insert, update, delete on public.hospital_notes to authenticated, service_role;

create trigger hospital_notes_guard before insert or update or delete on public.hospital_notes
  for each row execute function guard_closed_visit();
create trigger hospital_notes_updated_at before update on public.hospital_notes
  for each row execute function set_updated_at();
create trigger hospital_notes_audit after insert or update or delete on public.hospital_notes
  for each row execute function audit_row();

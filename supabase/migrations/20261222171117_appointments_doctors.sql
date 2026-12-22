-- Phase 5: appointments are booked with a doctor (the vets share one login, so appointments.vet_id,
-- which points to a login, cannot say which doctor). vet_id is left in place, unused.
alter table public.appointments add column doctor_id uuid references public.doctors (id);
create index appointments_doctor_idx on public.appointments (doctor_id, scheduled_at);

-- A doctor cannot have two active appointments that overlap (replaces the per-login rule).
-- Appointments without a doctor ("any doctor", and those imported from the old system) are not checked.
alter table public.appointments drop constraint no_double_booking;
alter table public.appointments add constraint no_double_booking exclude using gist (
  doctor_id with =,
  tstzrange(scheduled_at, ends_at) with &&
) where (doctor_id is not null and status in ('scheduled', 'confirmed'));

-- Checking in: a visit made from an appointment takes its reason and pet; the existing trigger
-- visits_complete_appointment marks the appointment completed. Only an active appointment can be checked in.
create function public.visits_check_appointment() returns trigger
language plpgsql set search_path = public as $$
declare
  a appointments;
begin
  if new.appointment_id is null then
    return new;
  end if;
  select * into a from appointments where id = new.appointment_id;
  if a.id is null or a.status not in ('scheduled', 'confirmed') then
    raise exception 'This appointment cannot be checked in (it is %)', coalesce(a.status::text, 'unknown')
      using errcode = 'P0001', hint = 'appointment_not_active';
  end if;
  if a.pet_id <> new.pet_id then
    raise exception 'The visit is for another pet than the appointment'
      using errcode = 'P0001', hint = 'appointment_other_pet';
  end if;
  return new;
end $$;
revoke execute on function public.visits_check_appointment() from public, anon;

create trigger visits_check_appointment before insert on public.visits
  for each row execute function public.visits_check_appointment();

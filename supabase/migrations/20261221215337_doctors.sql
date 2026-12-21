-- The vets share one login. Each visit records which doctor treated it,
-- chosen when the patient is taken (Start).
create table public.doctors (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.doctors enable row level security;
create policy "staff read doctors"    on public.doctors for select to authenticated using ((select is_staff()));
create policy "admin add doctors"     on public.doctors for insert to authenticated with check ((select has_role('admin')));
create policy "admin edit doctors"    on public.doctors for update to authenticated using ((select has_role('admin'))) with check ((select has_role('admin')));
create policy "admin delete doctors"  on public.doctors for delete to authenticated using ((select has_role('admin')));

grant select, insert, update, delete on public.doctors to authenticated;
grant select, insert, update, delete on public.doctors to service_role;

create trigger doctors_audit after insert or update or delete on public.doctors
  for each row execute function audit_row();

insert into public.doctors (name) values ('Vera'), ('Hayat'), ('George');

-- Which doctor treated the visit.
alter table public.visits add column doctor_id uuid references public.doctors (id);
create index visits_doctor_idx on public.visits (doctor_id);

-- Visits so far were all treated by Vera (her login is now the shared vet account).
-- The closed-visit lock is paused for this one-time fill only.
alter table public.visits disable trigger visits_before;
update public.visits
   set doctor_id = (select id from public.doctors where name = 'Vera')
 where vet_id in (select id from public.profiles where role = 'vet' and trim(full_name) = 'Vera');
alter table public.visits enable trigger visits_before;

-- A visit with the vet always names its doctor, and a doctor treats one patient at a time
-- (replaces the per-login rule, since the doctors now share a login).
alter table public.visits add constraint visits_doctor_when_treating
  check (status <> 'in_consultation' or doctor_id is not null);
drop index public.visits_one_consultation_per_vet;
create unique index visits_one_consultation_per_doctor on public.visits (doctor_id)
  where status = 'in_consultation';

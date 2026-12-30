-- A vaccine and a deworming due on the same day are deleted one by one on the vet's page.
-- treatment = name of what is due, in lower case; '' = everything due that day (reception's list, one line per pet).
alter table public.dismissed_reminders add column treatment text not null default '';
alter table public.dismissed_reminders drop constraint dismissed_reminders_pkey;
alter table public.dismissed_reminders add primary key (pet_id, due_date, treatment);

create or replace function public.dismissed_reminders_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update reminders r set status = 'cancelled', error = 'Not sent: reminder deleted by staff'
      from vaccinations v
     where r.vaccination_id = v.id and r.status = 'pending'
       and v.pet_id = new.pet_id and v.next_due_date = new.due_date
       and new.treatment in ('', lower(btrim(coalesce(v.next_vaccine_name, v.vaccine_name))));
  elsif pg_trigger_depth() = 1 then  -- Undo; not when a new dose brings the reminder back (see vaccinations_undismiss)
    update reminders r set status = 'pending', error = null
      from vaccinations v
     where r.vaccination_id = v.id and r.status = 'cancelled'
       and r.error = 'Not sent: reminder deleted by staff'
       and v.pet_id = old.pet_id and v.next_due_date = old.due_date
       and old.treatment in ('', lower(btrim(coalesce(v.next_vaccine_name, v.vaccine_name))))
       and not exists (select 1 from dismissed_reminders d  -- still deleted on its own
                        where d.pet_id = v.pet_id and d.due_date = v.next_due_date
                          and d.treatment in ('', lower(btrim(coalesce(v.next_vaccine_name, v.vaccine_name)))))
       and not exists (select 1 from reminders p
                        where p.vaccination_id = r.vaccination_id and p.type = r.type and p.status = 'pending');
  end if;
  return null;
end $$;

create or replace function public.vaccinations_undismiss() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.next_due_date is not null
     and (tg_op = 'INSERT' or new.next_due_date is distinct from old.next_due_date) then
    delete from dismissed_reminders
     where pet_id = new.pet_id and due_date = new.next_due_date
       and treatment in ('', lower(btrim(coalesce(new.next_vaccine_name, new.vaccine_name))));
  end if;
  return null;
end $$;

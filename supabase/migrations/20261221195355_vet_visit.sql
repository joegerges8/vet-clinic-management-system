-- Phase 3: the vet's visit form.

-- "Message for reception" on the follow-up tab (e.g. "book a recheck with me, not another vet").
alter table public.consultations add column reception_message text;

-- Vets can remove a vaccine they recorded by mistake. The guard trigger still blocks
-- changes once the visit is closed or cancelled (admins excepted), and the audit log keeps a copy.
drop policy "admin delete vaccinations" on public.vaccinations;
create policy "vet delete vaccinations" on public.vaccinations for delete to authenticated
  using ((select has_role('vet', 'admin')));

-- Recording a dose cancels the WhatsApp reminder of the previous dose of the same vaccine.
-- If that new dose is then deleted (a mistake), the previous dose's reminder comes back.
create function public.vaccinations_restore_reminder() returns trigger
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

  send_ts := ((prev.next_due_date - 7) + time '10:00') at time zone 'Asia/Beirut';
  if coalesce(opted, false) and send_ts > now()
     and not exists (select 1 from reminders where vaccination_id = prev.id and status = 'pending') then
    insert into reminders (vaccination_id, owner_id, type, send_at)
    values (prev.id, o_id, 'vaccine_due', send_ts);
  end if;
  return null;
end $$;

revoke execute on function public.vaccinations_restore_reminder() from public, anon;

create trigger vaccinations_restore_reminder after delete on public.vaccinations
  for each row execute function public.vaccinations_restore_reminder();

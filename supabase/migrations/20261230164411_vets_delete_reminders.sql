-- Vets can delete a pet's upcoming reminder too. Deleting one also stops its automatic WhatsApp message;
-- Undo brings the message back. The vaccination record and its due date stay as they are.
drop policy "reception dismiss reminders" on public.dismissed_reminders;
create policy "staff dismiss reminders" on public.dismissed_reminders for insert to authenticated
  with check ((select has_role('reception', 'vet', 'admin')));
drop policy "reception restore reminders" on public.dismissed_reminders;
create policy "staff restore reminders" on public.dismissed_reminders for delete to authenticated
  using ((select has_role('reception', 'vet', 'admin')));

create function public.dismissed_reminders_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update reminders r set status = 'cancelled', error = 'Not sent: reminder deleted by staff'
      from vaccinations v
     where r.vaccination_id = v.id and r.status = 'pending'
       and v.pet_id = new.pet_id and v.next_due_date = new.due_date;
  elsif pg_trigger_depth() = 1 then  -- Undo; not when a new dose brings the date back (see below)
    update reminders r set status = 'pending', error = null
      from vaccinations v
     where r.vaccination_id = v.id and r.status = 'cancelled'
       and r.error = 'Not sent: reminder deleted by staff'
       and v.pet_id = old.pet_id and v.next_due_date = old.due_date
       and not exists (select 1 from reminders p
                        where p.vaccination_id = r.vaccination_id and p.type = r.type and p.status = 'pending');
  end if;
  return null;
end $$;
revoke execute on function public.dismissed_reminders_sync() from public, anon, authenticated;
create trigger dismissed_reminders_sync after insert or delete on public.dismissed_reminders
  for each row execute function public.dismissed_reminders_sync();

-- A dose recorded later with the same due date is a new reminder: it shows again.
create function public.vaccinations_undismiss() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.next_due_date is not null
     and (tg_op = 'INSERT' or new.next_due_date is distinct from old.next_due_date) then
    delete from dismissed_reminders where pet_id = new.pet_id and due_date = new.next_due_date;
  end if;
  return null;
end $$;
revoke execute on function public.vaccinations_undismiss() from public, anon, authenticated;
create trigger vaccinations_undismiss after insert or update on public.vaccinations
  for each row execute function public.vaccinations_undismiss();

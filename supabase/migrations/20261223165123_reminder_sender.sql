-- Phase 6: the WhatsApp reminder sender.
-- pg_cron calls the Edge Function `send-reminders` every 10 minutes. The function asks
-- claim_due_reminders() for the reminders that are due, sends them, and marks each one
-- sent or failed.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- -----------------------------------------------------------------------------
-- Shared secret between pg_cron and the Edge Function, generated here and kept in Vault,
-- so it is never written in code. The function checks it on every call.
-- The project URL is also read from Vault ('project_url'); set it once per project:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'reminders_cron_secret') then
    perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'reminders_cron_secret');
  end if;
end $$;

create function public.reminders_cron_secret() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret'
$$;
revoke execute on function public.reminders_cron_secret() from public, anon, authenticated;
grant execute on function public.reminders_cron_secret() to service_role;

-- -----------------------------------------------------------------------------
-- Picks up to p_limit due reminders and returns what the message needs.
-- First cancels reminders that should no longer be sent. A claimed row is locked for
-- 5 minutes (last_attempt_at) so two runs never send the same message.
-- p_only_phones: test mode, only reminders to these numbers are picked.
-- -----------------------------------------------------------------------------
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
  next_due_date date
)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  -- Confirmations more than a day late (e.g. booked before the sender existed).
  update reminders r set status = 'cancelled', error = 'Not sent: more than a day late'
   where r.status = 'pending' and r.type = 'confirmation' and r.send_at < now() - interval '1 day';

  -- The appointment has already started.
  update reminders r set status = 'cancelled', error = 'Not sent: the appointment has passed'
    from appointments a
   where r.appointment_id = a.id and r.status = 'pending' and a.scheduled_at <= now();

  -- The vaccine is already overdue.
  update reminders r set status = 'cancelled', error = 'Not sent: the due date has passed'
    from vaccinations v
   where r.vaccination_id = v.id and r.status = 'pending'
     and v.next_due_date < (now() at time zone 'Asia/Beirut')::date;

  -- The pet has died.
  update reminders r set status = 'cancelled', error = 'Not sent: the pet is deceased'
    from vaccinations v join pets p on p.id = v.pet_id
   where r.vaccination_id = v.id and r.status = 'pending' and p.deceased_at is not null;
  update reminders r set status = 'cancelled', error = 'Not sent: the pet is deceased'
    from appointments a join pets p on p.id = a.pet_id
   where r.appointment_id = a.id and r.status = 'pending' and p.deceased_at is not null;

  -- No usable phone number, or the customer asked not to receive WhatsApp messages.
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
         coalesce(pa.name, pv.name), a.scheduled_at, v.vaccine_name, v.next_due_date
    from claimed c
    join owners o on o.id = c.owner_id
    left join appointments a  on a.id = c.appointment_id
    left join pets pa         on pa.id = a.pet_id
    left join vaccinations v  on v.id = c.vaccination_id
    left join pets pv         on pv.id = v.pet_id;
end $$;
revoke execute on function public.claim_due_reminders(integer, text[]) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer, text[]) to service_role;

grant select, update on public.reminders to service_role;

-- -----------------------------------------------------------------------------
-- Every 10 minutes. Does nothing until the WhatsApp secrets are set on the function.
-- -----------------------------------------------------------------------------
select cron.schedule(
  'send-reminders',
  '*/10 * * * *',
  $cron$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
               || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'project_url')
  $cron$
);

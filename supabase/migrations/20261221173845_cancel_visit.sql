-- Cancelling a visit (customer left, opened by mistake, ...).
alter table public.visits add column cancel_reason text;

-- A visit with a payment cannot be cancelled: the money must be handled at checkout.
-- Admins are exempt so they can fix mistakes.
create function public.visits_cancel_guard() returns trigger
  language plpgsql set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    if exists (select 1 from payments where visit_id = new.id) and not has_role('admin') then
      raise exception 'This visit has a payment and cannot be cancelled'
        using errcode = 'P0001', hint = 'visit_has_payment';
    end if;
  elsif new.status is distinct from 'cancelled' then
    new.cancel_reason := null;
  end if;
  return new;
end $$;

create trigger visits_cancel_guard before update of status on public.visits
  for each row execute function public.visits_cancel_guard();

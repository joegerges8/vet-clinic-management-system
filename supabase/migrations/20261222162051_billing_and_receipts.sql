-- Phase 4: billing, payments, receipts and printing.

-- -----------------------------------------------------------------------------
-- Clinic details printed on receipts and visit summaries (one row, edited by the administrator).
-- -----------------------------------------------------------------------------
create table public.clinic_settings (
  id             boolean primary key default true check (id),  -- only one row can exist
  name           text not null default 'Vet Clinic',
  address        text,
  phone          text,
  receipt_footer text,                                          -- e.g. "Thank you! Open Mon-Sat 9-19"
  updated_at     timestamptz not null default now()
);
insert into public.clinic_settings default values;

alter table public.clinic_settings enable row level security;
create policy "staff read clinic settings"  on public.clinic_settings for select to authenticated using ((select is_staff()));
create policy "admin edit clinic settings"  on public.clinic_settings for update to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));
grant select, update on public.clinic_settings to authenticated;
grant select, insert, update, delete on public.clinic_settings to service_role;

create trigger clinic_settings_updated_at before update on public.clinic_settings
  for each row execute function set_updated_at();

-- -----------------------------------------------------------------------------
-- The vet's advice for the owner, printed on the visit summary.
-- -----------------------------------------------------------------------------
alter table public.consultations add column owner_advice text;

-- -----------------------------------------------------------------------------
-- A line's discount cannot be more than the line itself (no negative lines).
-- -----------------------------------------------------------------------------
alter table public.invoice_items add constraint invoice_items_discount_max
  check (discount <= qty * unit_price);

-- -----------------------------------------------------------------------------
-- Receipt numbers, one sequence per year: 2027-0001, 2027-0002, ... given when the visit is closed.
-- -----------------------------------------------------------------------------
alter table public.visits add column receipt_no text unique;

create table public.receipt_counters (
  year    integer primary key,
  last_no integer not null
);
-- Written only by the trigger below (security definer); no access through the API.
alter table public.receipt_counters enable row level security;
grant select, insert, update, delete on public.receipt_counters to service_role;

-- Closing a visit: only once the vet has finished (admins excepted), and it gets the next receipt number.
create function public.visits_close() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  y integer;
  n integer;
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    if old.status <> 'ready_for_payment' and not has_role('admin') then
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
revoke execute on function public.visits_close() from public, anon, authenticated;

create trigger visits_close before update of status on public.visits
  for each row execute function public.visits_close();

-- -----------------------------------------------------------------------------
-- Payments
-- A customer may pay off a balance after the visit is closed, so new payments are allowed on
-- closed visits (not on cancelled or not-yet-started ones). A payment cannot be more than the
-- balance. Changing or deleting a payment stays admin-only (RLS) and locked once closed.
-- -----------------------------------------------------------------------------
create function public.payments_before_insert() returns trigger
language plpgsql set search_path = public as $$
declare
  s       visit_status;
  balance numeric;
begin
  -- Lock the visit so two payments at the same moment cannot both pass the balance check.
  select status into s from visits where id = new.visit_id for update;
  if s is null then
    raise exception 'Unknown visit';
  end if;
  if has_role('admin') then
    return new;
  end if;
  if s in ('waiting', 'cancelled') then
    raise exception 'A payment cannot be taken on a % visit', s
      using errcode = 'P0001', hint = 'visit_not_payable';
  end if;

  select coalesce((select sum(line_total) from invoice_items where visit_id = new.visit_id), 0)
       - coalesce((select sum(amount)     from payments      where visit_id = new.visit_id), 0)
    into balance;
  if new.amount > balance then
    raise exception 'The payment (%) is more than the balance (%)', new.amount, balance
      using errcode = 'P0001', hint = 'payment_over_balance';
  end if;
  return new;
end $$;
revoke execute on function public.payments_before_insert() from public, anon;

drop trigger payments_guard on public.payments;
create trigger payments_guard before update or delete on public.payments
  for each row execute function guard_closed_visit();
create trigger payments_before_insert before insert on public.payments
  for each row execute function public.payments_before_insert();

-- Reports: payments of a day, visits closed on a day.
create index visits_closed_at_idx on public.visits (closed_at) where closed_at is not null;

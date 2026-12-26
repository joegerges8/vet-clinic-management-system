-- Counter sales: a customer buys something (e.g. cat food) without seeing a vet. Reception opens a bill, which is
-- a visits row that starts at "ready to pay", so the bill, payments, receipt, history and reports work the same.
-- It is not a clinical visit: it does not stop the pet from having an open visit, and visit counts leave it out.
alter table public.visits
  add column counter_sale boolean not null default false;

-- One open visit per pet, not counting counter sales...
drop index public.visits_one_open_per_pet;
create unique index visits_one_open_per_pet on public.visits (pet_id)
  where status in ('waiting', 'in_consultation', 'ready_for_payment') and not counter_sale;
-- ...and one open counter sale per customer: opening it again goes back to the same bill.
create unique index visits_one_open_sale_per_owner on public.visits (owner_id)
  where status in ('waiting', 'in_consultation', 'ready_for_payment') and counter_sale;

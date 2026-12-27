-- A counter bill belongs to the pet it was opened for: one open bill per pet, not per customer,
-- so a customer with several pets can have a separate bill for each.
drop index public.visits_one_open_sale_per_owner;
create unique index visits_one_open_sale_per_pet on public.visits (pet_id)
  where status in ('waiting', 'in_consultation', 'ready_for_payment') and counter_sale;

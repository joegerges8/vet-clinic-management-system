-- A pet can have only one open visit at a time (waiting, with the vet, or ready to pay).
-- Stops duplicate visits from a double click or two receptionists at once.
create unique index visits_one_open_per_pet on public.visits (pet_id)
  where status in ('waiting', 'in_consultation', 'ready_for_payment');

-- A vet treats one patient at a time: at most one visit "with the vet" per vet.
-- Also stops a double click or two tabs from starting two patients at once.
create unique index visits_one_consultation_per_vet on public.visits (vet_id)
  where status = 'in_consultation';

-- Vets can also register customers, edit their details and open visits
-- (reception's tools, for when no receptionist is at the desk). Deleting stays admin-only.
drop policy "reception add owners" on public.owners;
create policy "staff add owners" on public.owners for insert to authenticated
  with check ((select has_role('reception', 'vet', 'admin')));

drop policy "reception edit owners" on public.owners;
create policy "staff edit owners" on public.owners for update to authenticated
  using ((select has_role('reception', 'vet', 'admin')));

drop policy "reception open visits" on public.visits;
create policy "staff open visits" on public.visits for insert to authenticated
  with check ((select has_role('reception', 'vet', 'admin')));

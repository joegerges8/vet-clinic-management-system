-- "Remind the client after" 15 days, 1 month or 3 months, like the deworming pills, for the
-- treatments the clinic listed.

-- Moxicat was not in the "Deworming, ticks & fleas" tab yet; the vet's form offers it from there.
update public.catalog_items set parasite_control = true where lower(name) = 'moxicat spot on + dew';

insert into public.vaccine_schedules (catalog_item_id, months, days, next_catalog_item_id, sort)
select c.id, r.months, r.days, null, r.sort
  from public.catalog_items c
 cross join (values (0, 15, 0), (1, 0, 1), (3, 0, 2)) as r (months, days, sort)
 where c.active and c.parasite_control
   and lower(c.name) in (
     'nexgard spectra 1.35 - 3.5 kg', 'nexgard spectra 3.5 - 7.5kg', 'nexgard spectra 7.5-15 kg',
     'nexgard spectra 15-30kg', 'nexgard spectra 30-60', 'nextgard combo', 'simparica trio 5 - 10 kg',
     'moxicat spot on + dew', 'kitten revolution under 2.5 kg', 'adult revolution 2.5 - 7 kg',
     'revo plus over 8 kg', 'advocate up to 4 kg', 'meltra spot on up to 4 kg')
   and not exists (select 1 from public.vaccine_schedules s where s.catalog_item_id = c.id);

-- Which animal a price-list item is for: 'dog', 'cat', or null for both.
-- The vet's vaccine pickers only offer items for the patient's species.
alter table public.catalog_items
  add column species text check (species in ('dog', 'cat'));

update public.catalog_items set species = 'dog'
  where name in ('ANTIKYSTE CHIEN', 'DHPPIL', 'DHPPILR', 'DP', 'deworming dog');
update public.catalog_items set species = 'cat'
  where name in ('ANTIKYSTE CHAT', 'PCH', 'PCHR');

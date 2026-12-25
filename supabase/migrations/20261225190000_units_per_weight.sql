-- Items dosed by weight: one unit per kg_per_unit kg, rounded up to whole units (a 14 kg dog: 2 pills).
-- The vet's form fills the quantity to bill from the patient's weight; null means one unit at any weight.
alter table public.catalog_items
  add column kg_per_unit numeric(6, 2) check (kg_per_unit > 0);

update public.catalog_items set kg_per_unit = 10, unit = 'pill'
  where name = 'deworming dog pill' and type = 'medication';
update public.catalog_items set unit = 'pill'
  where name = 'deworming cat pill' and type = 'medication';

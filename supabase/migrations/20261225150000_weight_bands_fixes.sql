-- Corrections from the clinic to the weight bands added in 20261225140000_weight_priced_services:
-- euthanasia stays $75 for any dog over 20 kg (no 40 kg limit); neutering's top band starts at 20 kg.
update public.catalog_items
  set name = 'Euthanasia - dog over 20 kg', max_kg = null
  where name = 'Euthanasia - dog 20-40 kg' and type = 'service';

update public.catalog_items
  set name = 'Neutering - dog over 20 kg', min_kg = 20
  where name = 'Neutering - dog over 30 kg' and type = 'service';

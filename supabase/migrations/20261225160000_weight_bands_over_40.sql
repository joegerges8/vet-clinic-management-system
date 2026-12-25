-- Dogs over 40 kg pay the 40 kg price for shower and cut: the top band has no upper limit.
update public.catalog_items set name = 'Shower - dog over 39 kg', max_kg = null
  where name = 'Shower - dog 39-40 kg' and type = 'service';
update public.catalog_items set name = 'Cut - dog over 39 kg', max_kg = null
  where name = 'Cut - dog 39-40 kg' and type = 'service';

-- From the "Other" section of the clinic's price list.
insert into public.catalog_items (name, type, price, species)
values
  ('Meltra (dog)', 'medication', 3, 'dog'),
  ('Veko (cat)',   'medication', 2, 'cat')
on conflict (name, type) do nothing;

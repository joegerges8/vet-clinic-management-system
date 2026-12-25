-- Services priced by the animal's weight (neutering, spaying, scaling, shower, cut...).
-- Each weight band is its own price-list item, so bills, reports and costs work as for any item.
-- Items of one price_group are the bands of one service; the bill picks the band that fits the
-- patient's species and latest weight: weight > min_kg (when set) and weight <= max_kg (when set).
-- A band with neither bound is for every weight (e.g. "Neutering - cat").
alter table public.catalog_items
  add column price_group text check (price_group is null or length(trim(price_group)) between 1 and 60),
  add column min_kg numeric(6, 2) check (min_kg >= 0),
  add column max_kg numeric(6, 2) check (max_kg > 0),
  add constraint catalog_items_weight_band check (min_kg is null or max_kg is null or min_kg < max_kg),
  add constraint catalog_items_band_needs_group check (price_group is not null or (min_kg is null and max_kg is null));

create index catalog_items_price_group_idx on public.catalog_items (price_group) where price_group is not null;

-- -----------------------------------------------------------------------------
-- Shower and cut: already on the list from the old POS (codes 9/90, 20/200...). Tag them, clearer names.
-- -----------------------------------------------------------------------------
update public.catalog_items c set name = v.name, price_group = v.grp, species = v.species, min_kg = v.min_kg, max_kg = v.max_kg,
  price = coalesce(v.price, c.price)
from (values
  ('9',   'Shower - dog up to 9 kg',  'Shower', 'dog', null::numeric, 9::numeric,  null::numeric),
  ('20',  'Shower - dog 9-20 kg',     'Shower', 'dog', 9,  20, null),
  ('25',  'Shower - dog 20-25 kg',    'Shower', 'dog', 20, 25, null),
  ('30',  'Shower - dog 25-30 kg',    'Shower', 'dog', 25, 30, null),
  ('35',  'Shower - dog 30-35 kg',    'Shower', 'dog', 30, 35, null),
  ('39',  'Shower - dog 35-39 kg',    'Shower', 'dog', 35, 39, null),
  ('40',  'Shower - dog 39-40 kg',    'Shower', 'dog', 39, 40, null),
  ('5',   'Shower - cat',             'Shower', 'cat', null, null, null),
  ('90',  'Cut - dog up to 9 kg',     'Cut',    'dog', null, 9, null),
  ('200', 'Cut - dog 9-20 kg',        'Cut',    'dog', 9,  20, null),
  ('250', 'Cut - dog 20-25 kg',       'Cut',    'dog', 20, 25, null),
  ('300', 'Cut - dog 25-30 kg',       'Cut',    'dog', 25, 30, null),
  ('350', 'Cut - dog 30-35 kg',       'Cut',    'dog', 30, 35, null),
  ('390', 'Cut - dog 35-39 kg',       'Cut',    'dog', 35, 39, 32),   -- new price list: $32 (POS had $33)
  ('400', 'Cut - dog 39-40 kg',       'Cut',    'dog', 39, 40, null),
  ('50',  'Cut - cat',                'Cut',    'cat', null, null, null)
) as v (barcode, name, grp, species, min_kg, max_kg, price)
where c.barcode = v.barcode and c.type = 'service';

-- -----------------------------------------------------------------------------
-- New services priced by weight
-- -----------------------------------------------------------------------------
insert into public.catalog_items (name, type, price, price_group, species, min_kg, max_kg)
values
  ('Neutering - cat',                 'service',  80, 'Neutering', 'cat', null, null),
  ('Neutering - dog up to 10 kg',     'service', 130, 'Neutering', 'dog', null, 10),
  ('Neutering - dog 10-20 kg',        'service', 150, 'Neutering', 'dog', 10, 20),
  ('Neutering - dog over 30 kg',      'service', 180, 'Neutering', 'dog', 30, null),

  ('Spaying - cat',                   'service', 140, 'Spaying', 'cat', null, null),
  ('Spaying - dog up to 10 kg',       'service', 180, 'Spaying', 'dog', null, 10),
  ('Spaying - dog 10-20 kg',          'service', 230, 'Spaying', 'dog', 10, 20),
  ('Spaying - dog 20-30 kg',          'service', 250, 'Spaying', 'dog', 20, 30),
  ('Spaying - dog over 30 kg',        'service', 300, 'Spaying', 'dog', 30, null),

  ('Pyometra - cat',                  'service', 200, 'Pyometra', 'cat', null, null),
  ('Pyometra - dog up to 10 kg',      'service', 250, 'Pyometra', 'dog', null, 10),
  ('Pyometra - dog 10-20 kg',         'service', 300, 'Pyometra', 'dog', 10, 20),
  ('Pyometra - dog 20-30 kg',         'service', 350, 'Pyometra', 'dog', 20, 30),
  ('Pyometra - dog over 30 kg',       'service', 350, 'Pyometra', 'dog', 30, null),

  ('Euthanasia - cat',                'service',  55, 'Euthanasia', 'cat', null, null),
  ('Euthanasia - dog up to 10 kg',    'service',  55, 'Euthanasia', 'dog', null, 10),
  ('Euthanasia - dog 10-20 kg',       'service',  65, 'Euthanasia', 'dog', 10, 20),
  ('Euthanasia - dog 20-40 kg',       'service',  75, 'Euthanasia', 'dog', 20, 40),

  ('Dental scaling (detartrage) - cat',            'service',  65, 'Dental scaling', 'cat', null, null),
  ('Dental scaling (detartrage) - dog up to 10 kg', 'service', 65, 'Dental scaling', 'dog', null, 10),
  ('Dental scaling (detartrage) - dog 10-20 kg',   'service',  80, 'Dental scaling', 'dog', 10, 20),
  ('Dental scaling (detartrage) - dog 20-30 kg',   'service',  90, 'Dental scaling', 'dog', 20, 30),
  ('Dental scaling (detartrage) - dog over 30 kg', 'service', 110, 'Dental scaling', 'dog', 30, null),

  ('Parvo treatment - S (up to 10 kg)', 'service', 60, 'Parvo treatment', 'dog', null, 10),
  ('Parvo treatment - M (10-20 kg)',    'service', 70, 'Parvo treatment', 'dog', 10, 20),
  ('Parvo treatment - L (over 20 kg)',  'service', 80, 'Parvo treatment', 'dog', 20, null)
on conflict (name, type) do nothing;

-- -----------------------------------------------------------------------------
-- New services with one price (CBC, biochemistry and the vaccines are already on the list)
-- -----------------------------------------------------------------------------
insert into public.catalog_items (name, type, price, unit)
values
  ('X-ray',                             'service',  25, null),
  ('Additional X-ray',                  'service',  20, null),
  ('Ultrasound',                        'service',  35, null),
  ('Microchip',                         'service',  30, null),
  ('Boarding (cats / small dogs)',      'service',  10, 'day'),
  ('Travel paper',                      'service',  20, null),
  ('Simple tooth extraction',           'service',  15, 'tooth'),
  ('Surgical tooth extraction',         'service',  30, 'tooth'),
  ('Cryptorchid - inguinal (add-on)',   'service',  50, null),
  ('Cryptorchid - abdominal (add-on)',  'service',  80, null),
  ('Ear cytology',                      'service',  20, null),
  ('Skin cytology',                     'service',  25, null),
  ('FNA',                               'service',  55, null),
  ('Simple test',                       'service',  20, null),
  ('Triple test',                       'service',  30, null),
  ('PRP',                               'service',  40, null),
  ('Urinary catheter (with anesthesia)', 'service', 100, null),
  ('Oxygen (O2)',                       'service',  10, 'hour')
on conflict (name, type) do nothing;

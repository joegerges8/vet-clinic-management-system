-- Sample catalog so the screens have something to show in development.
-- Prices are placeholders: replace them with the clinic's real price list.

insert into catalog_items (name, type, price, unit, vaccine_valid_days) values
  ('Consultation',                 'service',    25.00, 'visit',   null),
  ('Follow-up consultation',       'service',    15.00, 'visit',   null),
  ('Grooming',                     'service',    30.00, 'session', null),
  ('Nail trim',                    'service',     8.00, 'session', null),
  ('Deworming',                    'service',    10.00, 'dose',    null),
  ('Rabies vaccine',               'vaccine',    20.00, 'dose',    365),
  ('DHPPi (dog combo) vaccine',    'vaccine',    25.00, 'dose',    365),
  ('Leptospirosis vaccine',        'vaccine',    18.00, 'dose',    365),
  ('Kennel cough vaccine',         'vaccine',    18.00, 'dose',    365),
  ('Feline trivalent vaccine',     'vaccine',    22.00, 'dose',    365),
  ('Feline leukemia (FeLV) vaccine','vaccine',   25.00, 'dose',    365),
  ('Amoxicillin-clavulanate 250mg','medication',  1.00, 'tablet',  null),
  ('Meloxicam oral suspension',    'medication', 12.00, 'bottle',  null),
  ('Flea and tick spot-on',        'product',    15.00, 'pipette', null),
  ('Dry food 2kg',                 'product',    18.00, 'bag',     null);

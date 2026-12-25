-- Clearer names for the deworming pills, each offered only for its animal.
-- Doses already given keep the name written on them.
update public.catalog_items set name = 'deworming cat pill', species = 'cat'
  where name = 'deworming' and type = 'medication';
update public.catalog_items set name = 'deworming dog pill', species = 'dog'
  where name = 'deworming dog' and type = 'medication';

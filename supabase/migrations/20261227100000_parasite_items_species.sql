-- Deworming, tick and flea items whose name says which animal they are for, but that were not
-- marked: the vet's form then leaves them out for the other animal.
update public.catalog_items set species = 'cat'
 where parasite_control and species is null
   and lower(name) in ('advanllent cat spot on', 'effipro cats', 'frontline cat spot on', 'nexguard combo cats',
                       'power 4 8 kg cats', 'power spot on cats up to 4', 'quicfip plus cats');
update public.catalog_items set species = 'dog'
 where parasite_control and species is null and lower(name) = 'dog flea comb';

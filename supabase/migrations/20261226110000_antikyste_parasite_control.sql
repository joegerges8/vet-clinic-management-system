-- The antikyste items (vaccine and medication, cat and dog) also belong in the
-- "Deworming, ticks & fleas" tab of the price list.
update public.catalog_items set parasite_control = true
 where lower(name) in ('antikyste chat', 'antikyste chien') and type in ('vaccine', 'medication');

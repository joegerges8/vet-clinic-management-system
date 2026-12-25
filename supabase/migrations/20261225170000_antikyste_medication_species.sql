-- The antikyste medications are for one animal, like the vaccines of the same name (chat = cat, chien = dog).
update public.catalog_items set species = 'cat' where name = 'antikyste chat' and type = 'medication';
update public.catalog_items set species = 'dog' where name = 'antikyste chien' and type = 'medication';

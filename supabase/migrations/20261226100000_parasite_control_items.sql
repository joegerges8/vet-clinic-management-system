-- Price list tab "Deworming, ticks & fleas": items are marked one by one, because brand names
-- (Nexgard, Frontline, Meltra...) do not say what they are for. Admins change the mark in the item form.
alter table public.catalog_items
  add column parasite_control boolean not null default false;

update public.catalog_items set parasite_control = true
 where (type = 'medication' and name in ('deworming cat pill', 'deworming dog pill', 'Meltra (dog)', 'Veko (cat)'))
    or (type = 'product' and (
         name ~* '^(nexgard|nexguard|nextgard|next guard|simparica|frontline|effipro|effitix|fiprodef|fiproguard|quicfip|meltra|advallant|advanllent|vitaminth)'
      or name ~* 'fipronex|flea'
      or name ~* '^power (ultra|spot on|21kg|4 8 kg)'
      or name in ('advocate', 'adult revo', 'kitten revo', 'revo plus', 'overline', '1 ampoule profelis')
    ));

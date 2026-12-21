-- Reception search: words may be typed in any order ("Haddad Rami" finds Rami Haddad).
-- Every word must appear in the owner's full name or in one of their pets' names.
-- Phone matching is unchanged: 3+ digits anywhere in the stored number.
create or replace function public.search_owners(q text)
returns setof owner_overview
language sql
stable
set search_path = public, extensions
as $$
  with words as (
    select w from regexp_split_to_table(trim(q), '\s+') as w where w <> ''
  )
  select oo.*
    from owner_overview oo
   where (
           exists (select 1 from words)
           and not exists (
             select 1 from words
              where oo.full_name not ilike '%' || words.w || '%'
                and not exists (select 1 from pets p
                                 where p.owner_id = oo.id
                                   and p.name ilike '%' || words.w || '%')
           )
         )
      or (length(regexp_replace(q, '\D', '', 'g')) >= 3
          and oo.phone like '%' || regexp_replace(q, '\D', '', 'g') || '%')
   order by extensions.similarity(oo.full_name, q) desc, oo.last_visit_at desc nulls last
   limit 20
$$;

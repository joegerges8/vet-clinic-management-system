-- Admin "Customers" reports: figures and chart data about customers, in one call.
-- Runs as the caller (RLS applies) and refuses anyone but an admin.
-- Dates are Beirut days; cancelled visits are not counted.
create function customer_report() returns jsonb
language plpgsql stable set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Beirut')::date;
  this_month date := date_trunc('month', today)::date;
  result jsonb;
begin
  if not has_role('admin') then
    raise exception 'Only admins can see the customer reports' using errcode = '42501';
  end if;

  with v as (
    select owner_id, (arrived_at at time zone 'Asia/Beirut')::date as d
      from visits where status <> 'cancelled'
  ),
  per_owner as (
    select owner_id, min(d) as first_d, max(d) as last_d, count(*) as visits,
           count(*) filter (where d > today - 365) as visits_12m
      from v group by owner_id
  ),
  alive_pets as (
    select owner_id, count(*) as n,
           count(*) filter (where species = 'dog') as dogs,
           count(*) filter (where species = 'cat') as cats
      from pets where deceased_at is null group by owner_id
  ),
  months as (
    select (this_month - make_interval(months => i))::date as m from generate_series(11, 0, -1) i
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object(
        'customers',      (select count(*) from owners),
        'active_12m',     (select count(*) from per_owner where last_d > today - 365),
        'new_this_month', (select count(*) from per_owner where first_d >= this_month),
        'lapsed',         (select count(*) from per_owner where last_d <= today - 365),
        'never_visited',  (select count(*) from owners o where not exists (select 1 from per_owner p where p.owner_id = o.id)),
        'whatsapp_on',    (select count(*) from owners where whatsapp_opt_in),
        'missing_phone',  (select count(*) from owners where phone = '0'),
        'avg_visits_12m', (select round(avg(visits_12m), 1) from per_owner where visits_12m > 0)
      )),
    'monthly', (select jsonb_agg(jsonb_build_object(
        'month', to_char(m, 'YYYY-MM'),
        'active', (select count(distinct owner_id) from v where d >= m and d < (m + interval '1 month')::date),
        'new',    (select count(*) from per_owner where first_d >= m and first_d < (m + interval '1 month')::date)
      ) order by m) from months),
    'yearly', (select jsonb_agg(jsonb_build_object('year', y, 'customers', c, 'visits', n) order by y) from (
        select extract(year from d)::int as y, count(distinct owner_id) as c, count(*) as n from v group by 1
      ) t),
    'species', (select jsonb_build_object('dog', coalesce(sum(dogs), 0), 'cat', coalesce(sum(cats), 0)) from alive_pets),
    'pets_per_customer', (select jsonb_build_object(
        '0',  (select count(*) from owners o where not exists (select 1 from alive_pets a where a.owner_id = o.id)),
        '1',  count(*) filter (where n = 1),
        '2',  count(*) filter (where n = 2),
        '3',  count(*) filter (where n = 3),
        '4+', count(*) filter (where n >= 4)
      ) from alive_pets),
    'frequency_12m', (select jsonb_build_object(
        '1',   count(*) filter (where visits_12m = 1),
        '2-3', count(*) filter (where visits_12m between 2 and 3),
        '4-5', count(*) filter (where visits_12m between 4 and 5),
        '6+',  count(*) filter (where visits_12m >= 6)
      ) from per_owner),
    'top_12m', (select coalesce(jsonb_agg(t order by t.visits desc, t.last_visit desc), '[]') from (
        select o.id, o.first_name || ' ' || o.last_name as name, o.phone, p.visits_12m as visits,
               coalesce(a.n, 0) as pets, p.last_d as last_visit
          from per_owner p join owners o on o.id = p.owner_id left join alive_pets a on a.owner_id = o.id
         where p.visits_12m > 0
         order by p.visits_12m desc, p.last_d desc limit 10
      ) t),
    'to_call_back', (select coalesce(jsonb_agg(t order by t.visits desc), '[]') from (
        select o.id, o.first_name || ' ' || o.last_name as name, o.phone, p.visits,
               coalesce(a.n, 0) as pets, p.last_d as last_visit
          from per_owner p join owners o on o.id = p.owner_id left join alive_pets a on a.owner_id = o.id
         where p.last_d <= today - 365 and p.last_d > today - 730 and coalesce(a.n, 0) > 0
         order by p.visits desc, p.last_d desc limit 10
      ) t),
    'to_call_back_count', (select count(*) from per_owner p join alive_pets a on a.owner_id = p.owner_id
                            where p.last_d <= today - 365 and p.last_d > today - 730)
  ) into result;

  return result;
end;
$$;

revoke execute on function customer_report() from public, anon;
grant execute on function customer_report() to authenticated, service_role;

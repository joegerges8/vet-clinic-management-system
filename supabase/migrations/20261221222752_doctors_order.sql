-- Order in which the doctors are shown (top bar, Start and Switch doctor buttons).
alter table public.doctors add column position integer not null default 100;
update public.doctors set position = 1 where name = 'Vera';
update public.doctors set position = 2 where name = 'Hayat';
update public.doctors set position = 3 where name = 'George';

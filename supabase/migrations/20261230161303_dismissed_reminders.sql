-- Reception can remove a pet from "Today's reminders". Only the list entry goes:
-- the vaccination record, its due date and the imported recall stay as they are.
create table public.dismissed_reminders (
  pet_id       uuid not null references public.pets (id) on delete cascade,
  due_date     date not null,
  dismissed_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (pet_id, due_date)
);
create index dismissed_reminders_by_idx on public.dismissed_reminders (dismissed_by);

alter table public.dismissed_reminders enable row level security;
create policy "staff read dismissed reminders" on public.dismissed_reminders for select to authenticated
  using ((select is_staff()));
create policy "reception dismiss reminders" on public.dismissed_reminders for insert to authenticated
  with check ((select has_role('reception', 'admin')));
create policy "reception restore reminders" on public.dismissed_reminders for delete to authenticated
  using ((select has_role('reception', 'admin')));
revoke all on public.dismissed_reminders from anon, authenticated;
grant select, insert, delete on public.dismissed_reminders to authenticated;
grant select, insert, update, delete on public.dismissed_reminders to service_role;

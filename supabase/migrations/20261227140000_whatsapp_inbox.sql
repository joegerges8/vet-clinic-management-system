-- Admin "WhatsApp messages" screen: what customers wrote to the reminders number.
--   * seen_at: when an admin marked the message as read (null = new)
--   * live: a new message shows on the admin pages without refreshing
alter table public.whatsapp_messages_in add column seen_at timestamptz;
create index whatsapp_messages_in_unseen_idx on public.whatsapp_messages_in (received_at desc) where seen_at is null;

-- Admins may only set seen_at; the message itself can't be changed.
create policy "admin marks whatsapp messages read" on public.whatsapp_messages_in
  for update to authenticated
  using ((select has_role('admin'))) with check ((select has_role('admin')));
grant update (seen_at) on public.whatsapp_messages_in to authenticated;

alter publication supabase_realtime add table public.whatsapp_messages_in;

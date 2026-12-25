-- Phase 7 (part): WhatsApp webhook.
-- Meta calls the Edge Function `whatsapp-webhook` when a customer writes to the reminders
-- number and when a message we sent is delivered, read or fails.
--   * every incoming message is kept here, with the customer it came from
--   * the sender answers automatically "this number only sends reminders" (to every
--     message; reactions and system notices excepted)
--   * each reminder records what happened to it on the customer's phone

create table public.whatsapp_messages_in (
  id              uuid primary key default gen_random_uuid(),
  wa_message_id   text not null unique,          -- Meta's id: the same message is never kept twice
  from_phone      text not null,                 -- E.164, e.g. +96171123456
  owner_id        uuid references public.owners (id) on delete set null,
  profile_name    text,                          -- the name on the customer's WhatsApp
  kind            text not null,                 -- text, image, audio, button, ...
  body            text,                          -- the text, or a caption
  received_at     timestamptz not null default now(),
  auto_replied_at timestamptz
);
create index whatsapp_messages_in_from_idx  on public.whatsapp_messages_in (from_phone, received_at desc);
create index whatsapp_messages_in_owner_idx on public.whatsapp_messages_in (owner_id);

alter table public.whatsapp_messages_in enable row level security;
create policy "staff read whatsapp messages" on public.whatsapp_messages_in
  for select to authenticated using ((select is_staff()));
grant select on public.whatsapp_messages_in to authenticated;
grant select, insert, update on public.whatsapp_messages_in to service_role;

-- What happened to a sent reminder: sent -> delivered -> read, or failed (with the reason in error).
alter table public.reminders
  add column delivery_status    text check (delivery_status in ('sent', 'delivered', 'read', 'failed')),
  add column delivery_status_at timestamptz;
create index reminders_wa_message_idx on public.reminders (wa_message_id) where wa_message_id is not null;

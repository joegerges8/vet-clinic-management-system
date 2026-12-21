-- The clinic sends WhatsApp reminders to every customer: consent is on by default.
-- The column stays so a customer who asks to stop can be switched off.
alter table public.owners alter column whatsapp_opt_in set default true;
update public.owners set whatsapp_opt_in = true where not whatsapp_opt_in;

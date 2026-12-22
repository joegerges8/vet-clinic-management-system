-- Customers imported from the old system without a usable phone number get phone '0'.
-- '0' means "number missing": the edit form rejects it, so staff must enter a real number
-- the next time they save the customer. These customers are created with WhatsApp off.
alter table public.owners drop constraint owners_phone_check;
alter table public.owners add constraint owners_phone_check
  check (phone = '0' or phone ~ '^\+[1-9][0-9]{6,14}$');

-- =============================================================================
-- API grants
-- This Supabase project does not grant table or function rights to the API
-- roles automatically: tables created in `public` are invisible to the app
-- until granted. Grants say WHICH tables a role may touch; the RLS policies in
-- the initial schema still decide WHICH ROWS and which staff role.
--
-- Rule for every future migration: a new table needs
--   1. enable row level security + policies, and
--   2. grants to `authenticated` (and `service_role` if Edge Functions use it).
-- =============================================================================

-- Nobody truncates through the API (TRUNCATE ignores RLS).
revoke truncate on all tables in schema public from anon, authenticated;

-- Logged-in staff: full CRUD on business tables, narrowed by RLS per role.
grant select, insert, update, delete on
  owners, pets, catalog_items, appointments, visits,
  consultations, vaccinations, prescriptions, invoice_items, payments
to authenticated;

-- Profiles are created by the auth trigger; admins update roles (RLS).
grant select, update on profiles to authenticated;

-- Written only by triggers and the reminder sender; staff only read.
grant select on reminders, audit_log to authenticated;

-- Views (security_invoker, so RLS on the underlying tables applies).
grant select on owner_overview, visit_balance to authenticated;

-- Functions used by the app, by RLS policies and by triggers that run as the user.
revoke execute on all functions in schema public from public, anon;
grant execute on function
  app_role(), has_role(text[]), is_staff(), search_owners(text)
to authenticated;

-- service_role (Edge Functions only, never in the browser or Vercel) bypasses RLS.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- anon (the public key without a login) gets nothing in public.

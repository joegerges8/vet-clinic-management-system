-- Live waiting board: broadcast changes to visits over Supabase Realtime.
-- Row Level Security still applies, so only logged-in staff receive them.
alter publication supabase_realtime add table public.visits;

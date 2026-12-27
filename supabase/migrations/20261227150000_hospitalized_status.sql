-- Hospitalization: a patient who stays at the clinic for treatment. The visit stays open for days, without
-- keeping its doctor busy: in_consultation -> hospitalized -> ready_for_payment -> closed (reception may also
-- close it straight from hospitalized). On its own: a new enum value cannot be used in the migration that adds it.
alter type public.visit_status add value if not exists 'hospitalized' after 'in_consultation';

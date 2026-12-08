-- Phase 1c.2: move public.profiles to shared.profiles.
--
-- Profiles is the canonical identity extension table (FKs to auth.users).
-- Inbound FKs (staff_profiles.id, consulting_sessions.consultant_id, etc.) are
-- automatically rewritten by Postgres during SET SCHEMA. RLS policies,
-- indexes, and triggers travel with the table.
--
-- The handle_new_user() trigger on auth.users INSERT writes to public.profiles;
-- after this migration that resolves to the compat view, whose underlying
-- INSERT routes into shared.profiles. Auto-updatable view, RLS enforced via
-- security_invoker.

ALTER TABLE public.profiles SET SCHEMA shared;

CREATE VIEW public.profiles
  WITH (security_invoker = true)
  AS SELECT * FROM shared.profiles;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles
  TO authenticated, anon, service_role;

COMMENT ON VIEW public.profiles IS
  'Compatibility view over shared.profiles. Drop once all call sites read from shared.';

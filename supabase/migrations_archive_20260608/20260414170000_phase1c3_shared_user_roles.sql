-- Phase 1c.3: move public.user_roles to shared.user_roles.
--
-- The helpers has_role(), is_internal_staff(), has_crm_access() read from
-- `public.user_roles` with `search_path = public`. After the move, that name
-- resolves to the compatibility view, which passes through to shared.user_roles.
-- Search_path on the helpers is updated to put shared first so that future
-- cleanup can drop the view without breaking them.
--
-- Note: public.user_roles is the Vanguard role table. maestro.user_roles is a
-- separate, independent table in the maestro schema and is untouched.

ALTER TABLE public.user_roles SET SCHEMA shared;

CREATE VIEW public.user_roles
  WITH (security_invoker = true)
  AS SELECT * FROM shared.user_roles;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles
  TO authenticated, anon, service_role;

-- Update helpers to prefer shared.user_roles. Bodies keep `public.user_roles`
-- references — with shared listed first in search_path, the view is still found
-- (it's in public), so the behavior is unchanged. Once we drop the compat view,
-- we'll also update the bodies to reference shared.user_roles directly.
ALTER FUNCTION public.has_role(uuid, public.app_role)
  SET search_path = shared, public, pg_temp;
ALTER FUNCTION public.is_internal_staff(uuid)
  SET search_path = shared, public, pg_temp;

COMMENT ON VIEW public.user_roles IS
  'Compatibility view over shared.user_roles. Drop once all call sites and helpers reference shared.';

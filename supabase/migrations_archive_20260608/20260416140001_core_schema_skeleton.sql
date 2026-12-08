-- Create the `core` product schema.
--
-- Core is a separate product from Vanguard (which still lives in `public`).
-- This migration only lays the foundation: empty schema + local entitlement
-- helper that wraps shared.has_product_access('core'). Core-specific tables
-- are added in follow-up migrations as the product is designed.
--
-- Mirrors the Maestro pattern documented in docs/architecture/database.md.

CREATE SCHEMA IF NOT EXISTS core;
GRANT USAGE ON SCHEMA core TO authenticated, anon, service_role;

-- Local entitlement wrapper — RLS policies in `core.*` should call this.
CREATE OR REPLACE FUNCTION core.has_access(_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = core, shared, public, pg_temp
AS $$
  SELECT shared.has_product_access(_user_id, 'core'::public.product_name);
$$;

-- Overload that implicitly uses the authenticated user.
CREATE OR REPLACE FUNCTION core.has_access()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = core, shared, public, pg_temp
AS $$
  SELECT core.has_access(auth.uid());
$$;

GRANT EXECUTE ON FUNCTION core.has_access(uuid) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION core.has_access()     TO authenticated, anon, service_role;

COMMENT ON SCHEMA core IS
  'Core product schema. Owns Core-specific tables and helpers. FKs may reference shared.* only.';

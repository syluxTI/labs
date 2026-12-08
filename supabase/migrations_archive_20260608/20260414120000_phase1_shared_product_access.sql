-- Phase 1a: introduce the `shared` schema and relocate product_access.
--
-- `shared` holds cross-product infrastructure (entitlement, identity, helpers) so that
-- each product schema (maestro, future product_x, eventually vanguard/crm) can reference
-- it without cross-product coupling. See docs/architecture/database.md.
--
-- This migration is reversible: the compatibility view in `public` keeps existing code
-- working. A later migration will drop the view once all call sites read from `shared`.

-- 1. Create the shared schema.
CREATE SCHEMA IF NOT EXISTS shared;
GRANT USAGE ON SCHEMA shared TO authenticated, anon, service_role;

-- 2. Move product_access (RLS policies, indexes, constraints travel with the table).
ALTER TABLE public.product_access SET SCHEMA shared;

-- 3. Compatibility view in public so `supabase.from('product_access')` keeps working.
--    security_invoker routes RLS enforcement to the underlying shared.product_access.
CREATE VIEW public.product_access
  WITH (security_invoker = true)
  AS SELECT * FROM shared.product_access;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_access
  TO authenticated, anon, service_role;

-- 4. Shared entitlement helper — prefer this over direct table reads in new code.
CREATE OR REPLACE FUNCTION shared.has_product_access(_user_id uuid, _product public.product_name)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM shared.product_access
    WHERE user_id = _user_id
      AND product = _product
      AND revoked_at IS NULL
  );
$$;

-- Overload that implicitly uses the authenticated user.
CREATE OR REPLACE FUNCTION shared.has_product_access(_product public.product_name)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT shared.has_product_access(auth.uid(), _product);
$$;

GRANT EXECUTE ON FUNCTION shared.has_product_access(uuid, public.product_name)
  TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION shared.has_product_access(public.product_name)
  TO authenticated, anon, service_role;

COMMENT ON SCHEMA shared IS
  'Cross-product infrastructure (entitlement, identity, shared helpers). See docs/architecture/database.md.';
COMMENT ON VIEW public.product_access IS
  'Compatibility view over shared.product_access. Drop once all call sites read from shared.';

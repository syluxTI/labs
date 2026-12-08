-- Phase 1b step 1: add a thin `public.get_my_products()` RPC that delegates to shared.
-- Frontend/edge functions call this instead of reading shared.product_access directly,
-- which keeps the shared schema private behind a documented API surface.

CREATE OR REPLACE FUNCTION public.get_my_products()
RETURNS SETOF public.product_name
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT product
  FROM shared.product_access
  WHERE user_id = auth.uid()
    AND revoked_at IS NULL;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_products() TO authenticated;

COMMENT ON FUNCTION public.get_my_products() IS
  'Returns the current user''s active product entitlements. Thin wrapper over shared.product_access.';

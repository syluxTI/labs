-- Fix orphan rows in shared.user_entitlements that have no matching
-- shared.product_access row.
--
-- Root cause: supabase/functions/create-user/index.ts wrote directly to
-- user_entitlements (and user_roles_v2). The reverse-mirror trigger from
-- user_roles_v2 → shared.user_roles exists, but the analogous reverse for
-- user_entitlements → product_access was intentionally skipped in Phase 4
-- ("Scope: roles only" — see 20260511180000_reverse_dual_write_v2_to_legacy.sql).
-- Effect: revoke_product_access silently no-ops because its UPDATE on
-- product_access (filtered by revoked_at IS NULL) matches zero rows, the
-- dual-write trigger never fires, and the admin /cadastros UI keeps showing
-- "Liberado" even though get_my_products() returns nothing for the user.
--
-- This migration does two things:
--   1. Backfill product_access from orphan user_entitlements rows so revoke
--      can actually fire the dual-write trigger and converge the two tables.
--   2. Make revoke_product_access defensive — also update user_entitlements
--      directly, so the UI converges even if a future drift recurs.
--
-- The companion code fix lands in supabase/functions/create-user/index.ts:
-- new users are written to product_access (canonical), and the forward
-- trigger mirrors to user_entitlements automatically.

-- =========================================================================
-- 1. Backfill product_access from orphan user_entitlements rows
-- =========================================================================

INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
SELECT
  ue.user_id,
  ue.product,
  ue.started_at,
  CASE WHEN ue.status = 'active' THEN NULL ELSE ue.updated_at END
FROM shared.user_entitlements ue
LEFT JOIN shared.product_access pa
  ON pa.user_id = ue.user_id AND pa.product = ue.product
WHERE pa.user_id IS NULL
ON CONFLICT (user_id, product) DO NOTHING;

-- =========================================================================
-- 2. revoke_product_access — also update user_entitlements directly
-- =========================================================================

CREATE OR REPLACE FUNCTION public.revoke_product_access(
  p_user_id uuid,
  p_product public.product_name
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, maestro, pg_temp
AS $$
DECLARE
  v_caller_role public.app_role;
BEGIN
  SELECT role INTO v_caller_role
    FROM shared.user_roles
   WHERE user_id = auth.uid()
   ORDER BY CASE role
              WHEN 'admin'    THEN 1
              WHEN 'director' THEN 2
              WHEN 'cs'       THEN 3
              ELSE 99
            END
   LIMIT 1;

  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'director', 'cs') THEN
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  -- Soft-revoke product_access (canonical source). The Phase 3 forward
  -- trigger dw_product_access_to_entitlements mirrors this to
  -- user_entitlements.
  UPDATE shared.product_access
     SET revoked_at = now()
   WHERE user_id  = p_user_id
     AND product  = p_product
     AND revoked_at IS NULL;

  -- Defensive: also revoke user_entitlements directly. In the happy path
  -- (post-backfill) this is a no-op because the forward trigger above
  -- already set status='revoked'. It only matters if a future drift recurs.
  UPDATE shared.user_entitlements
     SET status     = 'revoked',
         updated_at = now()
   WHERE user_id = p_user_id
     AND product = p_product
     AND status  = 'active';

  IF p_product = 'maestro' THEN
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');
  END IF;

  IF p_product = 'vanguard' THEN
    UPDATE public.companies c
       SET is_active = false
      FROM public.profiles p
     WHERE p.id         = p_user_id
       AND p.company_id = c.id
       AND c.is_active  = true;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.revoke_product_access(uuid, public.product_name)
  TO authenticated;

COMMENT ON FUNCTION public.revoke_product_access(uuid, public.product_name) IS
  'Revokes a product entitlement. Staff-only (admin/director/cs). Updates both shared.product_access (canonical) and shared.user_entitlements (defensive — covers historical orphans created before create-user was fixed). For Maestro, cancels live subscription. For Vanguard, flips companies.is_active back to false.';

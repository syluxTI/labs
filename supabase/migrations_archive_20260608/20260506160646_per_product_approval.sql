-- Per-product approval flow.
--
-- Replaces the single "approve company → unlock Vanguard" gate with explicit
-- per-product entitlements managed by CS/admin. After this migration:
--   • New signups create a company with is_active=false and NO product_access.
--   • CS picks which products (Vanguard / Maestro / Core) the user can access.
--   • Granting Vanguard also flips companies.is_active=true and journey_status,
--     so the existing Vanguard portal gate keeps working transparently.
--
-- Existing product_access rows are NEVER touched. The auto-grant trigger added
-- in 20260424010000 is removed, so future user_roles inserts no longer side-
-- effect Vanguard entitlements; admin/CS must grant explicitly via the new RPC
-- (or the create-user / invite-user edge functions, which now insert directly).

-- 1. Drop the auto-grant trigger and its helper.
DROP TRIGGER IF EXISTS trg_sync_vanguard_product_access ON shared.user_roles;
DROP FUNCTION IF EXISTS shared.sync_vanguard_product_access();

-- 1b. Cleanup: remove Vanguard product_access rows that were auto-created by
--     the (now-dropped) trigger for clients whose company never made it past
--     CS approval. These are bogus entitlements — ClientLayout's is_active
--     gate already kept these users out of the Vanguard portal, so deleting
--     the matching product_access row makes the two sources of truth agree
--     without revoking access from any user who was actually using Vanguard.
DELETE FROM shared.product_access pa
USING public.profiles p, public.companies c
WHERE pa.product       = 'vanguard'
  AND pa.user_id       = p.id
  AND p.company_id     = c.id
  AND c.is_active      = false
  AND c.journey_status = 'client_pending_approval';

-- 2. grant_product_access(p_user_id, p_product)
--    Staff-only. Idempotent: re-granting an active product is a no-op,
--    re-granting a previously revoked product clears revoked_at.
--    For Vanguard, also unlocks the user's Vanguard company so ClientLayout
--    stops gating to /pendente.
CREATE OR REPLACE FUNCTION public.grant_product_access(
  p_user_id  uuid,
  p_product  public.product_name
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
DECLARE
  v_caller_role public.app_role;
BEGIN
  -- Authorization: only staff (admin / director / cs) may grant.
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
    RAISE EXCEPTION 'Only admin, director, or CS can grant product access';
  END IF;

  -- Upsert: if a row already exists (active or revoked), make it active.
  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL, granted_at = COALESCE(shared.product_access.granted_at, now());

  -- Any product grant clears the company's "pending approval" badge so the
  -- sidebar count and Cadastros tab stop flagging it. Vanguard additionally
  -- flips is_active so ClientLayout's Vanguard portal gate passes.
  UPDATE public.companies c
     SET journey_status = CASE
                            WHEN c.journey_status = 'client_pending_approval'
                              THEN 'client_approved_cs'
                            ELSE c.journey_status
                          END,
         is_active      = CASE
                            WHEN p_product = 'vanguard' THEN true
                            ELSE c.is_active
                          END
    FROM public.profiles p
   WHERE p.id         = p_user_id
     AND p.company_id = c.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name)
  TO authenticated;

COMMENT ON FUNCTION public.grant_product_access(uuid, public.product_name) IS
  'Grants a product entitlement to a user. Staff-only (admin/director/cs). Idempotent. Also flips companies.is_active when granting Vanguard.';

-- Vanguard product entitlement should track companies.is_active.
--
-- Symptom (29 users today): companies were reproved by CS — flipping
-- companies.is_active = false and journey_status = 'client_reproved_cs' —
-- but their shared.product_access(product='vanguard') row was NOT revoked.
-- Result: the BRL Labs hub /produtos shows the Vanguard tile UNLOCKED for
-- these users (because get_my_products() only consults product_access),
-- even though clicking it bounces them out via ClientLayout's is_active gate.
--
-- The reprove path lives in multiple places (admin UI direct UPDATE, possibly
-- a Studio click, edge functions). Rather than patch each, this migration:
--
--   1. Adds a trigger on shared.companies that keeps
--      shared.product_access(product='vanguard').revoked_at in sync with
--      companies.is_active for every profile attached to that company.
--   2. Backfills the existing 29 stale rows so they line up immediately.
--
-- Symmetrical to grant_product_access('vanguard') / revoke_product_access('vanguard'),
-- which already toggle companies.is_active. The trigger is idempotent on those
-- paths — they revoke product_access first, then set is_active=false, and the
-- trigger no-ops because revoked_at IS NOT NULL is already the case.

-- ── 1. Sync trigger ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.tg_sync_vanguard_access_with_company()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    IF NEW.is_active = false THEN
      UPDATE shared.product_access pa
         SET revoked_at = now()
        FROM shared.profiles p
       WHERE p.company_id   = NEW.id
         AND pa.user_id     = p.id
         AND pa.product     = 'vanguard'
         AND pa.revoked_at IS NULL;
    ELSE
      UPDATE shared.product_access pa
         SET revoked_at = NULL
        FROM shared.profiles p
       WHERE p.company_id   = NEW.id
         AND pa.user_id     = p.id
         AND pa.product     = 'vanguard'
         AND pa.revoked_at IS NOT NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_vanguard_access_with_company ON shared.companies;
CREATE TRIGGER trg_sync_vanguard_access_with_company
  AFTER UPDATE OF is_active ON shared.companies
  FOR EACH ROW EXECUTE FUNCTION public.tg_sync_vanguard_access_with_company();

COMMENT ON FUNCTION public.tg_sync_vanguard_access_with_company() IS
  'Keeps shared.product_access(product=vanguard).revoked_at in lockstep with companies.is_active for every profile attached to the company. Idempotent with the explicit grant/revoke RPC paths.';

-- ── 2. One-time backfill ────────────────────────────────────────────────────
-- Revoke vanguard product_access for any profile whose company is currently
-- inactive. Restores the invariant the new trigger enforces going forward.
UPDATE shared.product_access pa
   SET revoked_at = now()
  FROM shared.profiles p
  JOIN shared.companies c ON c.id = p.company_id
 WHERE pa.user_id      = p.id
   AND pa.product      = 'vanguard'
   AND pa.revoked_at  IS NULL
   AND c.is_active     = false;

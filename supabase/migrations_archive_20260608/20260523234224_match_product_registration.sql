-- ============================================================================
-- Match: register as a first-class product in the entitlement system.
-- ============================================================================
--
-- Runs after:
--   20260523234222_match_schema_promotion.sql  (schema + tables in place)
--   20260523234223_match_enum_value.sql        ('match' added to product_name)
--
-- Three things happen here:
--   1. Seed a plan row in shared.product_plans (Match has a single tier).
--   2. Teach shared.dw_product_access_to_entitlements about 'match' (its plan
--      resolution is a hardcoded CASE that must know every product).
--   3. Backfill shared.product_access for every user whose company already has
--      a match.profiles row. The dw trigger then mirrors to user_entitlements.
--
-- public.get_my_products() needs NO update: it already returns
-- `SELECT product FROM shared.product_access WHERE user_id = auth.uid()`,
-- which picks up 'match' rows automatically once they exist.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Plan catalog row
-- ---------------------------------------------------------------------------

INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete)
VALUES ('match:standard', 'match', 'Match Standard', 'standard', NULL, true)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Teach the dual-write trigger about 'match'
--    The function has a hardcoded CASE mapping product → plan_id. Without
--    'match' it would resolve to NULL and the INSERT into user_entitlements
--    would fail (plan_id is NOT NULL).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.dw_product_access_to_entitlements()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $function$
DECLARE
  v_plan_id text;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    v_plan_id := CASE NEW.product::text
      WHEN 'vanguard' THEN 'vanguard:standard'
      WHEN 'core'     THEN 'core:standard'
      WHEN 'maestro'  THEN 'maestro:pro'
      WHEN 'match'    THEN 'match:standard'
    END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (NEW.user_id, NEW.product, v_plan_id,
      CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
      COALESCE(NEW.granted_at, now()))
    ON CONFLICT (user_id, product) DO UPDATE
      SET status = CASE WHEN EXCLUDED.status = 'active' THEN 'active' ELSE shared.user_entitlements.status END,
          updated_at = now();
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.user_entitlements
       SET status = CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
           updated_at = now()
     WHERE user_id = NEW.user_id AND product = NEW.product;
    IF NOT FOUND THEN
      INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
      VALUES (NEW.user_id, NEW.product, v_plan_id,
        CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
        COALESCE(NEW.granted_at, now()))
      ON CONFLICT (user_id, product) DO NOTHING;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements WHERE user_id = OLD.user_id AND product = OLD.product;
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Backfill shared.product_access for users whose company already has a
--    Match profile. Match access is gated per-company, so every member of a
--    company that owns a match.profiles row gets the entitlement.
-- ---------------------------------------------------------------------------

INSERT INTO shared.product_access (user_id, product, granted_at)
SELECT DISTINCT pr.id, 'match'::public.product_name, now()
  FROM public.profiles pr
  JOIN match.profiles mp ON mp.company_id = pr.company_id
 WHERE pr.company_id IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM shared.product_access existing
      WHERE existing.user_id = pr.id
        AND existing.product = 'match'::public.product_name
   );

COMMIT;

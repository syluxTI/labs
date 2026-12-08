-- shared.dw_product_access_to_entitlements: add the atlas branch.
--
-- Mirror-write trigger from shared.product_access → shared.user_entitlements.
-- The original CASE handled only vanguard/core/maestro/match; for product='atlas'
-- v_plan_id stayed NULL, the mirror INSERT failed user_entitlements.plan_id NOT
-- NULL, and every atlas grant write blew up. atlas-claim-event surfaced this as
-- "Erro ao conceder acesso ao Atlas." (500). atlas-enroll swallowed the same
-- error as "non-fatal", so freshly-enrolled atlas users had a product_access
-- row but no user_entitlements row — silently locked out at warehouse level.
--
-- Plan id 'atlas:standard' already exists in shared.product_plans; we just had
-- to reference it.

CREATE OR REPLACE FUNCTION shared.dw_product_access_to_entitlements()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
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
      WHEN 'atlas'    THEN 'atlas:standard'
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

-- Backfill: any atlas users who got a product_access row created while the
-- trigger was broken won't have the matching user_entitlements row. Catch them
-- up so SelectProduct's access checks resolve correctly for them too.
INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
SELECT pa.user_id, pa.product, 'atlas:standard',
       CASE WHEN pa.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
       COALESCE(pa.granted_at, now())
FROM shared.product_access pa
LEFT JOIN shared.user_entitlements ue
  ON ue.user_id = pa.user_id AND ue.product = pa.product
WHERE pa.product = 'atlas'
  AND ue.user_id IS NULL
ON CONFLICT (user_id, product) DO NOTHING;

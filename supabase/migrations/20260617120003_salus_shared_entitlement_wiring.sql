-- Wire the new `salus` product into the shared entitlement plumbing.
--
-- 1. shared.dw_product_access_to_entitlements() maps shared.product_access rows
--    to shared.user_entitlements and resolves plan_id from a hardcoded CASE.
--    Without a 'salus' branch it would write a NULL plan_id, which violates the
--    NOT NULL / FK on shared.user_entitlements.plan_id. We re-create it verbatim
--    with one added branch (atlas:standard -> salus:standard parity).
-- 2. shared.user_entitlements.plan_id FKs shared.product_plans(id), so the
--    'salus:standard' plan row must exist before any salus product_access insert.
--
-- Runs after the enum migration so 'salus'::product_name is valid here.

CREATE OR REPLACE FUNCTION "shared"."dw_product_access_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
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
      WHEN 'salus'    THEN 'salus:standard'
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
$$;

-- Plan row required by the FK above (mirrors atlas:standard).
INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete, is_active)
VALUES ('salus:standard', 'salus', 'Salus Standard', 'standard', NULL, true, true)
ON CONFLICT (id) DO NOTHING;

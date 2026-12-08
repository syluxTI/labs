-- Phase 3: rewrite has_role / is_internal_staff to delegate to v2, and mirror
-- writes against shared.product_access into shared.user_entitlements so v2
-- stays current with legacy grant flows.
--
-- The original plan called for converting product_access into a derived VIEW
-- in this phase. We deferred that to Phase 6 because four sizeable grant
-- functions (per_product_approval, grant_revoke_with_maestro_plan,
-- fix_maestro_grant_traps, grant_seed_and_event_to_paid — ~650 lines total)
-- do `INSERT INTO product_access ... ON CONFLICT (user_id, product) DO
-- UPDATE`. Postgres requires a real unique constraint for ON CONFLICT, which
-- views cannot have, so the view conversion forces rewriting all four
-- functions in the same migration. To keep Phase 3 reviewable, we leave
-- product_access as a table and use AFTER triggers to keep v2 in sync.
--
-- After this phase:
--   - product_access remains a table (read path unchanged for all callers).
--   - Every write to product_access also creates/updates the matching
--     user_entitlements row (via AFTER triggers). v2 sees grants made
--     through the legacy path.
--   - is_internal_staff and has_role wrap the v2 helpers. All 124 existing
--     call sites in policies and edge functions keep working with no change.
--   - Read policies are added to user_entitlements + company_entitlements so
--     non-staff users can see their own entitlements (preparation for Phase 6
--     view conversion).

-- ===========================================================================
-- 1. AFTER triggers on product_access → user_entitlements mirror
-- ===========================================================================

CREATE OR REPLACE FUNCTION shared.dw_product_access_to_entitlements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
DECLARE
  v_plan_id text;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    v_plan_id := CASE NEW.product::text
      WHEN 'vanguard' THEN 'vanguard:standard'
      WHEN 'core'     THEN 'core:standard'
      WHEN 'maestro'  THEN 'maestro:pro'
    END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (
      NEW.user_id, NEW.product, v_plan_id,
      CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
      COALESCE(NEW.granted_at, now())
    )
    ON CONFLICT (user_id, product) DO UPDATE
      SET status = CASE WHEN EXCLUDED.status = 'active' THEN 'active'
                        ELSE shared.user_entitlements.status END,
          updated_at = now();
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.user_entitlements
       SET status = CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
           updated_at = now()
     WHERE user_id = NEW.user_id AND product = NEW.product;
    -- If no row exists yet (legacy code created product_access without an
    -- entitlement before Phase 3 backfill caught it), insert.
    IF NOT FOUND THEN
      INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
      VALUES (
        NEW.user_id, NEW.product, v_plan_id,
        CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
        COALESCE(NEW.granted_at, now())
      )
      ON CONFLICT (user_id, product) DO NOTHING;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements
      WHERE user_id = OLD.user_id AND product = OLD.product;
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_product_access_to_entitlements
AFTER INSERT OR UPDATE OR DELETE ON shared.product_access
FOR EACH ROW EXECUTE FUNCTION shared.dw_product_access_to_entitlements();

-- One-shot defensive backfill: populate user_entitlements from any existing
-- product_access row not yet covered by Phase 2 backfills.
INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
SELECT
  pa.user_id, pa.product,
  CASE pa.product::text
    WHEN 'vanguard' THEN 'vanguard:standard'
    WHEN 'core'     THEN 'core:standard'
    WHEN 'maestro'  THEN 'maestro:pro'
  END,
  CASE WHEN pa.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
  pa.granted_at
FROM shared.product_access pa
ON CONFLICT (user_id, product) DO NOTHING;

-- ===========================================================================
-- 2. Helper rewrites — same signatures, v2-backed bodies
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.is_internal_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT shared.is_staff_v2(_user_id);
$$;

-- has_role: legacy callers pass app_role values that may include the dropped
-- enum values (director/manager/commercial/marketing/financial). Map director
-- to admin (decision #10); the others have no v2 equivalent and return false.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 v2
    WHERE v2.user_id = _user_id
      AND v2.role = (CASE _role::text
        WHEN 'admin'      THEN 'admin'::shared.app_role_v2
        WHEN 'director'   THEN 'admin'::shared.app_role_v2
        WHEN 'consultant' THEN 'consultant'::shared.app_role_v2
        WHEN 'cs'         THEN 'cs'::shared.app_role_v2
        WHEN 'client'     THEN 'client'::shared.app_role_v2
        ELSE NULL
      END)
  );
$$;

-- ===========================================================================
-- 3. Read policies on entitlement tables (preparation for Phase 6 view cutover)
-- ===========================================================================

CREATE POLICY "company_entitlements: members can read own company"
  ON shared.company_entitlements FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM shared.company_members cm
    WHERE cm.company_id = shared.company_entitlements.company_id
      AND cm.product = shared.company_entitlements.product
      AND cm.user_id = auth.uid()
  ));

CREATE POLICY "user_entitlements: maestro admins manage maestro"
  ON shared.user_entitlements FOR ALL
  USING (product = 'maestro' AND maestro.is_admin())
  WITH CHECK (product = 'maestro' AND maestro.is_admin());

CREATE POLICY "user_entitlements: cs and consultants read all"
  ON shared.user_entitlements FOR SELECT
  USING (
    public.has_role(auth.uid(), 'cs'::public.app_role)
    OR public.has_role(auth.uid(), 'consultant'::public.app_role)
  );

CREATE POLICY "company_entitlements: cs and consultants read all"
  ON shared.company_entitlements FOR SELECT
  USING (
    public.has_role(auth.uid(), 'cs'::public.app_role)
    OR public.has_role(auth.uid(), 'consultant'::public.app_role)
  );

-- Two fixes for the "Maestro grant succeeds but user can't enter" trap:
--
-- 1. Provision maestro.ensure_user_role() — already authored as
--    20260424000000_maestro_ensure_user_role.sql but never pushed to prod due
--    to migration-history mismatch with this branch. The function self-heals
--    a user trapped with shared.product_access(maestro) but no
--    maestro.user_roles row. The included backfill unblocks any user
--    currently in that state.
--
-- 2. Update public.grant_product_access so Maestro grants also insert into
--    maestro.user_roles directly. Defense-in-depth: even if the frontend
--    self-heal RPC silently fails (or is removed later), the user gets a
--    role at grant time and can enter the portal immediately.

-- ── 1. ensure_user_role + backfill ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION maestro.ensure_user_role()
RETURNS maestro.app_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, shared, public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role    maestro.app_role;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT role INTO v_role
  FROM maestro.user_roles
  WHERE user_id = v_user_id
  LIMIT 1;
  IF v_role IS NOT NULL THEN
    RETURN v_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'maestro'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO maestro.user_roles (user_id, role)
  VALUES (v_user_id, 'student')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING role INTO v_role;

  IF v_role IS NULL THEN
    SELECT role INTO v_role
    FROM maestro.user_roles
    WHERE user_id = v_user_id
    LIMIT 1;
  END IF;

  RETURN v_role;
END;
$$;

REVOKE ALL ON FUNCTION maestro.ensure_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maestro.ensure_user_role() TO authenticated;

COMMENT ON FUNCTION maestro.ensure_user_role() IS
  'Returns the caller''s maestro.user_roles.role, creating a default ''student'' row if the caller has an active shared.product_access entry for product=''maestro'' but no user_roles row yet.';

-- One-time backfill: any user with active maestro product_access but no
-- user_roles row gets a default 'student' role. Existing roles are untouched.
INSERT INTO maestro.user_roles (user_id, role)
SELECT pa.user_id, 'student'::maestro.app_role
FROM shared.product_access pa
LEFT JOIN maestro.user_roles ur ON ur.user_id = pa.user_id
WHERE pa.product   = 'maestro'
  AND pa.revoked_at IS NULL
  AND ur.user_id IS NULL
ON CONFLICT (user_id) DO NOTHING;

-- ── 2. grant_product_access — also provision maestro.user_roles ──────────────
CREATE OR REPLACE FUNCTION public.grant_product_access(
  p_user_id   uuid,
  p_product   public.product_name,
  p_plan_code text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, maestro, pg_temp
AS $$
DECLARE
  v_caller_role public.app_role;
  v_plan_id     uuid;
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
    RAISE EXCEPTION 'Only admin, director, or CS can grant product access';
  END IF;

  IF p_product = 'maestro' THEN
    IF p_plan_code IS NULL OR p_plan_code NOT IN ('pro', 'business') THEN
      RAISE EXCEPTION 'Maestro grants require plan_code in (pro, business); got %', p_plan_code;
    END IF;

    SELECT id INTO v_plan_id FROM maestro.plans WHERE code = p_plan_code AND is_active;
    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Maestro plan % not found or inactive', p_plan_code;
    END IF;

    -- Cohort marker.
    INSERT INTO maestro.paid_subscriptions (user_id, granted_by)
    VALUES (p_user_id, auth.uid())
    ON CONFLICT (user_id) DO NOTHING;

    -- Cancel any existing live subscription, then insert the new one.
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');

    INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
    VALUES (p_user_id, v_plan_id, 'active', auth.uid());

    -- Provision a maestro.user_roles row directly so the user is not trapped
    -- waiting on a frontend self-heal call. ON CONFLICT preserves any
    -- existing role (e.g. an admin who is being granted a paid subscription).
    INSERT INTO maestro.user_roles (user_id, role)
    VALUES (p_user_id, 'student')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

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

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name, text)
  TO authenticated;

COMMENT ON FUNCTION public.grant_product_access(uuid, public.product_name, text) IS
  'Grants a product entitlement. Staff-only. For Maestro, requires plan_code in (pro, business) and provisions paid_subscriptions + subscription + maestro.user_roles. Idempotent.';

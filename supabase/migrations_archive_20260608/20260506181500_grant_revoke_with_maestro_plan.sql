-- Per-product approval: add Maestro plan picking to grant + introduce revoke.
--
-- For Maestro specifically, granting a user requires picking a plan (`pro` or
-- `business` — enterprise is consulting-only and isn't offered through the CS
-- approval screen). The grant RPC now accepts an optional plan code; when the
-- product is Maestro, plan is required and the function provisions both the
-- paid-cohort marker (maestro.paid_subscriptions) and the live subscription
-- row (maestro.subscriptions) atomically.
--
-- Revoke is the inverse: clears product_access, cancels any live Maestro
-- subscription, and for Vanguard flips the company back to is_active=false so
-- ClientLayout's portal gate kicks the user out. journey_status is preserved
-- so re-granting later resumes the user's state instead of restarting it.

-- 1. grant_product_access — replace previous 2-arg signature.
DROP FUNCTION IF EXISTS public.grant_product_access(uuid, public.product_name);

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
  -- Authorization: only staff (admin / director / cs).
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

  -- Maestro requires a plan; only pro/business are offered to CS (enterprise
  -- is the consulting tier, granted separately).
  IF p_product = 'maestro' THEN
    IF p_plan_code IS NULL OR p_plan_code NOT IN ('pro', 'business') THEN
      RAISE EXCEPTION 'Maestro grants require plan_code in (pro, business); got %', p_plan_code;
    END IF;

    SELECT id INTO v_plan_id FROM maestro.plans WHERE code = p_plan_code AND is_active;
    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Maestro plan % not found or inactive', p_plan_code;
    END IF;

    -- Cohort marker — keeps event-only and paid users distinguishable, and
    -- everything else in maestro_paid_plans FKs into this row.
    INSERT INTO maestro.paid_subscriptions (user_id, granted_by)
    VALUES (p_user_id, auth.uid())
    ON CONFLICT (user_id) DO NOTHING;

    -- One live subscription per user (enforced by the partial unique index).
    -- Cancel any current active/past_due row, then insert the new one.
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');

    INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
    VALUES (p_user_id, v_plan_id, 'active', auth.uid());
  END IF;

  -- Entitlement row (idempotent — re-grant un-revokes an existing row).
  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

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

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name, text)
  TO authenticated;

COMMENT ON FUNCTION public.grant_product_access(uuid, public.product_name, text) IS
  'Grants a product entitlement. Staff-only. For Maestro, requires plan_code in (pro, business) and provisions paid_subscriptions cohort + active subscription. Idempotent.';

-- 2. revoke_product_access — inverse operation.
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

  -- Soft-revoke the entitlement.
  UPDATE shared.product_access
     SET revoked_at = now()
   WHERE user_id  = p_user_id
     AND product  = p_product
     AND revoked_at IS NULL;

  -- Maestro: cancel the live subscription. Keep paid_subscriptions cohort row
  -- so re-granting later restores history without orphaning prior businesses.
  IF p_product = 'maestro' THEN
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');
  END IF;

  -- Vanguard: kick the user out of the portal. journey_status is preserved
  -- so re-granting later resumes the existing journey instead of restarting.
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
  'Revokes a product entitlement. Staff-only. For Maestro, cancels the live subscription. For Vanguard, flips companies.is_active back to false (journey_status preserved).';

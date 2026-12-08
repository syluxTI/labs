-- Re-point maestro.tg_enforce_business_limit to read v2 entitlements.
--
-- Before: trigger reads maestro.subscriptions/maestro.plans to determine
--   whether a user has a live Maestro plan and their business_limit.
-- After: trigger reads shared.user_entitlements/shared.product_plans.
--
-- Same business behavior:
--   - Pro     → 1 business
--   - Business → 2 businesses
--   - Enterprise → unlimited (NULL)
--   - Event   → 1 (matches paid:pro; event users don't reach this trigger
--                  in practice because the "Meus negócios" UI is paid-only).
--
-- Preserves the legacy error message format so callers see no UX difference.
-- Required before maestro.subscriptions / maestro.plans can be retired.

CREATE OR REPLACE FUNCTION maestro.tg_enforce_business_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
DECLARE
  v_plan_id TEXT;
  v_max     INT;
  v_count   INT;
  v_user_id UUID;
BEGIN
  v_user_id := COALESCE(NEW.user_id, auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for business insert (user_id and auth.uid() both null)'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  -- Prefer non-event plans when both somehow coexist (XOR trigger should
  -- prevent it today, but be defensive).
  SELECT ue.plan_id, pp.business_limit
    INTO v_plan_id, v_max
    FROM shared.user_entitlements ue
    JOIN shared.product_plans pp ON pp.id = ue.plan_id
   WHERE ue.user_id = v_user_id
     AND ue.product = 'maestro'
     AND ue.status IN ('active', 'trialing')
   ORDER BY (ue.plan_id = 'maestro:event') ASC
   LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count
      FROM maestro.businesses
     WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % negócios (atual: %)',
        v_plan_id, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

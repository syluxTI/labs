-- Fix two related "user_id is NULL" failures on first business / first
-- product creation:
--
-- 1. The frontend hooks build the INSERT payload with `user_id: user.id`,
--    but on rare occasions (auth race, undefined user) the value is
--    `undefined` and the helper that strips undefined keys removes it.
--    PostgREST then sends an INSERT without user_id and the trigger sees
--    NEW.user_id = NULL. Adding a column DEFAULT of auth.uid() restores
--    the right value when the column is omitted from the statement.
--
-- 2. BEFORE INSERT triggers fire alphabetically by trigger name, so on
--    `maestro.products` the enforce_product_limit trigger fires *before*
--    products_sync_user_id, meaning the limit check sees NEW.user_id =
--    NULL even though the sync trigger would have populated it. Update
--    the enforce functions to derive a fallback user_id (and stamp it
--    onto NEW) so order doesn't matter.

-- ── 1. Column defaults ──────────────────────────────────────────────────────
ALTER TABLE maestro.businesses
  ALTER COLUMN user_id SET DEFAULT auth.uid();

ALTER TABLE maestro.products
  ALTER COLUMN user_id SET DEFAULT auth.uid();

-- ── 2. Resilient enforce triggers ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION maestro.tg_enforce_business_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = maestro, public, pg_temp AS $$
DECLARE
  v_plan_code TEXT;
  v_max       INT;
  v_count     INT;
  v_user_id   UUID;
BEGIN
  v_user_id := COALESCE(NEW.user_id, auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for business insert (user_id and auth.uid() both null)'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  SELECT pl.code, pl.max_businesses
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = v_user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.businesses WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % negócios (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION maestro.tg_enforce_product_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = maestro, public, pg_temp AS $$
DECLARE
  v_plan_code TEXT;
  v_max       INT;
  v_count     INT;
  v_user_id   UUID;
BEGIN
  v_user_id := COALESCE(
    NEW.user_id,
    (SELECT user_id FROM maestro.businesses WHERE id = NEW.business_id),
    auth.uid()
  );
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for product insert'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  SELECT pl.code, pl.max_products
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = v_user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.products WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % produtos (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

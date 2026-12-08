-- Maestro paid plans: subscription tiers + multi-business / multi-product for paid users.
--
-- Adds a Maestro-internal plan/subscription model. Paid users are admin-granted (no payment
-- gateway yet). Each paid user gets one live subscription, which dictates how many
-- businesses (their own companies) and products (their own offerings) they may register.
--
-- Tiers:
--   pro         — 1 business,  2 products
--   business    — 2 businesses, 4 products
--   enterprise  — consulting tier; no enforced limits (max_* = NULL)
--
-- Event users are unaffected — they keep using the single-value company_name /
-- main_product columns on the shared maestro.business_profiles table. The new
-- tables are paid-only: businesses, products, and subscriptions all FK into
-- maestro.paid_subscriptions (the cohort marker), so an event-only user cannot
-- accidentally acquire a subscription or extra businesses.

-- ── 1. Plans catalog ─────────────────────────────────────────────────────────
CREATE TABLE maestro.plans (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  description     TEXT,
  max_businesses  INT,
  max_products    INT,
  price_cents     INT,
  is_consulting   BOOLEAN NOT NULL DEFAULT false,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  display_order   INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE maestro.plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read active plans"
  ON maestro.plans FOR SELECT
  USING (is_active OR maestro.is_admin());

CREATE POLICY "Admins manage plans"
  ON maestro.plans FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

INSERT INTO maestro.plans (code, name, description, max_businesses, max_products, is_consulting, display_order)
VALUES
  ('pro',        'Pro',        '1 negócio, até 2 produtos.',   1,    2,    false, 10),
  ('business',   'Business',   '2 negócios, até 4 produtos.',  2,    4,    false, 20),
  ('enterprise', 'Enterprise', 'Consultoria dedicada.',        NULL, NULL, true,  30);

-- ── 2. Generic touch trigger ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION maestro.tg_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_plans_touch_updated_at
  BEFORE UPDATE ON maestro.plans
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_touch_updated_at();

-- ── 3. Subscription lifecycle ────────────────────────────────────────────────
CREATE TYPE maestro.subscription_status AS ENUM (
  'active',
  'past_due',
  'cancelled',
  'expired'
);

CREATE TABLE maestro.subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES maestro.paid_subscriptions(user_id) ON DELETE CASCADE,
  plan_id               UUID NOT NULL REFERENCES maestro.plans(id) ON DELETE RESTRICT,
  status                maestro.subscription_status NOT NULL DEFAULT 'active',
  started_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  current_period_start  TIMESTAMPTZ NOT NULL DEFAULT now(),
  current_period_end    TIMESTAMPTZ,
  cancelled_at          TIMESTAMPTZ,
  granted_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_maestro_subscriptions_user_id ON maestro.subscriptions(user_id);
CREATE INDEX idx_maestro_subscriptions_plan_id ON maestro.subscriptions(plan_id);

-- One live (active or past_due) subscription per user. History rows allowed.
CREATE UNIQUE INDEX idx_maestro_subscriptions_one_live_per_user
  ON maestro.subscriptions(user_id)
  WHERE status IN ('active', 'past_due');

ALTER TABLE maestro.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own subscription"
  ON maestro.subscriptions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins read all subscriptions"
  ON maestro.subscriptions FOR SELECT
  USING (maestro.is_admin());

CREATE POLICY "Admins manage subscriptions"
  ON maestro.subscriptions FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

CREATE TRIGGER trg_subscriptions_touch_updated_at
  BEFORE UPDATE ON maestro.subscriptions
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_touch_updated_at();

-- ── 4. Businesses (multi-row per paid user) ─────────────────────────────────
CREATE TABLE maestro.businesses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES maestro.paid_subscriptions(user_id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  is_primary   BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_maestro_businesses_user_id ON maestro.businesses(user_id);
CREATE UNIQUE INDEX idx_maestro_businesses_one_primary_per_user
  ON maestro.businesses(user_id) WHERE is_primary;

ALTER TABLE maestro.businesses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users CRUD own businesses"
  ON maestro.businesses FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins manage all businesses"
  ON maestro.businesses FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

CREATE TRIGGER trg_businesses_touch_updated_at
  BEFORE UPDATE ON maestro.businesses
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_touch_updated_at();

-- ── 5. Products (multi-row per business; user_id denormalized for RLS) ──────
CREATE TABLE maestro.products (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  UUID NOT NULL REFERENCES maestro.businesses(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES maestro.paid_subscriptions(user_id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  is_primary   BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_maestro_products_business_id ON maestro.products(business_id);
CREATE INDEX idx_maestro_products_user_id ON maestro.products(user_id);
CREATE UNIQUE INDEX idx_maestro_products_one_primary_per_business
  ON maestro.products(business_id) WHERE is_primary;

ALTER TABLE maestro.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users CRUD own products"
  ON maestro.products FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins manage all products"
  ON maestro.products FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

CREATE TRIGGER trg_products_touch_updated_at
  BEFORE UPDATE ON maestro.products
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_touch_updated_at();

-- products.user_id is always derived from businesses.user_id; this also blocks
-- moving a product to a business owned by another user.
CREATE OR REPLACE FUNCTION maestro.tg_products_sync_user_id()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = maestro, public, pg_temp AS $$
DECLARE
  v_owner UUID;
BEGIN
  SELECT user_id INTO v_owner FROM maestro.businesses WHERE id = NEW.business_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Business % not found', NEW.business_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.user_id IS NOT NULL AND OLD.user_id <> v_owner THEN
    RAISE EXCEPTION 'Cannot move product to a business owned by another user'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.user_id := v_owner;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_sync_user_id
  BEFORE INSERT OR UPDATE OF business_id ON maestro.products
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_products_sync_user_id();

-- ── 6. Plan-limit enforcement ────────────────────────────────────────────────
-- Looks up the user's live subscription and rejects the insert if the plan's
-- limit is set and the count would exceed it. NULL limit (Enterprise) means
-- no enforcement. Missing subscription → reject (paid users without a live
-- subscription cannot register businesses/products).

CREATE OR REPLACE FUNCTION maestro.tg_enforce_business_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = maestro, public, pg_temp AS $$
DECLARE
  v_plan_code  TEXT;
  v_max        INT;
  v_count      INT;
BEGIN
  SELECT pl.code, pl.max_businesses
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = NEW.user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', NEW.user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.businesses WHERE user_id = NEW.user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % negócios (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_business_limit
  BEFORE INSERT ON maestro.businesses
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_enforce_business_limit();

CREATE OR REPLACE FUNCTION maestro.tg_enforce_product_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = maestro, public, pg_temp AS $$
DECLARE
  v_plan_code  TEXT;
  v_max        INT;
  v_count      INT;
BEGIN
  SELECT pl.code, pl.max_products
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = NEW.user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', NEW.user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.products WHERE user_id = NEW.user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % produtos (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_product_limit
  BEFORE INSERT ON maestro.products
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_enforce_product_limit();

-- ── 7. Backfill existing paid users ─────────────────────────────────────────
-- Each existing maestro.paid_subscriptions cohort row gets a Pro subscription
-- (admin can upgrade later), a primary business carried over from
-- business_profiles.company_name, and a primary product carried over from
-- business_profiles.main_product when non-empty.

INSERT INTO maestro.subscriptions (user_id, plan_id, status, started_at, granted_by, notes)
SELECT
  ps.user_id,
  (SELECT id FROM maestro.plans WHERE code = 'pro'),
  'active'::maestro.subscription_status,
  COALESCE(ps.granted_at, now()),
  ps.granted_by,
  'Backfilled from maestro.paid_subscriptions (default Pro plan).'
FROM maestro.paid_subscriptions ps
WHERE NOT EXISTS (
  SELECT 1 FROM maestro.subscriptions s WHERE s.user_id = ps.user_id
);

INSERT INTO maestro.businesses (user_id, name, is_primary, created_at)
SELECT
  ps.user_id,
  COALESCE(NULLIF(trim(bp.company_name), ''), 'Meu Negócio'),
  true,
  COALESCE(bp.created_at, now())
FROM maestro.paid_subscriptions ps
JOIN maestro.business_profiles bp ON bp.user_id = ps.user_id
WHERE NOT EXISTS (
  SELECT 1 FROM maestro.businesses b WHERE b.user_id = ps.user_id
);

INSERT INTO maestro.products (business_id, user_id, name, is_primary, created_at)
SELECT
  b.id,
  ps.user_id,
  bp.main_product,
  true,
  COALESCE(bp.created_at, now())
FROM maestro.paid_subscriptions ps
JOIN maestro.business_profiles bp ON bp.user_id = ps.user_id
JOIN maestro.businesses b ON b.user_id = ps.user_id AND b.is_primary
WHERE COALESCE(NULLIF(trim(bp.main_product), ''), '') <> ''
  AND NOT EXISTS (
    SELECT 1 FROM maestro.products p WHERE p.user_id = ps.user_id
  );

-- ── 8. Comments ─────────────────────────────────────────────────────────────
COMMENT ON TABLE maestro.plans IS
  'Maestro subscription plan catalog. NULL max_businesses / max_products = unenforced (Enterprise / consulting tier).';
COMMENT ON TABLE maestro.subscriptions IS
  'Maestro subscription lifecycle. One live (active|past_due) row per user enforced by partial unique index.';
COMMENT ON TABLE maestro.businesses IS
  'Multi-business per paid Maestro user. Per-user count limited by the user''s live subscription plan.max_businesses.';
COMMENT ON TABLE maestro.products IS
  'Products offered under a maestro.businesses row. user_id denormalized from businesses.user_id (kept in sync by trigger).';

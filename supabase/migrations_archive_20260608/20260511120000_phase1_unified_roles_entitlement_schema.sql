-- Phase 1: unified roles + entitlement schema (additive, non-destructive).
--
-- Creates the v2 shape that replaces today's split between shared.user_roles
-- (Vanguard + global staff) and maestro.user_roles. Tables are created empty;
-- backfill happens in Phase 2. Helpers return false until then.
--
-- Reuses the existing public.product_name enum (vanguard | maestro | core).
-- Introduces a simplified shared.app_role_v2 enum (admin | consultant | cs |
-- client) — the dead values (director/manager/commercial/marketing/financial,
-- plus maestro's student) collapse during the Phase 2 backfill.
--
-- Nothing in this migration changes runtime behavior. Verified the only live
-- non-canonical role in production is one `director` row, which Phase 2 maps
-- to `admin`.

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------

CREATE TYPE shared.app_role_v2 AS ENUM ('admin', 'consultant', 'cs', 'client');

COMMENT ON TYPE shared.app_role_v2 IS
  'Unified per-product role vocabulary across Vanguard, Maestro, Core.';

-- ---------------------------------------------------------------------------
-- 2. user_roles_v2 — product-scoped roles, single source of truth
-- ---------------------------------------------------------------------------

CREATE TABLE shared.user_roles_v2 (
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product    public.product_name NOT NULL,
  role       shared.app_role_v2 NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product, role)
);

CREATE INDEX user_roles_v2_user_product_idx
  ON shared.user_roles_v2 (user_id, product);

ALTER TABLE shared.user_roles_v2 ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE shared.user_roles_v2 IS
  'Product-scoped role assignments. Replaces shared.user_roles + maestro.user_roles.';

-- ---------------------------------------------------------------------------
-- 3. product_plans — entitlement catalog
-- ---------------------------------------------------------------------------

CREATE TABLE shared.product_plans (
  id                    TEXT PRIMARY KEY,
  product               public.product_name NOT NULL,
  name                  TEXT NOT NULL,
  tier                  TEXT,
  business_limit        INTEGER,            -- NULL = unlimited (Maestro Enterprise)
  allow_business_delete BOOLEAN NOT NULL DEFAULT true,
  is_active             BOOLEAN NOT NULL DEFAULT true,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE shared.product_plans ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE shared.product_plans IS
  'Plan catalog. Slug IDs (e.g. maestro:pro) make backfill / seed predictable.';

INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete) VALUES
  ('vanguard:standard',  'vanguard', 'Vanguard Standard',  'standard',   NULL, true),
  ('core:standard',      'core',     'Core Standard',      'standard',   NULL, true),
  ('maestro:event',      'maestro',  'Maestro Event',      'event',      1,    false),
  ('maestro:pro',        'maestro',  'Maestro Pro',        'pro',        1,    true),
  ('maestro:business',   'maestro',  'Maestro Business',   'business',   2,    true),
  ('maestro:enterprise', 'maestro',  'Maestro Enterprise', 'enterprise', NULL, true);

-- ---------------------------------------------------------------------------
-- 4. company_entitlements — Vanguard + Core (company is tenant)
-- ---------------------------------------------------------------------------

CREATE TABLE shared.company_entitlements (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  product     public.product_name NOT NULL,
  plan_id     TEXT NOT NULL REFERENCES shared.product_plans(id),
  status      TEXT NOT NULL DEFAULT 'active'
              CHECK (status IN ('active', 'trialing', 'expired', 'revoked')),
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, product)
);

CREATE INDEX company_entitlements_active_idx
  ON shared.company_entitlements (company_id, product)
  WHERE status = 'active';

ALTER TABLE shared.company_entitlements ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 5. user_entitlements — Maestro (user is tenant)
-- ---------------------------------------------------------------------------

CREATE TABLE shared.user_entitlements (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product     public.product_name NOT NULL,
  plan_id     TEXT NOT NULL REFERENCES shared.product_plans(id),
  status      TEXT NOT NULL DEFAULT 'active'
              CHECK (status IN ('active', 'trialing', 'expired', 'revoked')),
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product)
);

CREATE INDEX user_entitlements_active_idx
  ON shared.user_entitlements (user_id, product, status)
  WHERE status = 'active';

ALTER TABLE shared.user_entitlements ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 6. company_members — unified membership for Vanguard + Core
-- ---------------------------------------------------------------------------

CREATE TABLE shared.company_members (
  company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product    public.product_name NOT NULL,
  metadata   JSONB NOT NULL DEFAULT '{}'::jsonb,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, user_id, product)
);

CREATE INDEX company_members_user_product_idx
  ON shared.company_members (user_id, product);

ALTER TABLE shared.company_members ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE shared.company_members IS
  'Replaces public.company_team_members + core.engagement_participants + profiles.company_id.';

-- ---------------------------------------------------------------------------
-- 7. Helpers (SECURITY DEFINER STABLE — bypass RLS, deterministic per call)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.has_role_v2(
  _user_id uuid,
  _product public.product_name,
  _role    shared.app_role_v2
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = _user_id AND product = _product AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION shared.has_any_role_v2(
  _user_id uuid,
  _product public.product_name,
  _roles   shared.app_role_v2[]
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = _user_id AND product = _product AND role = ANY(_roles)
  );
$$;

CREATE OR REPLACE FUNCTION shared.is_staff_v2(_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = _user_id AND role <> 'client'
  );
$$;

CREATE OR REPLACE FUNCTION shared.has_active_entitlement(
  _user_id uuid,
  _product public.product_name
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM shared.user_entitlements
      WHERE user_id = _user_id AND product = _product AND status = 'active'
    )
    OR EXISTS (
      SELECT 1
      FROM shared.company_members cm
      JOIN shared.company_entitlements ce
        ON ce.company_id = cm.company_id AND ce.product = cm.product
      WHERE cm.user_id = _user_id AND cm.product = _product AND ce.status = 'active'
    );
$$;

GRANT EXECUTE ON FUNCTION shared.has_role_v2(uuid, public.product_name, shared.app_role_v2)
  TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION shared.has_any_role_v2(uuid, public.product_name, shared.app_role_v2[])
  TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION shared.is_staff_v2(uuid)
  TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION shared.has_active_entitlement(uuid, public.product_name)
  TO authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- 8. Initial RLS policies (minimal — full rewrite happens in Phase 4)
-- ---------------------------------------------------------------------------

-- product_plans: anyone authenticated can read the catalog
CREATE POLICY "product_plans: read for all authenticated"
  ON shared.product_plans FOR SELECT TO authenticated USING (true);

CREATE POLICY "product_plans: staff manage"
  ON shared.product_plans FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- user_roles_v2: own rows readable; staff manage
CREATE POLICY "user_roles_v2: read own"
  ON shared.user_roles_v2 FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "user_roles_v2: staff manage"
  ON shared.user_roles_v2 FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- company_entitlements + user_entitlements + company_members: staff manage
CREATE POLICY "company_entitlements: staff manage"
  ON shared.company_entitlements FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "user_entitlements: read own"
  ON shared.user_entitlements FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "user_entitlements: staff manage"
  ON shared.user_entitlements FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "company_members: read own"
  ON shared.company_members FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "company_members: staff manage"
  ON shared.company_members FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- ---------------------------------------------------------------------------
-- 9. Grants
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE
  ON shared.user_roles_v2, shared.product_plans,
     shared.company_entitlements, shared.user_entitlements,
     shared.company_members
  TO authenticated, service_role;

GRANT SELECT ON shared.product_plans TO anon;

-- Phase 2: backfill v2 tables from existing sources, then install one-way
-- (old → new) dual-write triggers so legacy writes keep v2 in sync.
--
-- After this migration:
--   - shared.user_roles_v2 mirrors shared.user_roles + maestro.user_roles +
--     core.engagement_participants. Maestro admins additionally appear as
--     Vanguard admins (decision #9).
--   - shared.user_entitlements mirrors maestro.paid_subscriptions (with plan
--     resolved via maestro.subscriptions/maestro.plans) and event_enrollments.
--   - shared.company_entitlements mirrors shared.companies (vanguard:standard)
--     and core.engagements (core:standard).
--   - shared.company_members mirrors profiles.company_id (Vanguard clients),
--     company_team_members (Vanguard staff), and engagement_participants
--     (Core leaders, with pilar/cargo in metadata).
--
-- Old tables remain the source of truth this phase. Reverse triggers
-- (v2 → old) come in Phase 5, after Phase 4 RLS rewrites.

-- ===========================================================================
-- 0. Mapping helpers (idempotent, IMMUTABLE so they're inlinable)
-- ===========================================================================

CREATE OR REPLACE FUNCTION shared.map_legacy_vanguard_role(_role text)
RETURNS shared.app_role_v2
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE _role
    WHEN 'admin'      THEN 'admin'::shared.app_role_v2
    WHEN 'director'   THEN 'admin'::shared.app_role_v2  -- collapse per decision #10
    WHEN 'consultant' THEN 'consultant'::shared.app_role_v2
    WHEN 'cs'         THEN 'cs'::shared.app_role_v2
    WHEN 'client'     THEN 'client'::shared.app_role_v2
    ELSE NULL                                            -- manager/commercial/marketing/financial: drop
  END;
$$;

CREATE OR REPLACE FUNCTION shared.map_legacy_maestro_role(_role text)
RETURNS shared.app_role_v2
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE _role
    WHEN 'admin'   THEN 'admin'::shared.app_role_v2
    WHEN 'student' THEN 'client'::shared.app_role_v2
    ELSE NULL
  END;
$$;

-- ===========================================================================
-- 1. BACKFILL — user_roles_v2
-- ===========================================================================

-- 1a. Vanguard
INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
SELECT user_id, 'vanguard'::public.product_name,
       shared.map_legacy_vanguard_role(role::text), created_at
FROM shared.user_roles
WHERE shared.map_legacy_vanguard_role(role::text) IS NOT NULL
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 1b. Maestro
INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
SELECT user_id, 'maestro'::public.product_name,
       shared.map_legacy_maestro_role(role::text), created_at
FROM maestro.user_roles
WHERE shared.map_legacy_maestro_role(role::text) IS NOT NULL
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 1c. Maestro admins → Vanguard admins (decision #9)
INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
SELECT user_id, 'vanguard'::public.product_name, 'admin'::shared.app_role_v2, created_at
FROM maestro.user_roles
WHERE role::text = 'admin'
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 1d. Core engagement participants → core clients (per design memo: leaders are
--     client-side people, not internal staff)
INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
SELECT DISTINCT user_id, 'core'::public.product_name, 'client'::shared.app_role_v2, added_at
FROM core.engagement_participants
WHERE active = true
ON CONFLICT (user_id, product, role) DO NOTHING;

-- ===========================================================================
-- 2. BACKFILL — entitlements
-- ===========================================================================

-- 2a. Vanguard companies → company_entitlements
INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
SELECT id, 'vanguard'::public.product_name, 'vanguard:standard',
       CASE WHEN is_active THEN 'active' ELSE 'expired' END,
       created_at
FROM shared.companies
ON CONFLICT (company_id, product) DO NOTHING;

-- 2b. Core engagements → company_entitlements
INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
SELECT company_id, 'core'::public.product_name, 'core:standard', 'active', created_at
FROM core.engagements
ON CONFLICT (company_id, product) DO NOTHING;

-- 2c. Maestro paid_subscriptions → user_entitlements (resolve plan via subscriptions)
INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at, expires_at)
SELECT
  ps.user_id,
  'maestro'::public.product_name,
  COALESCE('maestro:' || mp.code, 'maestro:pro'),
  CASE COALESCE(ms.status::text, 'active')
    WHEN 'active'    THEN 'active'
    WHEN 'past_due'  THEN 'active'    -- still entitled, just behind on payment
    WHEN 'cancelled' THEN 'revoked'
    WHEN 'expired'   THEN 'expired'
    ELSE 'active'
  END,
  ps.granted_at,
  ms.current_period_end
FROM maestro.paid_subscriptions ps
LEFT JOIN LATERAL (
  SELECT s.* FROM maestro.subscriptions s
  WHERE s.user_id = ps.user_id
  ORDER BY (s.status IN ('active','past_due')) DESC, s.started_at DESC
  LIMIT 1
) ms ON true
LEFT JOIN maestro.plans mp ON mp.id = ms.plan_id
ON CONFLICT (user_id, product) DO NOTHING;

-- 2d. Maestro event_enrollments → user_entitlements
INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
SELECT user_id, 'maestro'::public.product_name, 'maestro:event', 'active', enrolled_at
FROM maestro.event_enrollments
ON CONFLICT (user_id, product) DO NOTHING;

-- ===========================================================================
-- 3. BACKFILL — company_members
-- ===========================================================================

-- 3a. Vanguard clients via profiles.company_id
INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
SELECT company_id, id, 'vanguard'::public.product_name, '{}'::jsonb, created_at
FROM shared.profiles
WHERE company_id IS NOT NULL
ON CONFLICT (company_id, user_id, product) DO NOTHING;

-- 3b. Vanguard staff via company_team_members
INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
SELECT company_id, user_id, 'vanguard'::public.product_name,
       jsonb_build_object('legacy_role', role, 'is_primary', is_primary),
       assigned_at
FROM public.company_team_members
ON CONFLICT (company_id, user_id, product) DO NOTHING;

-- 3c. Core leaders via engagement_participants
INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
SELECT e.company_id, ep.user_id, 'core'::public.product_name,
       jsonb_build_object(
         'pilar_responsavel', ep.pilar_responsavel,
         'cargo',             ep.cargo,
         'engagement_id',     ep.engagement_id,
         'active',            ep.active
       ),
       ep.added_at
FROM core.engagement_participants ep
JOIN core.engagements e ON e.id = ep.engagement_id
ON CONFLICT (company_id, user_id, product) DO NOTHING;

-- ===========================================================================
-- 4. DUAL-WRITE TRIGGERS — old → new
-- ===========================================================================
-- Each trigger function mirrors INSERT/UPDATE/DELETE on the legacy source
-- into v2. Old shape stays the source of truth this phase. RLS rewrites
-- in Phase 4 will keep using legacy helpers (shimmed in Phase 3) so writes
-- via either shape stay consistent.

-- 4a. shared.user_roles → shared.user_roles_v2
CREATE OR REPLACE FUNCTION shared.dw_shared_user_roles_to_v2()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
DECLARE
  v_new_role shared.app_role_v2;
  v_old_role shared.app_role_v2;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    v_new_role := shared.map_legacy_vanguard_role(NEW.role::text);
  END IF;
  IF TG_OP IN ('UPDATE','DELETE') THEN
    v_old_role := shared.map_legacy_vanguard_role(OLD.role::text);
  END IF;

  IF TG_OP = 'INSERT' AND v_new_role IS NOT NULL THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
    VALUES (NEW.user_id, 'vanguard', v_new_role, NEW.created_at)
    ON CONFLICT DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF v_old_role IS DISTINCT FROM v_new_role THEN
      IF v_old_role IS NOT NULL THEN
        DELETE FROM shared.user_roles_v2
          WHERE user_id = OLD.user_id AND product = 'vanguard' AND role = v_old_role;
      END IF;
      IF v_new_role IS NOT NULL THEN
        INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
        VALUES (NEW.user_id, 'vanguard', v_new_role, NEW.created_at)
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF v_old_role IS NOT NULL THEN
      DELETE FROM shared.user_roles_v2
        WHERE user_id = OLD.user_id AND product = 'vanguard' AND role = v_old_role;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER dw_user_roles_to_v2
AFTER INSERT OR UPDATE OR DELETE ON shared.user_roles
FOR EACH ROW EXECUTE FUNCTION shared.dw_shared_user_roles_to_v2();

-- 4b. maestro.user_roles → shared.user_roles_v2 (with admin → also vanguard admin)
CREATE OR REPLACE FUNCTION shared.dw_maestro_user_roles_to_v2()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
DECLARE
  v_new_role shared.app_role_v2;
  v_old_role shared.app_role_v2;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    v_new_role := shared.map_legacy_maestro_role(NEW.role::text);
  END IF;
  IF TG_OP IN ('UPDATE','DELETE') THEN
    v_old_role := shared.map_legacy_maestro_role(OLD.role::text);
  END IF;

  IF TG_OP = 'INSERT' AND v_new_role IS NOT NULL THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
    VALUES (NEW.user_id, 'maestro', v_new_role, NEW.created_at)
    ON CONFLICT DO NOTHING;
    -- Decision #9: maestro admin also becomes vanguard admin
    IF v_new_role = 'admin' THEN
      INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
      VALUES (NEW.user_id, 'vanguard', 'admin', NEW.created_at)
      ON CONFLICT DO NOTHING;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF v_old_role IS DISTINCT FROM v_new_role THEN
      IF v_old_role IS NOT NULL THEN
        DELETE FROM shared.user_roles_v2
          WHERE user_id = OLD.user_id AND product = 'maestro' AND role = v_old_role;
      END IF;
      IF v_new_role IS NOT NULL THEN
        INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
        VALUES (NEW.user_id, 'maestro', v_new_role, NEW.created_at)
        ON CONFLICT DO NOTHING;
        IF v_new_role = 'admin' THEN
          INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
          VALUES (NEW.user_id, 'vanguard', 'admin', NEW.created_at)
          ON CONFLICT DO NOTHING;
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF v_old_role IS NOT NULL THEN
      DELETE FROM shared.user_roles_v2
        WHERE user_id = OLD.user_id AND product = 'maestro' AND role = v_old_role;
      -- Intentionally do NOT delete the cross-granted vanguard admin row.
      -- It may have been independently authorized; admin must remove explicitly.
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER dw_maestro_user_roles_to_v2
AFTER INSERT OR UPDATE OR DELETE ON maestro.user_roles
FOR EACH ROW EXECUTE FUNCTION shared.dw_maestro_user_roles_to_v2();

-- 4c. shared.companies → shared.company_entitlements (vanguard tier follows is_active)
CREATE OR REPLACE FUNCTION shared.dw_companies_to_entitlements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
    VALUES (NEW.id, 'vanguard', 'vanguard:standard',
            CASE WHEN NEW.is_active THEN 'active' ELSE 'expired' END,
            NEW.created_at)
    ON CONFLICT (company_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' AND NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    UPDATE shared.company_entitlements
       SET status = CASE WHEN NEW.is_active THEN 'active' ELSE 'expired' END,
           updated_at = now()
     WHERE company_id = NEW.id AND product = 'vanguard';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_entitlements
      WHERE company_id = OLD.id AND product = 'vanguard';
    RETURN OLD;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER dw_companies_to_entitlements
AFTER INSERT OR UPDATE OF is_active OR DELETE ON shared.companies
FOR EACH ROW EXECUTE FUNCTION shared.dw_companies_to_entitlements();

-- 4d. core.engagements → shared.company_entitlements
CREATE OR REPLACE FUNCTION shared.dw_core_engagements_to_entitlements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, core, public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
    VALUES (NEW.company_id, 'core', 'core:standard', 'active', NEW.created_at)
    ON CONFLICT (company_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_entitlements
      WHERE company_id = OLD.company_id AND product = 'core';
    RETURN OLD;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER dw_core_engagements_to_entitlements
AFTER INSERT OR DELETE ON core.engagements
FOR EACH ROW EXECUTE FUNCTION shared.dw_core_engagements_to_entitlements();

-- 4e. maestro.paid_subscriptions → shared.user_entitlements
CREATE OR REPLACE FUNCTION shared.dw_paid_subscriptions_to_entitlements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
DECLARE
  v_plan_id text;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    SELECT 'maestro:' || mp.code
      INTO v_plan_id
    FROM maestro.subscriptions s
    JOIN maestro.plans mp ON mp.id = s.plan_id
    WHERE s.user_id = NEW.user_id
      AND s.status IN ('active','past_due')
    ORDER BY s.started_at DESC LIMIT 1;
    v_plan_id := COALESCE(v_plan_id, 'maestro:pro');
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (NEW.user_id, 'maestro', v_plan_id, 'active', NEW.granted_at)
    ON CONFLICT (user_id, product) DO UPDATE
      SET plan_id = EXCLUDED.plan_id, status = 'active', updated_at = now();
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements
      WHERE user_id = OLD.user_id AND product = 'maestro';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_paid_subscriptions_to_entitlements
AFTER INSERT OR DELETE ON maestro.paid_subscriptions
FOR EACH ROW EXECUTE FUNCTION shared.dw_paid_subscriptions_to_entitlements();

-- maestro.subscriptions plan changes also re-sync the plan_id on the entitlement
CREATE OR REPLACE FUNCTION shared.dw_maestro_subscriptions_to_entitlements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
DECLARE
  v_plan_code text;
  v_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- Recompute from any remaining subscription
    SELECT mp.code,
           CASE s.status::text
             WHEN 'active' THEN 'active' WHEN 'past_due' THEN 'active'
             WHEN 'cancelled' THEN 'revoked' WHEN 'expired' THEN 'expired'
             ELSE 'active' END
      INTO v_plan_code, v_status
    FROM maestro.subscriptions s
    JOIN maestro.plans mp ON mp.id = s.plan_id
    WHERE s.user_id = OLD.user_id AND s.id <> OLD.id
    ORDER BY (s.status IN ('active','past_due')) DESC, s.started_at DESC LIMIT 1;
    IF v_plan_code IS NOT NULL THEN
      UPDATE shared.user_entitlements
         SET plan_id = 'maestro:' || v_plan_code, status = v_status, updated_at = now()
       WHERE user_id = OLD.user_id AND product = 'maestro';
    END IF;
    RETURN OLD;
  END IF;

  -- INSERT or UPDATE: take this row if it's the live one
  IF NEW.status IN ('active','past_due') THEN
    SELECT mp.code INTO v_plan_code FROM maestro.plans mp WHERE mp.id = NEW.plan_id;
    UPDATE shared.user_entitlements
       SET plan_id = 'maestro:' || v_plan_code,
           status  = CASE NEW.status::text WHEN 'past_due' THEN 'active' ELSE 'active' END,
           updated_at = now()
     WHERE user_id = NEW.user_id AND product = 'maestro';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_maestro_subscriptions_to_entitlements
AFTER INSERT OR UPDATE OR DELETE ON maestro.subscriptions
FOR EACH ROW EXECUTE FUNCTION shared.dw_maestro_subscriptions_to_entitlements();

-- 4f. maestro.event_enrollments → shared.user_entitlements (event plan)
CREATE OR REPLACE FUNCTION shared.dw_event_enrollments_to_entitlements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (NEW.user_id, 'maestro', 'maestro:event', 'active', NEW.enrolled_at)
    ON CONFLICT (user_id, product) DO UPDATE
      SET plan_id = 'maestro:event', status = 'active', updated_at = now()
      WHERE shared.user_entitlements.plan_id = 'maestro:event'  -- don't downgrade a paid user
         OR shared.user_entitlements.status <> 'active';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements
      WHERE user_id = OLD.user_id AND product = 'maestro' AND plan_id = 'maestro:event';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_event_enrollments_to_entitlements
AFTER INSERT OR DELETE ON maestro.event_enrollments
FOR EACH ROW EXECUTE FUNCTION shared.dw_event_enrollments_to_entitlements();

-- 4g. public.company_team_members → shared.company_members
CREATE OR REPLACE FUNCTION shared.dw_company_team_members_to_members()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
    VALUES (NEW.company_id, NEW.user_id, 'vanguard',
            jsonb_build_object('legacy_role', NEW.role, 'is_primary', NEW.is_primary),
            NEW.assigned_at)
    ON CONFLICT (company_id, user_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.company_members
       SET metadata = jsonb_build_object('legacy_role', NEW.role, 'is_primary', NEW.is_primary)
     WHERE company_id = NEW.company_id AND user_id = NEW.user_id AND product = 'vanguard';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_members
      WHERE company_id = OLD.company_id AND user_id = OLD.user_id AND product = 'vanguard';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_company_team_members_to_members
AFTER INSERT OR UPDATE OR DELETE ON public.company_team_members
FOR EACH ROW EXECUTE FUNCTION shared.dw_company_team_members_to_members();

-- 4h. core.engagement_participants → shared.company_members
CREATE OR REPLACE FUNCTION shared.dw_engagement_participants_to_members()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, core, public, pg_temp
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    SELECT company_id INTO v_company_id FROM core.engagements WHERE id = NEW.engagement_id;
  ELSE
    SELECT company_id INTO v_company_id FROM core.engagements WHERE id = OLD.engagement_id;
  END IF;
  IF v_company_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
    VALUES (v_company_id, NEW.user_id, 'core',
            jsonb_build_object('pilar_responsavel', NEW.pilar_responsavel, 'cargo', NEW.cargo,
                               'engagement_id', NEW.engagement_id, 'active', NEW.active),
            NEW.added_at)
    ON CONFLICT (company_id, user_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.company_members
       SET metadata = jsonb_build_object('pilar_responsavel', NEW.pilar_responsavel, 'cargo', NEW.cargo,
                                         'engagement_id', NEW.engagement_id, 'active', NEW.active)
     WHERE company_id = v_company_id AND user_id = NEW.user_id AND product = 'core';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_members
      WHERE company_id = v_company_id AND user_id = OLD.user_id AND product = 'core';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_engagement_participants_to_members
AFTER INSERT OR UPDATE OR DELETE ON core.engagement_participants
FOR EACH ROW EXECUTE FUNCTION shared.dw_engagement_participants_to_members();

-- 4i. shared.profiles.company_id changes → shared.company_members (Vanguard clients)
CREATE OR REPLACE FUNCTION shared.dw_profile_company_id_to_members()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.company_id IS NOT NULL THEN
    INSERT INTO shared.company_members (company_id, user_id, product, joined_at)
    VALUES (NEW.company_id, NEW.id, 'vanguard', COALESCE(NEW.created_at, now()))
    ON CONFLICT DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    IF OLD.company_id IS NOT NULL THEN
      DELETE FROM shared.company_members
        WHERE company_id = OLD.company_id AND user_id = OLD.id AND product = 'vanguard'
          AND metadata = '{}'::jsonb;  -- only the client-membership row, not staff rows
    END IF;
    IF NEW.company_id IS NOT NULL THEN
      INSERT INTO shared.company_members (company_id, user_id, product, joined_at)
      VALUES (NEW.company_id, NEW.id, 'vanguard', now())
      ON CONFLICT DO NOTHING;
    END IF;
  ELSIF TG_OP = 'DELETE' AND OLD.company_id IS NOT NULL THEN
    DELETE FROM shared.company_members
      WHERE company_id = OLD.company_id AND user_id = OLD.id AND product = 'vanguard'
        AND metadata = '{}'::jsonb;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER dw_profile_company_id_to_members
AFTER INSERT OR UPDATE OF company_id OR DELETE ON shared.profiles
FOR EACH ROW EXECUTE FUNCTION shared.dw_profile_company_id_to_members();

-- Reverse dual-write triggers (v2 → legacy) for the role tables.
--
-- The forward triggers (Phase 2) mirror legacy → v2. These reverse triggers
-- close the loop so that future code which writes directly to v2 keeps the
-- legacy tables consistent for the (still numerous) readers that haven't
-- been cut over yet.
--
-- Loop avoidance: each reverse trigger short-circuits if a matching legacy
-- row already exists. The forward trigger always lands its legacy row first
-- (we insert into legacy, the forward AFTER trigger then writes v2), so when
-- the reverse trigger fires for a forward-induced v2 insert, EXISTS is true
-- and the reverse trigger no-ops. When code inserts into v2 directly,
-- EXISTS is false and the reverse trigger backfills legacy. The subsequent
-- forward trigger fires on the legacy insert but its v2 INSERT is ON
-- CONFLICT DO NOTHING — also a no-op.
--
-- Scope: roles only. Reverse triggers for entitlements (v2 →
-- paid_subscriptions / event_enrollments / company_team_members) are
-- intentionally NOT added: they would require resolving plan-id back to
-- subscription rows, splitting user_entitlements across paid vs event
-- shapes, etc. Those legacy tables stay write-only-from-legacy until they
-- are dropped.

-- ===========================================================================
-- 1. Reverse: shared.user_roles_v2 (vanguard) → shared.user_roles
-- ===========================================================================

CREATE OR REPLACE FUNCTION shared.dw_v2_to_shared_user_roles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
DECLARE
  v_legacy_role public.app_role;
BEGIN
  IF NEW.product <> 'vanguard' THEN RETURN NEW; END IF;

  v_legacy_role := CASE NEW.role
    WHEN 'admin'      THEN 'admin'::public.app_role
    WHEN 'consultant' THEN 'consultant'::public.app_role
    WHEN 'cs'         THEN 'cs'::public.app_role
    WHEN 'client'     THEN 'client'::public.app_role
  END;

  -- Forward-trigger path: legacy was inserted first, so its row exists. Skip.
  IF EXISTS (SELECT 1 FROM shared.user_roles WHERE user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;

  INSERT INTO shared.user_roles (user_id, role)
  VALUES (NEW.user_id, v_legacy_role)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_v2_to_shared_user_roles
AFTER INSERT ON shared.user_roles_v2
FOR EACH ROW EXECUTE FUNCTION shared.dw_v2_to_shared_user_roles();

-- ===========================================================================
-- 2. Reverse: shared.user_roles_v2 (maestro) → maestro.user_roles
-- ===========================================================================

CREATE OR REPLACE FUNCTION shared.dw_v2_to_maestro_user_roles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
DECLARE
  v_legacy_role maestro.app_role;
BEGIN
  IF NEW.product <> 'maestro' THEN RETURN NEW; END IF;

  v_legacy_role := CASE NEW.role
    WHEN 'admin'  THEN 'admin'::maestro.app_role
    WHEN 'client' THEN 'student'::maestro.app_role
    ELSE NULL  -- consultant/cs aren't valid in the maestro legacy enum
  END;

  IF v_legacy_role IS NULL THEN RETURN NEW; END IF;

  IF EXISTS (SELECT 1 FROM maestro.user_roles WHERE user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;

  INSERT INTO maestro.user_roles (user_id, role)
  VALUES (NEW.user_id, v_legacy_role)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER dw_v2_to_maestro_user_roles
AFTER INSERT ON shared.user_roles_v2
FOR EACH ROW EXECUTE FUNCTION shared.dw_v2_to_maestro_user_roles();

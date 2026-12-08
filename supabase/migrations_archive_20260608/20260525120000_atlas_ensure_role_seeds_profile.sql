-- Atlas: extend ensure_user_role() to seed an empty business_profiles row.
--
-- The atlas.business_profiles table + RLS already exist (created earlier
-- via Studio / a prior migration not tracked here). What was missing was
-- automatic row creation on first Atlas access — without it, the new
-- /atlas/editar-dados setup gate has no row to read and can't tell
-- "needs cadastro" from "loading".
--
-- We extend the existing ensure_user_role() RPC: every time it provisions
-- an atlas.user_roles row (admin or student) it also INSERTs an empty
-- business_profiles row with the user's email and full_name pulled from
-- auth.users. Repeated calls are idempotent via ON CONFLICT DO NOTHING.

CREATE OR REPLACE FUNCTION atlas.ensure_user_role()
 RETURNS atlas.app_role
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'atlas', 'shared', 'public'
AS $function$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role            atlas.app_role;
  v_is_global_admin boolean;
  v_email           text;
  v_full_name       text;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  -- Fast path: already has a cached local role.
  SELECT role INTO v_role FROM atlas.user_roles WHERE user_id = v_user_id LIMIT 1;
  IF v_role IS NOT NULL THEN
    -- Even on the fast path, make sure the profile row exists. Cheap
    -- ON CONFLICT no-op for users who already have one.
    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO atlas.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN v_role;
  END IF;

  -- Global admin shortcut: any role='admin' row in v2, any product.
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO atlas.user_roles (user_id, role)
    VALUES (v_user_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET role = 'admin'
    RETURNING role INTO v_role;

    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO atlas.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;

    RETURN v_role;
  END IF;

  -- Non-admin path: only provision 'student' if the user has an active
  -- atlas entitlement.
  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'atlas'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO atlas.user_roles (user_id, role)
  VALUES (v_user_id, 'student')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING role INTO v_role;

  IF v_role IS NULL THEN
    SELECT role INTO v_role FROM atlas.user_roles WHERE user_id = v_user_id LIMIT 1;
  END IF;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_email, v_full_name
  FROM auth.users WHERE id = v_user_id;
  INSERT INTO atlas.business_profiles (user_id, email, full_name)
  VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
  ON CONFLICT (user_id) DO NOTHING;

  RETURN v_role;
END;
$function$;

-- Backfill any existing Atlas users whose role row predates this change.
-- Idempotent — runs once on migration apply, no-op on re-runs.
INSERT INTO atlas.business_profiles (user_id, email, full_name)
SELECT ur.user_id,
       COALESCE(u.email, ''),
       COALESCE(u.raw_user_meta_data->>'full_name', u.email, '')
FROM atlas.user_roles ur
JOIN auth.users u ON u.id = ur.user_id
ON CONFLICT (user_id) DO NOTHING;

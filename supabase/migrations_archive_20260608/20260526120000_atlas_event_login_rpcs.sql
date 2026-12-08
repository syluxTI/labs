-- Atlas: anon-callable login gate RPCs + restore_event_users_access.
--
-- Mirrors maestro.{has_active_event, validate_active_event_code,
-- restore_event_users_access}. The login screen for event attendees
-- (/atlas/login) gates the email/password form behind the "código do dia"
-- (the access_code of any currently-active enrollment_event). Both gate
-- RPCs are SECURITY DEFINER so unauthenticated callers can run them
-- without RLS on enrollment_events — neither leaks event details, only
-- booleans.

CREATE OR REPLACE FUNCTION atlas.has_active_event()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = atlas, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM atlas.enrollment_events
    WHERE active = true
  );
$$;

REVOKE ALL ON FUNCTION atlas.has_active_event() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas.has_active_event() TO anon, authenticated;

COMMENT ON FUNCTION atlas.has_active_event() IS
  'True iff at least one atlas.enrollment_events row has active=true. Anon-callable so /atlas/login can decide whether to show the code form or the "expired" screen.';


CREATE OR REPLACE FUNCTION atlas.validate_active_event_code(p_code text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = atlas, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM atlas.enrollment_events
    WHERE active = true
      AND access_code = trim(p_code)
  );
$$;

REVOKE ALL ON FUNCTION atlas.validate_active_event_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas.validate_active_event_code(text) TO anon, authenticated;

COMMENT ON FUNCTION atlas.validate_active_event_code(text) IS
  'True iff the supplied code matches the access_code of some active enrollment_event. Used by /atlas/login to gate the email/password form behind the código do dia.';


-- Inverse of atlas.revoke_event_users_access — used when an event is
-- re-activated. For every user_id in atlas.event_enrollments for the
-- given event: clear shared.product_access.revoked_at, upsert a row if
-- missing, and re-insert atlas.user_roles as 'student'. Admins keep
-- their admin row thanks to ON CONFLICT.
CREATE OR REPLACE FUNCTION atlas.restore_event_users_access(p_event_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = atlas, shared, public, pg_temp
AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only Atlas admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM atlas.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'atlas';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'atlas', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  INSERT INTO atlas.user_roles (user_id, role)
  SELECT u, 'student'::atlas.app_role
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id) DO NOTHING;

  RETURN array_length(v_user_ids, 1);
END;
$$;

REVOKE ALL ON FUNCTION atlas.restore_event_users_access(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas.restore_event_users_access(uuid) TO authenticated;

COMMENT ON FUNCTION atlas.restore_event_users_access(uuid) IS
  'Restores Atlas access (clears shared.product_access.revoked_at and re-inserts atlas.user_roles as student) for every user enrolled in the given event. Inverse of revoke_event_users_access. Admin-only. Returns the count of users targeted.';

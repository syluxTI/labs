-- Maestro: revoke event-cohort users' access in bulk.
--
-- Two entry points share one helper:
--
--   1. maestro.revoke_event_users_access(p_event_id) — RPC the admin UI calls
--      from a "Revogar acesso" button. Verifies the caller is a Maestro admin,
--      reads user_ids from event_enrollments, and revokes each user's access.
--
--   2. trg_revoke_users_on_event_delete — BEFORE DELETE trigger on
--      enrollment_events. Cascades the same revoke to every enrolled user
--      whenever an event is deleted, so deleting an event also kicks its
--      users out (matches admin expectation; without this, the FK CASCADE
--      drops event_enrollments but the user keeps their maestro role).
--
-- "Revoke access" = soft-delete shared.product_access (set revoked_at) and
-- hard-delete maestro.user_roles for the user. The user's auth.users row,
-- business_profiles, and event_enrollments rows are kept — the data and
-- account survive, only the access gate is closed. Admins (role='admin')
-- in user_roles are skipped to avoid locking out staff who happen to be
-- enrolled as attendees.

CREATE OR REPLACE FUNCTION maestro._revoke_users_access_internal(p_user_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, shared, public, pg_temp
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'maestro'
    AND revoked_at IS NULL;

  DELETE FROM maestro.user_roles
  WHERE user_id = ANY(p_user_ids)
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

REVOKE ALL ON FUNCTION maestro._revoke_users_access_internal(uuid[]) FROM PUBLIC;

CREATE OR REPLACE FUNCTION maestro.revoke_event_users_access(p_event_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, shared, public, pg_temp
AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only Maestro admins can revoke event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = p_event_id;

  RETURN maestro._revoke_users_access_internal(v_user_ids);
END;
$$;

REVOKE ALL ON FUNCTION maestro.revoke_event_users_access(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maestro.revoke_event_users_access(uuid) TO authenticated;

COMMENT ON FUNCTION maestro.revoke_event_users_access(uuid) IS
  'Revokes Maestro access (soft-deletes shared.product_access and hard-deletes maestro.user_roles, skipping admins) for every user enrolled in the given event. Admin-only. Returns the count of users targeted.';

CREATE OR REPLACE FUNCTION maestro.revoke_users_on_event_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, shared, public, pg_temp
AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = OLD.id;

  PERFORM maestro._revoke_users_access_internal(v_user_ids);
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_revoke_users_on_event_delete
  BEFORE DELETE ON maestro.enrollment_events
  FOR EACH ROW
  EXECUTE FUNCTION maestro.revoke_users_on_event_delete();

COMMENT ON TRIGGER trg_revoke_users_on_event_delete ON maestro.enrollment_events IS
  'Revokes Maestro access for every user enrolled via the event before the FK CASCADE clears event_enrollments. Without this, deleting an event silently strips the cohort link but leaves the user logged in with full access.';

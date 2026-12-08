-- Maestro: restore access for an event's users — the inverse of
-- maestro.revoke_event_users_access.
--
-- Used when an event is re-activated. For every user_id in
-- maestro.event_enrollments for the given event:
--   - shared.product_access  → revoked_at = NULL (un-revoke maestro entitlement)
--   - maestro.user_roles     → upsert role='student' (re-grant the role row)
--
-- Admins (existing role='admin' in maestro.user_roles) keep their existing
-- role and are not downgraded — the ON CONFLICT clause makes the upsert a
-- no-op when a row already exists.

CREATE OR REPLACE FUNCTION maestro.restore_event_users_access(p_event_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, shared, public, pg_temp
AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only Maestro admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  -- Un-revoke any soft-deleted product_access. Row guaranteed to exist if
  -- the user was previously revoked via revoke_event_users_access; for users
  -- whose row predates the cohort table or was deleted, the UPDATE simply
  -- matches nothing and we re-insert below.
  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'maestro';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'maestro', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  -- Re-grant the maestro role. Admins are not downgraded thanks to ON CONFLICT.
  INSERT INTO maestro.user_roles (user_id, role)
  SELECT u, 'student'::maestro.app_role
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id) DO NOTHING;

  RETURN array_length(v_user_ids, 1);
END;
$$;

REVOKE ALL ON FUNCTION maestro.restore_event_users_access(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maestro.restore_event_users_access(uuid) TO authenticated;

COMMENT ON FUNCTION maestro.restore_event_users_access(uuid) IS
  'Restores Maestro access (clears shared.product_access.revoked_at and re-inserts maestro.user_roles as student) for every user enrolled in the given event. Inverse of revoke_event_users_access. Admin-only. Returns the count of users targeted.';

-- Atlas: single-user revoke (admin-only).
--
-- Wraps the existing atlas._revoke_users_access_internal so the admin UI
-- can revoke one attendee at a time from the per-event users page without
-- touching the bulk per-event revoke. Same effect: soft-delete the
-- shared.product_access row and hard-delete atlas.user_roles (admins
-- excluded).

CREATE OR REPLACE FUNCTION atlas.revoke_user_access(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = atlas, shared, public, pg_temp
AS $$
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only Atlas admins can revoke user access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_user_id IS NULL THEN RETURN 0; END IF;
  RETURN atlas._revoke_users_access_internal(ARRAY[p_user_id]);
END;
$$;

REVOKE ALL ON FUNCTION atlas.revoke_user_access(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas.revoke_user_access(uuid) TO authenticated;

COMMENT ON FUNCTION atlas.revoke_user_access(uuid) IS
  'Revokes Atlas access for a single user (soft-deletes shared.product_access, hard-deletes atlas.user_roles; admins are skipped by the internal helper). Admin-only. Returns 1 on success, 0 if no user_id was provided.';

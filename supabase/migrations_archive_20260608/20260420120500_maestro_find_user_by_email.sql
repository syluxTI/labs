-- Targeted auth-user lookup for service-role callers (e.g. enrollment edge function).
-- SECURITY DEFINER so the edge function's service role can call it even though
-- it's scoped to the maestro schema.
CREATE OR REPLACE FUNCTION maestro.find_user_id_by_email(p_email TEXT)
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1;
$$;

REVOKE ALL ON FUNCTION maestro.find_user_id_by_email(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION maestro.find_user_id_by_email(TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION maestro.find_user_id_by_email(TEXT) TO service_role;

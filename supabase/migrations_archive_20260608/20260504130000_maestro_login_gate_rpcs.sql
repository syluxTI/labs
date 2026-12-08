-- Maestro: anon-callable RPCs for the /maestro/login code gate.
--
-- The login screen for event attendees gates the email/password form behind
-- a "código do dia" — the access_code of any currently-active enrollment_event.
-- These two RPCs let the unauthenticated frontend ask:
--
--   1. has_active_event() — is there at least one active event right now?
--      (If no, the frontend shows "Acesso de demonstração expirado" and never
--       reveals the code or login fields.)
--
--   2. validate_active_event_code(p_code) — does the supplied code match the
--      access_code of any active event?
--
-- Both are SECURITY DEFINER so anonymous callers can run them without RLS on
-- enrollment_events. Neither leaks event details — only booleans.

CREATE OR REPLACE FUNCTION maestro.has_active_event()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = maestro, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM maestro.enrollment_events
    WHERE active = true
  );
$$;

REVOKE ALL ON FUNCTION maestro.has_active_event() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maestro.has_active_event() TO anon, authenticated;

COMMENT ON FUNCTION maestro.has_active_event() IS
  'True iff at least one maestro.enrollment_events row has active=true. Anon-callable so /maestro/login can decide whether to show the code form or the "expired" screen.';

CREATE OR REPLACE FUNCTION maestro.validate_active_event_code(p_code text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = maestro, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM maestro.enrollment_events
    WHERE active = true
      AND access_code = trim(p_code)
  );
$$;

REVOKE ALL ON FUNCTION maestro.validate_active_event_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maestro.validate_active_event_code(text) TO anon, authenticated;

COMMENT ON FUNCTION maestro.validate_active_event_code(text) IS
  'True iff the supplied code matches the access_code of some active enrollment_event. Used by /maestro/login to gate the email/password form behind the código do dia.';

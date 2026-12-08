-- Atlas: align schema/table grants with maestro.
--
-- Two production bugs traced to missing GRANTs:
--
--   1. Anon callers to /atlas/login hit "permission denied for schema atlas"
--      when calling atlas.has_active_event() / atlas.validate_active_event_code()
--      — the functions had GRANT EXECUTE to anon (see 20260526120000_atlas_event_login_rpcs.sql)
--      but anon had no USAGE on the schema, so it couldn't see the functions at all.
--
--   2. The atlas-enroll edge function (POST /functions/v1/atlas-enroll) uses the
--      service_role JWT and reads atlas.enrollment_events on every request, but
--      service_role had no table privileges on the atlas schema. PostgREST returns
--      "permission denied for table enrollment_events", the function maps it to a
--      500 ("Erro ao validar o evento."), and the /atlas/acesso/<slug> code gate
--      surfaces it as "Erro" with no actionable detail.
--
-- Maestro's tables grant ALL to anon/authenticated/service_role and rely on RLS
-- for access control. Every atlas table already has RLS enabled with policies,
-- so we mirror the maestro pattern here.

GRANT USAGE ON SCHEMA atlas TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA atlas TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA atlas TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA atlas TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA atlas
  GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA atlas
  GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA atlas
  GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

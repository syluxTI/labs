-- Fix: a migration anterior `20260520210000_core_consultant_blocked_times.sql`
-- criou a tabela + RLS mas esqueceu de dar os GRANTs explícitos para
-- `authenticated` e `service_role`. Sem isso, queries via PostgREST falham
-- com 42501 "permission denied" antes mesmo de RLS ser avaliado.

GRANT SELECT, INSERT, UPDATE, DELETE ON core.consultant_blocked_times TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.consultant_blocked_times TO service_role;

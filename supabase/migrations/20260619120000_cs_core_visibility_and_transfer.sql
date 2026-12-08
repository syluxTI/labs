-- CS focados no Vanguard não devem aparecer/operar no CORE.
--
-- A coluna `shared.profiles.is_active_core` já é o switch de visibilidade no CORE
-- (default true) e já é respeitada por `core.pick_next_cs()`. Esta migração:
--   1. desativa no CORE todos os CS exceto Juliano e Rafaela (os dois que de fato
--      atuam no CORE);
--   2. transfere TODOS os engagements ativos dos CS desativados para o Juliano
--      (a Rafaela mantém apenas a carteira que já tem);
--   3. blinda `core.compute_cs_pool_availability` para também respeitar
--      `is_active_core` (à prova de futuro — `core.cs_pool` está vazia hoje).
--
-- `is_active` (disponibilidade no Vanguard) NÃO é tocado — os CS continuam ativos
-- no Vanguard.

-- ── 1. Backfill: desativa no CORE todos os CS menos Juliano e Rafaela ──────────
UPDATE shared.profiles
SET is_active_core = false
WHERE id IN (SELECT user_id FROM shared.user_roles WHERE role = 'cs')
  AND email NOT IN (
    'julianoalves@brleducacao.com.br',
    'rafaelamaria@brleducacao.com.br'
  );

-- ── 2. Transferência: engagements ativos dos CS desativados → Juliano ──────────
UPDATE core.engagements
SET cs_user_id = (
  SELECT id FROM shared.profiles WHERE email = 'julianoalves@brleducacao.com.br'
)
WHERE status NOT IN ('cancelled', 'completed')
  AND cs_user_id IN (
    SELECT ur.user_id
    FROM shared.user_roles ur
    JOIN shared.profiles p ON p.id = ur.user_id
    WHERE ur.role = 'cs'
      AND p.email NOT IN (
        'julianoalves@brleducacao.com.br',
        'rafaelamaria@brleducacao.com.br'
      )
  );

-- ── 3. Blindagem da disponibilidade: respeita is_active_core ───────────────────
-- Mantém a fonte `core.cs_pool` mas só fan-out para CS visíveis no CORE.
CREATE OR REPLACE FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date")
RETURNS TABLE("available_date" "date", "start_time" time without time zone, "end_time" time without time zone, "host_uuid" "uuid")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  cs_user RECORD;
BEGIN
  FOR cs_user IN
    SELECT cp.user_id
    FROM core.cs_pool cp
    JOIN public.profiles p ON p.id = cp.user_id
    WHERE cp.active = true
      AND p.is_active_core = true
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, cs_user.user_id
      FROM core.compute_host_availability(cs_user.user_id, from_date, until_date) a;
  END LOOP;
END;
$$;

COMMENT ON FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date") IS 'Fans compute_host_availability across active CS in core.cs_pool que também estejam visíveis no CORE (profiles.is_active_core). Returns one row per (date, slot, CS user available) — caller deduplicates for display and picks one host_uuid at booking time.';

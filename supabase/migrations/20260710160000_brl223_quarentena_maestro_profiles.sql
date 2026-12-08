-- BRL-223 (Fase 2a) — quarentena de maestro.profiles
--
-- shared.profiles é a fonte única de perfis. Estado no cutover:
--   * Leituras já iam ao shared (view public.profiles, desde o baseline).
--   * Writers removidos do código em 10/07 (maestro-admin-grant, maestro-enroll).
--   * Dados decididos aplicados em 20260710140000; regra do plano 'pro' em
--     20260710150000. display_name é descartado por decisão (nunca migra).
--
-- ⚠️ ORDEM DE DEPLOY: as edge functions maestro-admin-grant e maestro-enroll
-- reapontadas precisam estar deployadas ANTES desta migração rodar em prod —
-- as versões antigas fazem upsert em maestro.profiles e passariam a retornar
-- "Erro ao salvar o perfil." (o merge em main deploya functions e aplica
-- migrações no mesmo push; isso atende a ordem, pois o erro só ocorreria na
-- janela entre migração aplicada e function antiga ainda ativa — segundos).
--
-- Padrão de quarentena: 20260707120000 (política: ~30 dias sem erro -> drop).
-- Renomeada para preservar procedência e evitar colisão com futuras quarentenas
-- de perfis da Fase 2b (atlas/salus/staff).

-- Guarda de paridade: nenhum usuário do plano 'pro' presente em maestro.profiles
-- pode estar sem linha no shared (se disparar, a seed 20260710150000 não cobriu).
DO $$
DECLARE
  faltantes integer;
BEGIN
  SELECT count(*) INTO faltantes
  FROM maestro.profiles mp
  JOIN maestro.subscriptions s ON s.user_id = mp.user_id
  JOIN maestro.plans p ON p.id = s.plan_id AND p.code = 'pro'
  WHERE NOT EXISTS (SELECT 1 FROM shared.profiles sp WHERE sp.id = mp.user_id);
  IF faltantes > 0 THEN
    RAISE EXCEPTION 'BRL-223: % usuário(s) do plano pro em maestro.profiles sem linha em shared.profiles — rode/corrija a seed 20260710150000 antes da quarentena', faltantes;
  END IF;
END $$;

-- FK para auth.users é ON DELETE CASCADE: mantida, deleções futuras de usuários
-- corroeriam o snapshot em silêncio. Quarentena = snapshot congelado; sem FK.
ALTER TABLE IF EXISTS maestro.profiles
  DROP CONSTRAINT IF EXISTS profiles_user_id_fkey;

ALTER TABLE IF EXISTS maestro.profiles
  RENAME TO _maestro_profiles_brl223_20260710;

ALTER TABLE IF EXISTS maestro._maestro_profiles_brl223_20260710
  SET SCHEMA quarantine;

COMMENT ON TABLE quarantine._maestro_profiles_brl223_20260710 IS
  'maestro.profiles congelada em 10/07/2026 (BRL-223 Fase 2a). Fonte única: shared.profiles; display_name descartado por decisão. Expurgo: ~30 dias sem erro em prod.';

-- BRL-223 (Fase 2b) — quarentena de maestro.business_profiles
--
-- shared.profiles (pessoa) + shared.companies (empresa) são a fonte única.
-- Estado no cutover:
--   * Dados migrados em 20260713151000 (pessoa/empresa; brackets de
--     faturamento convertidos a ponto médio NUMERIC — os rótulos originais
--     ficam preservados neste snapshot).
--   * profile_edits_used descartado por decisão (o gate de edição usa
--     isMaestroAdmin || hasRetryBonus || isPaid e nunca leu a coluna).
--   * accepted_terms_at migrado para shared.profiles.
--   * Writers reapontados no código em 13/07 (maestro-enroll,
--     maestro-admin-grant, maestro-admin-update-user, EditarDadosPage,
--     useAttendeeProfile) e grant_product_access em 20260713152000.
--
-- ⚠️ ORDEM DE DEPLOY: as edge functions reapontadas precisam estar deployadas
-- ANTES desta migração rodar em prod — as versões antigas fazem upsert em
-- maestro.business_profiles. O merge em main deploya functions e aplica
-- migrações no mesmo push; a janela de risco é de segundos (mesmo racional da
-- Fase 2a, 20260710160000).
--
-- Padrão de quarentena: 20260707120000 (política: ~30 dias sem erro -> drop).

-- Guardas de paridade (re-execução das de 20260713151000 — precisam continuar
-- verdadeiras no momento da quarentena).
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n
  FROM maestro.business_profiles bp
  WHERE NULLIF(btrim(bp.company_name), '') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM shared.profiles sp
                     WHERE sp.id = bp.user_id AND sp.company_id IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM shared.company_products cp
                     WHERE cp.user_id = bp.user_id AND cp.product = 'maestro');
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-223 2b: % business_profiles com empresa nomeada sem empresa resolvível — rode/corrija 20260713151000 antes da quarentena', n;
  END IF;

  SELECT count(*) INTO n
  FROM maestro.business_profiles bp
  JOIN shared.profiles sp ON sp.id = bp.user_id
  WHERE NULLIF(btrim(bp.phone), '') IS NOT NULL AND sp.phone IS NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-223 2b: % telefones de business_profiles ausentes em shared.profiles', n;
  END IF;
END $$;

-- FK para auth.users é ON DELETE CASCADE: mantida, deleções futuras de
-- usuários corroeriam o snapshot em silêncio. Quarentena = snapshot congelado.
-- O nome real da constraint é attendee_profiles_user_id_fkey (herdado da
-- renomeação attendee_profiles → business_profiles); o segundo DROP cobre a
-- eventualidade de ambientes onde ela tenha sido recriada com o nome novo.
ALTER TABLE IF EXISTS "maestro"."business_profiles"
  DROP CONSTRAINT IF EXISTS "attendee_profiles_user_id_fkey";
ALTER TABLE IF EXISTS "maestro"."business_profiles"
  DROP CONSTRAINT IF EXISTS "business_profiles_user_id_fkey";

ALTER TABLE IF EXISTS "maestro"."business_profiles"
  RENAME TO "_maestro_business_profiles_brl223_20260713";

ALTER TABLE IF EXISTS "maestro"."_maestro_business_profiles_brl223_20260713"
  SET SCHEMA "quarantine";

COMMENT ON TABLE "quarantine"."_maestro_business_profiles_brl223_20260713" IS
  'maestro.business_profiles congelada em 13/07/2026 (BRL-223 Fase 2b). Fonte única: shared.profiles (pessoa) + shared.companies (empresa). Snapshot preserva profile_edits_used (descartado) e os rótulos originais de faixa de faturamento (convertidos a ponto médio). Expurgo: ~30 dias sem erro em prod.';

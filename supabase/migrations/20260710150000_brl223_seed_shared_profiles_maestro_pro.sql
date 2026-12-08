-- BRL-223 — shared.profiles deve conter todo perfil do maestro com plano 'pro'
--
-- Regra decidida em 10/07 (work-log 2026-07-10-brl-223-lista-conflitos-maestro-profiles.md):
--   * Usuário presente em maestro.profiles OU maestro.business_profiles que tenha
--     assinatura no plano de código 'pro' (ativa OU cancelada) entra em
--     shared.profiles, caso ainda não exista lá.
--   * Usuário do maestro sem plano 'pro' (inclui o plano 'business') que só exista
--     nas tabelas do schema maestro NÃO é inserido — caso concreto:
--     clendes2002+old@yahoo.com.br (Amanda, plano business) fica fora.
--
-- Fonte dos dados: maestro.business_profiles (email/full_name/phone); fallback
-- maestro.profiles.display_name + email do auth. Linhas já existentes no shared
-- NÃO são alteradas (regra "nunca sobrescrever" da Fase 2a).
--
-- Estado em prod em 10/07: todos os 30 assinantes 'pro' já têm linha no shared,
-- então hoje isto é um no-op — a migração fixa a regra e cobre qualquer conta
-- 'pro' criada nas tabelas do maestro antes do cutover da Fase 2a.
--
-- Idempotente; no-op em stacks locais sem esses dados.

INSERT INTO shared.profiles (id, email, full_name, phone)
SELECT DISTINCT ON (u.id)
       u.id,
       COALESCE(bp.email, u.email),
       COALESCE(bp.full_name, mp.display_name),
       bp.phone
FROM maestro.subscriptions s
JOIN maestro.plans p ON p.id = s.plan_id AND p.code = 'pro'
JOIN auth.users u ON u.id = s.user_id
LEFT JOIN maestro.business_profiles bp ON bp.user_id = s.user_id
LEFT JOIN maestro.profiles mp ON mp.user_id = s.user_id
WHERE (bp.user_id IS NOT NULL OR mp.user_id IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM shared.profiles sp WHERE sp.id = s.user_id)
ON CONFLICT (id) DO NOTHING;

-- CORE: apenas o Juliano é o CS responsável por todas as empresas.
--
-- Continuação de 20260619120000_cs_core_visibility_and_transfer.sql, que já havia
-- deixado ativos no CORE apenas Juliano e Rafaela e movido a carteira dos demais
-- para o Juliano. Agora a Rafaela e a Sarah também saem do CORE e suas carteiras
-- passam para o Juliano.
--
-- Fonte de verdade da carteira = `core.engagements.cs_user_id`. O trigger
-- `trg_engagement_cs_chat_participants` sincroniza o CS nos participantes do chat
-- automaticamente. `core.compute_cs_pool_availability` e `core.pick_next_cs` já
-- respeitam `profiles.is_active_core`, então desativar Rafaela/Sarah no CORE já
-- as remove do pool de agendamento e do fan-out de disponibilidade.
--
-- `is_active` (disponibilidade no Vanguard) NÃO é tocado — Rafaela e Sarah
-- continuam ativas no Vanguard. Idempotente: reexecuções não têm efeito adicional.

-- ── 1. Transferência: carteira de todo CS ativo no CORE (exceto Juliano) → Juliano
-- Alvo = engagements ativos cujo CS atual está visível no CORE hoje e não é o
-- Juliano (ou seja, Rafaela e Sarah). Não mexe em engagements já do Juliano, nem
-- em carteiras de CS históricos já desativados, nem em engagements sem CS.
UPDATE core.engagements e
SET cs_user_id = (
  SELECT id FROM shared.profiles WHERE email = 'julianoalves@brleducacao.com.br'
)
WHERE e.status NOT IN ('cancelled', 'completed')
  AND e.cs_user_id IN (
    SELECT p.id
    FROM shared.profiles p
    WHERE p.is_active_core = true
      AND p.email <> 'julianoalves@brleducacao.com.br'
  );

-- ── 2. Desativa no CORE todos os CS, exceto o Juliano ─────────────────────────
-- Cobre Rafaela e Sarah (e qualquer outro CS que ainda estivesse ativo no CORE).
-- Papéis vêm de `shared.user_roles_v2` (a v1 `shared.user_roles` foi arquivada em
-- quarantine na BRL-335, 20260720150000). CORE identifica CS por role='cs' sem
-- filtrar produto — ver src/components/core/CoreCarteirasView.tsx.
UPDATE shared.profiles
SET is_active_core = false
WHERE is_active_core = true
  AND email <> 'julianoalves@brleducacao.com.br'
  AND id IN (
    SELECT user_id FROM shared.user_roles_v2 WHERE role = 'cs'
  );

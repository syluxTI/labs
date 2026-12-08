-- =========================================================================
-- Backfill — cria cycle 1 para engagements que ficaram SEM nenhum ciclo.
--
-- Engagements criados pelo fluxo antigo de "Novo acompanhamento" (insert do
-- engagement + insert do cycle em dois passos não-atômicos) podiam ficar sem
-- cycle quando o segundo passo falhava — resultado: card "Aguardando Início"
-- sem etapas e portal vazio ("Nenhum ciclo ativo"). O backfill da migration
-- 20260522180000 só pegou os que existiam naquele momento; estes foram criados
-- depois e escaparam.
--
-- Agora os três caminhos de criação (EngagementCreate, useCoreCadastro,
-- grant_product_access) sempre semeiam cycle 1, então não surgem novos órfãos.
-- Esta migration repara os que ficaram. ciclo_maturidade = NULL — o consultor
-- define depois da primeira reunião com o dono.
--
-- Idempotente e aditivo: só insere para engagements sem nenhum cycle.
-- =========================================================================

INSERT INTO core.cycles (engagement_id, cycle_number, ciclo_maturidade, current_fase, status, started_at)
SELECT e.id, 1, NULL, 'imersao', 'active', now()
  FROM core.engagements e
 WHERE NOT EXISTS (
   SELECT 1 FROM core.cycles c WHERE c.engagement_id = e.id
 );

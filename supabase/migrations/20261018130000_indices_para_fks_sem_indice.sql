-- ============================================================================
-- Índices para as foreign keys sem índice que de fato pesam
-- ============================================================================
--
-- O advisor aponta 106 FKs sem índice. Criar 106 índices num banco de 1,2 GB
-- rodando em compute Micro (1 GB de RAM) custaria mais em escrita, cache e
-- bloat do que economiza em leitura — a maioria dessas FKs está em tabela de
-- domínio com dezenas de linhas, onde o seq scan é mais rápido que o índice.
--
-- Aqui vão só as 9 que estão em tabela com mais de 500 linhas (medido em
-- 2026-10-18 via pg_class.reltuples). São as que aparecem em JOIN de tela e as
-- que fazem o Postgres varrer a tabela filha inteira a cada UPDATE/DELETE na
-- tabela pai.
--
-- Destaque: `vanguard.diagnostic_answers.question_id` (24.051 linhas) é
-- exatamente o JOIN de `public.get_maturity_by_pillar()`, a query de 2,17 s do
-- dashboard do admin. O gargalo principal dela era o RLS por linha (resolvido
-- na migration 20261018120000); o índice é o complemento.
--
-- CREATE INDEX sem CONCURRENTLY de propósito: migration roda em transação, e
-- nessas tabelas (maior = 24 mil linhas) o lock é de milissegundos.
-- ============================================================================

create index if not exists diagnostic_answers_question_id_idx
  on vanguard.diagnostic_answers (question_id);

create index if not exists atlas_activity_submissions_activity_key_idx
  on atlas.activity_submissions (activity_key);

create index if not exists salus_activity_submissions_activity_key_idx
  on salus.activity_submissions (activity_key);

create index if not exists company_entitlements_plan_id_idx
  on shared.company_entitlements (plan_id);

create index if not exists onboarding_documents_cycle_id_idx
  on core.onboarding_documents (cycle_id);

create index if not exists onboarding_documents_approved_by_idx
  on core.onboarding_documents (approved_by);

create index if not exists users_companies_granted_by_idx
  on shared.users_companies (granted_by);

create index if not exists diagnostico_respostas_pergunta_id_idx
  on academia.diagnostico_respostas (pergunta_id);

create index if not exists trilha_aula_completions_user_id_idx
  on vanguard.trilha_aula_completions (user_id);

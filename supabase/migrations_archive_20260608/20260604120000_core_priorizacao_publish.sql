-- Fase 3 (Priorização) — publicação para o cliente.
--
-- O consultor trabalha a Matriz de Priorização + Mapa de Decisão internamente e,
-- quando o resultado está pronto, clica em "Publicar para o cliente". Só a partir
-- daí o dono enxerga, no portal cliente, o resultado final (Ciclo de Maturidade,
-- Matriz de Decisão CORE e o Relatório do Mapa de Decisão).
--
-- `null` = ainda não publicado. Mesma família de flags por ciclo já usadas
-- (lideres_skipped, imersao_docs_confirmed_at). Sem mudança de RLS: o owner já
-- tem SELECT em core.cycles / core.matriz_decisao / core.artifacts; a ação de
-- publicar é disparada apenas pela UI do staff.

alter table core.cycles
  add column if not exists priorizacao_published_at timestamptz;

comment on column core.cycles.priorizacao_published_at is
  'Quando o consultor publicou o resultado da Priorização para o cliente. NULL = não publicado.';

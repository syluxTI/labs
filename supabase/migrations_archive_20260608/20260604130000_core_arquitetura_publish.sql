-- Fase 4 (Arquitetura) — publicação para o cliente.
--
-- Mesma mecânica da Priorização (20260604120000): o consultor constrói
-- Blueprint / OKR / KPIs / RACI / Plano de 16 Semanas por pilar e, quando os
-- relatórios estão prontos, clica em "Publicar para o cliente". Só a partir daí
-- o dono enxerga, no portal cliente, os relatórios da Arquitetura para download.
--
-- `null` = ainda não publicado. Sem mudança de RLS: o owner já tem SELECT em
-- core.cycles / core.artifacts.

alter table core.cycles
  add column if not exists arquitetura_published_at timestamptz;

comment on column core.cycles.arquitetura_published_at is
  'Quando o consultor publicou o resultado da Arquitetura para o cliente. NULL = não publicado.';

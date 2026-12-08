-- BRL-27: replace the Documentos Frios checklist with the 5-pillar spec
-- (Financeiro, Gestão, Pessoas, Receita, Operação — 37 slots, 4 required).
--
-- Hard replace: any document row pointing to a slot from the previous schema
-- is deleted, the CHECK constraint is rewritten to only accept the new
-- 37 slot IDs.

-- Wipe stale rows so the new CHECK applies cleanly.
DELETE FROM core.onboarding_documents
 WHERE slot NOT IN (
  'fluxo_de_caixa',
  'balanco',
  'dre',
  'contas_pagar_receber',
  'relatorio_inadimplencia',
  'dashboards_indicadores',
  'relatorios_area',
  'atas_pautas_reunioes',
  'planos_acao',
  'planejamento_semanal_area',
  'quadro_tarefas_gestao',
  'historico_pendencias_prazos',
  'prints_execucao_recente',
  'contratos_pj_clt',
  'organograma_empresa',
  'lista_equipe_cargos_salarios',
  'metas_colaborador_entregas',
  'indicadores_rh',
  'avaliacoes_performance',
  'material_onboarding',
  'historico_desligamentos',
  'pops_fluxogramas_internos',
  'modelo_ata_feedbacks',
  'crm_leads_30d',
  'funil_vendas_atual',
  'taxa_conversao',
  'canais_investimento_marketing',
  'icp_persona',
  'relatorios_retencao_valor_cliente',
  'fluxos_processos_operacionais',
  'checklists_execucao',
  'registros_atividades',
  'prazos_entrega',
  'registros_retrabalho_reclamacoes',
  'indicadores_qualidade',
  'metas_area_individuais',
  'indicadores_area'
);

ALTER TABLE core.onboarding_documents
  DROP CONSTRAINT IF EXISTS onboarding_documents_slot_check;

ALTER TABLE core.onboarding_documents
  ADD CONSTRAINT onboarding_documents_slot_check CHECK (slot IN (
    -- Financeiro
    'fluxo_de_caixa',
    'balanco',
    'dre',
    'contas_pagar_receber',
    'relatorio_inadimplencia',
    -- Gestão
    'dashboards_indicadores',
    'relatorios_area',
    'atas_pautas_reunioes',
    'planos_acao',
    'planejamento_semanal_area',
    'quadro_tarefas_gestao',
    'historico_pendencias_prazos',
    'prints_execucao_recente',
    -- Pessoas
    'contratos_pj_clt',
    'organograma_empresa',
    'lista_equipe_cargos_salarios',
    'metas_colaborador_entregas',
    'indicadores_rh',
    'avaliacoes_performance',
    'material_onboarding',
    'historico_desligamentos',
    'pops_fluxogramas_internos',
    'modelo_ata_feedbacks',
    -- Receita
    'crm_leads_30d',
    'funil_vendas_atual',
    'taxa_conversao',
    'canais_investimento_marketing',
    'icp_persona',
    'relatorios_retencao_valor_cliente',
    -- Operação
    'fluxos_processos_operacionais',
    'checklists_execucao',
    'registros_atividades',
    'prazos_entrega',
    'registros_retrabalho_reclamacoes',
    'indicadores_qualidade',
    'metas_area_individuais',
    'indicadores_area'
  ));

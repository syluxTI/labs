-- BRL: novo card "Folha de pagamento" (pilar Financeiro, opcional) nos
-- Documentos Frios da Imersão. Recria o CHECK do slot incluindo
-- 'folha_pagamento'. Manter em sincronia com
-- src/data/core/onboarding-documents.ts e
-- supabase/functions/_shared/core-onboarding-slots.ts.

ALTER TABLE core.onboarding_documents
  DROP CONSTRAINT IF EXISTS onboarding_documents_slot_check;

ALTER TABLE core.onboarding_documents
  ADD CONSTRAINT onboarding_documents_slot_check
  CHECK (slot = ANY (ARRAY[
    -- Financeiro
    'fluxo_de_caixa'::text,
    'balanco'::text,
    'dre'::text,
    'contas_pagar_receber'::text,
    'relatorio_inadimplencia'::text,
    'folha_pagamento'::text,
    -- Gestão
    'dashboards_indicadores'::text,
    'relatorios_area'::text,
    'atas_pautas_reunioes'::text,
    'planos_acao'::text,
    'planejamento_semanal_area'::text,
    'quadro_tarefas_gestao'::text,
    'historico_pendencias_prazos'::text,
    'prints_execucao_recente'::text,
    -- Pessoas
    'contratos_pj_clt'::text,
    'organograma_empresa'::text,
    'lista_equipe_cargos_salarios'::text,
    'metas_colaborador_entregas'::text,
    'indicadores_rh'::text,
    'avaliacoes_performance'::text,
    'material_onboarding'::text,
    'historico_desligamentos'::text,
    'pops_fluxogramas_internos'::text,
    'modelo_ata_feedbacks'::text,
    -- Receita
    'crm_leads_30d'::text,
    'funil_vendas_atual'::text,
    'taxa_conversao'::text,
    'canais_investimento_marketing'::text,
    'icp_persona'::text,
    'relatorios_retencao_valor_cliente'::text,
    -- Operação
    'fluxos_processos_operacionais'::text,
    'checklists_execucao'::text,
    'registros_atividades'::text,
    'prazos_entrega'::text,
    'registros_retrabalho_reclamacoes'::text,
    'indicadores_qualidade'::text,
    'metas_area_individuais'::text,
    'indicadores_area'::text
  ]));

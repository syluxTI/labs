-- Expand the slot CHECK constraint to cover the section-based Documentos Frios
-- schema (Financeiro, Comercial, Marketing, Pessoas, Operações, Gestão).
-- Existing slot IDs are retained so prior uploads remain valid.

ALTER TABLE core.onboarding_documents
  DROP CONSTRAINT IF EXISTS onboarding_documents_slot_check;

ALTER TABLE core.onboarding_documents
  ADD CONSTRAINT onboarding_documents_slot_check CHECK (slot IN (
    -- Financeiro
    'dre_simplificado',
    'fluxo_de_caixa',
    'balanco_exercicio_anterior',
    -- Comercial / Vendas
    'pipeline_crm_funil_comercial',
    'etapas_funil_conversao',
    'faturamento_12m',
    'ticket_medio',
    'origem_leads_canais',
    'estrutura_time_comercial',
    'processo_playbook_comercial',
    'kpis_dashboard_comercial',
    'leads_ganhos_perdidos',
    'metas_previsao_vendas',
    -- Marketing
    'plano_marketing',
    'plano_comunicacao',
    'calendario_editorial',
    'personas',
    'jornada_cliente',
    'relatorio_trafego_pago',
    -- Pessoas / RH
    'organograma',
    'headcount_folha',
    -- Operações / Processos
    'fluxogramas_processos',
    'pops',
    'manuais_operacionais',
    'organograma_responsaveis_processos',
    'indicadores_operacionais',
    'sistemas_ferramentas',
    'pontos_retrabalho',
    'contratos_fornecedores',
    -- Gestão / Estratégia
    'planejamento_estrategico',
    'swot',
    'indicadores_acompanhados',
    -- Legacy (kept for backward compatibility with documents uploaded before this expansion)
    'faturamento_6m',
    'lista_processos_areas',
    'funil_comercial',
    'lista_clientes',
    'outros'
  ));

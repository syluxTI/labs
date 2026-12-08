-- =============================================
-- SEED: DIAGNÓSTICO 360º COM 6 PILARES
-- =============================================

-- Inserir o Diagnóstico 360º
INSERT INTO public.diagnostics (id, name, slug, description, version, config)
VALUES (
  'a0000000-0000-0000-0000-000000000001',
  'Diagnóstico 360º',
  'diagnostico-360',
  'Avaliação completa da maturidade empresarial nos 6 pilares fundamentais',
  '1.0',
  '{"maturity_levels": [
    {"id": "survival", "name": "Sobrevivência/Caos", "range": [1.0, 2.0]},
    {"id": "intuition", "name": "Intuição/Informal", "range": [2.1, 3.0]},
    {"id": "structuring", "name": "Estruturação", "range": [3.1, 4.0]},
    {"id": "scale", "name": "Escala/Sustentação", "range": [4.1, 5.0]}
  ]}'::jsonb
);

-- =============================================
-- BLOCO 1: COMPLIANCE/GOVERNANÇA
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight)
VALUES (
  'b0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'Compliance e Governança',
  'compliance',
  'Avaliação da estrutura legal, fiscal e de governança corporativa',
  'Shield',
  1,
  1.0
);

INSERT INTO public.questions (block_id, text, description, input_type, order_index, weight, config, requires_evidence) VALUES
('b0000000-0000-0000-0000-000000000001', 'A empresa possui CNPJ ativo e regularizado?', 'Situação cadastral junto à Receita Federal', 'likert', 1, 1.0, '{"labels": ["Não possui", "Irregular", "Em regularização", "Regular", "Regular + certificados"]}', true),
('b0000000-0000-0000-0000-000000000001', 'Existe contrato social ou estatuto atualizado?', 'Documentação societária', 'likert', 2, 1.0, '{"labels": ["Não existe", "Desatualizado", "Parcialmente", "Atualizado", "Atualizado + registro"]}', true),
('b0000000-0000-0000-0000-000000000001', 'A empresa possui alvará de funcionamento válido?', 'Licenças municipais', 'likert', 3, 1.0, '{}', true),
('b0000000-0000-0000-0000-000000000001', 'Há controle de obrigações fiscais e tributárias?', 'Gestão de impostos e declarações', 'likert', 4, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000001', 'Existe estrutura de governança definida?', 'Conselho, diretoria, tomada de decisão', 'likert', 5, 1.0, '{}', false);

-- =============================================
-- BLOCO 2: GESTÃO DE PESSOAS
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight)
VALUES (
  'b0000000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000001',
  'Gestão de Pessoas',
  'pessoas',
  'Avaliação da estrutura de RH, cultura e desenvolvimento',
  'Users',
  2,
  1.0
);

INSERT INTO public.questions (block_id, text, description, input_type, order_index, weight, config, requires_evidence) VALUES
('b0000000-0000-0000-0000-000000000002', 'A empresa possui organograma definido?', 'Estrutura hierárquica clara', 'likert', 1, 1.0, '{}', true),
('b0000000-0000-0000-0000-000000000002', 'Existe processo estruturado de recrutamento e seleção?', 'Fluxo de contratação', 'likert', 2, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000002', 'Quantos colaboradores a empresa possui atualmente?', 'Total de funcionários CLT + PJ', 'number', 3, 0.5, '{"min": 0, "max": 10000}', false),
('b0000000-0000-0000-0000-000000000002', 'Há programa de treinamento e desenvolvimento?', 'Capacitação contínua', 'likert', 4, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000002', 'Os colaboradores recebem feedback regularmente?', 'Avaliação de desempenho', 'likert', 5, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000002', 'A cultura organizacional está documentada?', 'Missão, visão, valores', 'likert', 6, 1.0, '{}', true);

-- =============================================
-- BLOCO 3: FINANCEIRO
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight)
VALUES (
  'b0000000-0000-0000-0000-000000000003',
  'a0000000-0000-0000-0000-000000000001',
  'Financeiro',
  'financeiro',
  'Avaliação da saúde financeira e controles',
  'Wallet',
  3,
  1.0
);

INSERT INTO public.questions (block_id, text, description, input_type, order_index, weight, config, requires_evidence) VALUES
('b0000000-0000-0000-0000-000000000003', 'Qual o faturamento médio mensal da empresa?', 'Receita bruta média dos últimos 12 meses', 'currency', 1, 0.5, '{"currency": "BRL"}', false),
('b0000000-0000-0000-0000-000000000003', 'O fluxo de caixa é controlado diariamente?', 'Gestão de entradas e saídas', 'likert', 2, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000003', 'Existe separação entre contas PF e PJ?', 'Segregação patrimonial', 'likert', 3, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000003', 'A margem de lucro é conhecida por produto/serviço?', 'Precificação baseada em custos', 'likert', 4, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000003', 'Há planejamento orçamentário anual?', 'Budget e projeções', 'likert', 5, 1.0, '{}', true),
('b0000000-0000-0000-0000-000000000003', 'Qual a margem de lucro líquida atual?', 'Percentual sobre faturamento', 'percentage', 6, 0.5, '{"min": -100, "max": 100}', false);

-- =============================================
-- BLOCO 4: VENDAS/COMERCIAL
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight)
VALUES (
  'b0000000-0000-0000-0000-000000000004',
  'a0000000-0000-0000-0000-000000000001',
  'Vendas e Comercial',
  'vendas',
  'Avaliação do processo comercial e receita',
  'TrendingUp',
  4,
  1.0
);

INSERT INTO public.questions (block_id, text, description, input_type, order_index, weight, config, requires_evidence) VALUES
('b0000000-0000-0000-0000-000000000004', 'A empresa possui processo de vendas estruturado?', 'Metodologia e etapas definidas', 'likert', 1, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000004', 'Desenhe seu funil de vendas atual', 'Etapas e taxas de conversão', 'funnel', 2, 1.0, '{"stages": ["Lead", "Qualificação", "Proposta", "Negociação", "Fechamento"]}', false),
('b0000000-0000-0000-0000-000000000004', 'Qual o ticket médio atual?', 'Valor médio por venda', 'currency', 3, 0.5, '{"currency": "BRL"}', false),
('b0000000-0000-0000-0000-000000000004', 'Existe CRM implementado?', 'Sistema de gestão de relacionamento', 'likert', 4, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000004', 'A taxa de conversão é monitorada?', 'Métricas de vendas', 'likert', 5, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000004', 'Há estratégia definida para retenção de clientes?', 'Pós-venda e fidelização', 'likert', 6, 1.0, '{}', false);

-- =============================================
-- BLOCO 5: PROCESSOS
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight)
VALUES (
  'b0000000-0000-0000-0000-000000000005',
  'a0000000-0000-0000-0000-000000000001',
  'Gestão de Processos',
  'processos',
  'Avaliação da eficiência operacional',
  'Settings',
  5,
  1.0
);

INSERT INTO public.questions (block_id, text, description, input_type, order_index, weight, config, requires_evidence) VALUES
('b0000000-0000-0000-0000-000000000005', 'Os processos da empresa estão documentados?', 'POPs e fluxogramas', 'likert', 1, 1.0, '{}', true),
('b0000000-0000-0000-0000-000000000005', 'Quais áreas possuem processos mapeados?', 'Selecione as áreas', 'area_mapping', 2, 1.0, '{"areas": ["Comercial", "Financeiro", "RH", "Operações", "Marketing", "TI", "Jurídico"]}', false),
('b0000000-0000-0000-0000-000000000005', 'Existe melhoria contínua nos processos?', 'PDCA, Kaizen, etc', 'likert', 3, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000005', 'A tecnologia é utilizada para automação?', 'Ferramentas e sistemas', 'likert', 4, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000005', 'Quais ferramentas de gestão a empresa utiliza?', 'Liste as principais', 'list', 5, 0.5, '{"placeholder": "Ex: ERP, CRM, Trello..."}', false),
('b0000000-0000-0000-0000-000000000005', 'Os gargalos operacionais são identificados e tratados?', 'Gestão de bottlenecks', 'likert', 6, 1.0, '{}', false);

-- =============================================
-- BLOCO 6: MARKETING
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight)
VALUES (
  'b0000000-0000-0000-0000-000000000006',
  'a0000000-0000-0000-0000-000000000001',
  'Marketing',
  'marketing',
  'Avaliação da estratégia de marketing e posicionamento',
  'Megaphone',
  6,
  1.0
);

INSERT INTO public.questions (block_id, text, description, input_type, order_index, weight, config, requires_evidence) VALUES
('b0000000-0000-0000-0000-000000000006', 'A empresa possui estratégia de marketing definida?', 'Plano de marketing estruturado', 'likert', 1, 1.0, '{}', true),
('b0000000-0000-0000-0000-000000000006', 'O posicionamento de marca está claro?', 'Diferenciação e proposta de valor', 'likert', 2, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000006', 'Quais canais de marketing são utilizados?', 'Selecione os canais ativos', 'multi_select', 3, 0.5, '{"options": ["Redes Sociais", "Google Ads", "SEO", "E-mail Marketing", "Eventos", "Indicação", "Outbound", "Conteúdo/Blog"]}', false),
('b0000000-0000-0000-0000-000000000006', 'Qual o investimento mensal em marketing?', 'Budget de marketing', 'currency', 4, 0.5, '{"currency": "BRL"}', false),
('b0000000-0000-0000-0000-000000000006', 'O ROI das ações de marketing é medido?', 'Retorno sobre investimento', 'likert', 5, 1.0, '{}', false),
('b0000000-0000-0000-0000-000000000006', 'A jornada do cliente está mapeada?', 'Customer journey', 'likert', 6, 1.0, '{}', true);
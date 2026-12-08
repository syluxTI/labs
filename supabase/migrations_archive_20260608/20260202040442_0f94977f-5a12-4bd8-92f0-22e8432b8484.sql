
-- Desativar perguntas antigas incorretas do pilar Financeiro
UPDATE questions 
SET is_active = false 
WHERE block_id = (SELECT id FROM blocks WHERE slug = 'financeiro');

-- =====================================================
-- DIAGNÓSTICO FINANCEIRO - TODAS AS PERGUNTAS
-- =====================================================

INSERT INTO questions (block_id, text, description, input_type, order_index, weight, is_required, config) VALUES

-- =====================================================
-- BLOCO 1 — ESTRUTURA FINANCEIRA E CONTROLES
-- =====================================================

-- 1.1 Método de controle financeiro (múltipla escolha)
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa possui um método estruturado de controle financeiro.',
'Bloco 1 — Estrutura Financeira e Controles',
'choice', 1, 0, true,
'{"category": "estrutura_controles", "options": [
  {"value": "planilha", "label": "Planilha"},
  {"value": "sistemas", "label": "Sistemas"},
  {"value": "terceirizado", "label": "Terceirizado para contador"},
  {"value": "aplicativos", "label": "Aplicativos"}
]}'::jsonb),

-- 1.2 Regime de tributação (múltipla escolha)
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'O regime de tributação da sua empresa é:',
'Bloco 1 — Estrutura Financeira e Controles',
'choice', 2, 0, true,
'{"category": "estrutura_controles", "options": [
  {"value": "mei", "label": "MEI"},
  {"value": "simples", "label": "SIMPLES Nacional"},
  {"value": "lucro_presumido", "label": "Lucro Presumido"},
  {"value": "lucro_real", "label": "Lucro Real"}
]}'::jsonb),

-- 1.3 a 1.7 (Likert)
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'O regime de tributação é adequado à realidade da empresa.',
'Bloco 1 — Estrutura Financeira e Controles',
'likert', 3, 1.0, true,
'{"category": "estrutura_controles", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'As demonstrações financeiras estão atualizadas.',
'Bloco 1 — Estrutura Financeira e Controles',
'likert', 4, 1.0, true,
'{"category": "estrutura_controles", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Os relatórios financeiros são analisados com frequência adequada.',
'Bloco 1 — Estrutura Financeira e Controles',
'likert', 5, 1.0, true,
'{"category": "estrutura_controles", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Existe uma pessoa claramente responsável pelas decisões financeiras do dia a dia.',
'Bloco 1 — Estrutura Financeira e Controles',
'likert', 6, 1.0, true,
'{"category": "estrutura_controles", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'As informações financeiras estão disponíveis em tempo hábil para a tomada de decisão.',
'Bloco 1 — Estrutura Financeira e Controles',
'likert', 7, 1.0, true,
'{"category": "estrutura_controles", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 2 — FATURAMENTO E RECEITAS
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'As fontes de receita da empresa são bem definidas e conhecidas.',
'Bloco 2 — Faturamento e Receitas',
'likert', 8, 1.0, true,
'{"category": "faturamento_receitas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'O faturamento da empresa é previsível e recorrente.',
'Bloco 2 — Faturamento e Receitas',
'likert', 9, 1.0, true,
'{"category": "faturamento_receitas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa não depende excessivamente de poucos clientes para gerar receita.',
'Bloco 2 — Faturamento e Receitas',
'likert', 10, 1.0, true,
'{"category": "faturamento_receitas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa está financeiramente preparada para períodos de sazonalidade.',
'Bloco 2 — Faturamento e Receitas',
'likert', 11, 1.0, true,
'{"category": "faturamento_receitas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 3 — CUSTOS E DESPESAS
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa conhece claramente seus custos fixos e variáveis.',
'Bloco 3 — Custos e Despesas',
'likert', 12, 1.0, true,
'{"category": "custos_despesas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Os custos e despesas são organizados por produto, serviço ou centro de custo.',
'Bloco 3 — Custos e Despesas',
'likert', 13, 1.0, true,
'{"category": "custos_despesas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa acompanha a evolução dos custos ao longo do tempo.',
'Bloco 3 — Custos e Despesas',
'likert', 14, 1.0, true,
'{"category": "custos_despesas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Existem ações ativas para redução de despesas sem comprometer a operação.',
'Bloco 3 — Custos e Despesas',
'likert', 15, 1.0, true,
'{"category": "custos_despesas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 4 — FLUXO DE CAIXA E CAPITAL DE GIRO
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa mantém equilíbrio entre entradas e saídas de caixa ao longo do mês.',
'Bloco 4 — Fluxo de Caixa e Capital de Giro',
'likert', 16, 1.0, true,
'{"category": "fluxo_caixa", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Os prazos de recebimento e pagamento são bem administrados.',
'Bloco 4 — Fluxo de Caixa e Capital de Giro',
'likert', 17, 1.0, true,
'{"category": "fluxo_caixa", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa depende pouco de empréstimos bancários para manter o caixa.',
'Bloco 4 — Fluxo de Caixa e Capital de Giro',
'likert', 18, 1.0, true,
'{"category": "fluxo_caixa", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Existe uma reserva financeira para emergências.',
'Bloco 4 — Fluxo de Caixa e Capital de Giro',
'likert', 19, 1.0, true,
'{"category": "fluxo_caixa", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 5 — ENDIVIDAMENTO E OBRIGAÇÕES
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'O nível de endividamento da empresa é saudável.',
'Bloco 5 — Endividamento e Obrigações',
'likert', 20, 1.0, true,
'{"category": "endividamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'As dívidas não comprometem excessivamente o caixa mensal.',
'Bloco 5 — Endividamento e Obrigações',
'likert', 21, 1.0, true,
'{"category": "endividamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa cumpre suas obrigações financeiras sem atrasos.',
'Bloco 5 — Endividamento e Obrigações',
'likert', 22, 1.0, true,
'{"category": "endividamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa conhece o custo efetivo (juros reais) de suas dívidas.',
'Bloco 5 — Endividamento e Obrigações',
'likert', 23, 1.0, true,
'{"category": "endividamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 6 — RENTABILIDADE E PRECIFICAÇÃO
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa conhece claramente sua margem de lucro.',
'Bloco 6 — Rentabilidade e Precificação',
'likert', 24, 1.0, true,
'{"category": "rentabilidade", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Os preços são definidos com base em critérios financeiros consistentes.',
'Bloco 6 — Rentabilidade e Precificação',
'likert', 25, 1.0, true,
'{"category": "rentabilidade", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa sabe quais produtos ou serviços são mais rentáveis.',
'Bloco 6 — Rentabilidade e Precificação',
'likert', 26, 1.0, true,
'{"category": "rentabilidade", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa avalia a descontinuação de produtos ou serviços que não geram lucro.',
'Bloco 6 — Rentabilidade e Precificação',
'likert', 27, 1.0, true,
'{"category": "rentabilidade", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 7 — PLANEJAMENTO E ESTRATÉGIA FINANCEIRA
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa possui planejamento financeiro ou orçamento anual.',
'Bloco 7 — Planejamento e Estratégia Financeira',
'likert', 28, 1.0, true,
'{"category": "planejamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Metas financeiras são definidas e acompanhadas regularmente.',
'Bloco 7 — Planejamento e Estratégia Financeira',
'likert', 29, 1.0, true,
'{"category": "planejamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'As decisões financeiras são majoritariamente planejadas, e não apenas reativas.',
'Bloco 7 — Planejamento e Estratégia Financeira',
'likert', 30, 1.0, true,
'{"category": "planejamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa está financeiramente preparada para uma queda relevante no faturamento.',
'Bloco 7 — Planejamento e Estratégia Financeira',
'likert', 31, 1.0, true,
'{"category": "planejamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 8 — CRESCIMENTO E FUTURO
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'financeiro'),
'A empresa possui um plano financeiro para sustentar o crescimento.',
'Bloco 8 — Crescimento e Futuro',
'likert', 32, 1.0, true,
'{"category": "crescimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'O crescimento atual da empresa gera caixa positivo.',
'Bloco 8 — Crescimento e Futuro',
'likert', 33, 1.0, true,
'{"category": "crescimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'financeiro'),
'Os principais riscos financeiros da empresa são conhecidos e monitorados.',
'Bloco 8 — Crescimento e Futuro',
'likert', 34, 1.0, true,
'{"category": "crescimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb);

-- Atualizar nome e descrição do bloco
UPDATE blocks 
SET 
  name = 'Diagnóstico Financeiro',
  description = 'Avalia a maturidade financeira: estrutura e controles, faturamento, custos, fluxo de caixa, endividamento, rentabilidade, planejamento e crescimento.'
WHERE slug = 'financeiro';

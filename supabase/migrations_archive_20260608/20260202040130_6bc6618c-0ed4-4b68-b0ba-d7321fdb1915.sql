
-- Desativar perguntas antigas incorretas do pilar Pessoas
UPDATE questions 
SET is_active = false 
WHERE block_id = (SELECT id FROM blocks WHERE slug = 'pessoas');

-- =====================================================
-- DIAGNÓSTICO DE GESTÃO DE PESSOAS - 82 PERGUNTAS
-- =====================================================

-- PERFIL ORGANIZACIONAL (7 perguntas de múltipla escolha)
INSERT INTO questions (block_id, text, description, input_type, order_index, weight, is_required, config) VALUES

-- 1. Tempo de atuação
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Tempo de atuação da empresa',
'Perfil Organizacional',
'choice', 1, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "menos_2_anos", "label": "Menos de 2 anos"},
  {"value": "2_a_5_anos", "label": "De 2 a 5 anos"},
  {"value": "6_a_10_anos", "label": "De 6 a 10 anos"},
  {"value": "mais_10_anos", "label": "Mais de 10 anos"}
]}'::jsonb),

-- 2. Número total de colaboradores
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Número total de colaboradores (incluindo líderes, gestores e sócios)',
'Perfil Organizacional',
'choice', 2, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "ate_10", "label": "Até 10 colaboradores"},
  {"value": "11_a_30", "label": "De 11 a 30 colaboradores"},
  {"value": "31_a_50", "label": "De 31 a 50 colaboradores"},
  {"value": "51_a_100", "label": "De 51 a 100 colaboradores"},
  {"value": "acima_100", "label": "Acima de 100 colaboradores"}
]}'::jsonb),

-- 3. Quantidade de líderes ou gestores
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Quantidade de líderes ou gestores de pessoas',
'Perfil Organizacional',
'choice', 3, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "nenhum", "label": "Nenhum"},
  {"value": "1_a_2", "label": "1 a 2"},
  {"value": "3_a_5", "label": "3 a 5"},
  {"value": "6_a_10", "label": "6 a 10"},
  {"value": "mais_10", "label": "Mais de 10"}
]}'::jsonb),

-- 4. Estrutura organizacional atual
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Estrutura organizacional atual',
'Perfil Organizacional',
'choice', 4, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "sem_niveis", "label": "Empresa sem níveis formais de liderança"},
  {"value": "lideranca_informal", "label": "Liderança informal (donos/gestores acumulam funções)"},
  {"value": "lideranca_simples", "label": "Lideranças definidas, porém com estrutura simples"},
  {"value": "formalizada", "label": "Estrutura organizacional formalizada com múltiplos níveis"}
]}'::jsonb),

-- 5. Quantidade de áreas
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Quantidade aproximada de áreas ou departamentos',
'Perfil Organizacional',
'choice', 5, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "1_a_2", "label": "1 a 2 áreas"},
  {"value": "3_a_4", "label": "3 a 4 áreas"},
  {"value": "5_a_7", "label": "5 a 7 áreas"},
  {"value": "mais_7", "label": "Mais de 7 áreas"}
]}'::jsonb),

-- 5.1 Descrição por área (texto livre)
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Descreva a quantidade de pessoas em cada área ou departamento',
'Perfil Organizacional',
'text', 6, 0, false,
'{"category": "perfil_organizacional", "placeholder": "Ex: Comercial: 5, Financeiro: 3, Operações: 12..."}'::jsonb),

-- 6. Expectativa de crescimento
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Expectativa para crescimento: abrir sociedade ou novas filiais para os próximos 12 a 24 meses',
'Perfil Organizacional',
'choice', 7, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "manter", "label": "Manter o tamanho atual"},
  {"value": "crescer_gradual", "label": "Crescer de forma gradual"},
  {"value": "crescer_acelerado", "label": "Crescer de forma acelerada"},
  {"value": "reestruturar", "label": "Reestruturar a empresa"}
]}'::jsonb),

-- 7. Envolvimento dos sócios com cultura
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Nível de envolvimento dos sócios com a cultura organizacional (propósito, visão, missão, valores)',
'Perfil Organizacional',
'choice', 8, 0, true,
'{"category": "perfil_organizacional", "options": [
  {"value": "total", "label": "Total – atua diretamente"},
  {"value": "parcial", "label": "Parcial – acompanha indicadores e decisões"},
  {"value": "baixo", "label": "Baixo – atuação pontual"},
  {"value": "nenhum", "label": "Nenhum/sem interesse"}
]}'::jsonb),

-- =====================================================
-- BLOCO 1 — ESTRATÉGIA DE PESSOAS (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui uma estratégia de gestão de pessoas alinhada à estratégia do negócio.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 9, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'As metas organizacionais são claras e compreendidas pelos colaboradores.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 10, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A pessoa responsável pela gestão de pessoas participa ativamente das decisões estratégicas da empresa.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 11, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe planejamento estruturado de força de trabalho.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 12, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'As lideranças entendem seu papel no desenvolvimento das pessoas.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 13, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Indicadores de gestão de pessoas são utilizados para apoiar decisões estratégicas do negócio.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 14, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui ou está estruturando canais de acolhimento e escuta ativa para apoiar as pessoas e orientar decisões estratégicas.',
'Bloco 1 — Estratégia de Pessoas',
'likert', 15, 1.0, true,
'{"category": "estrategia_pessoas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 2 — CULTURA ORGANIZACIONAL (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Propósito, missão, visão e valores estão claros e são praticados no dia a dia.',
'Bloco 2 — Cultura Organizacional',
'likert', 16, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A cultura organizacional é coerente com o comportamento das lideranças.',
'Bloco 2 — Cultura Organizacional',
'likert', 17, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'As pessoas sabem claramente o que é esperado delas.',
'Bloco 2 — Cultura Organizacional',
'likert', 18, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O clima organizacional é positivo.',
'Bloco 2 — Cultura Organizacional',
'likert', 19, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe abertura para diálogo e feedback.',
'Bloco 2 — Cultura Organizacional',
'likert', 20, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Critérios culturais influenciam decisões de reconhecimento, promoção e desligamento.',
'Bloco 2 — Cultura Organizacional',
'likert', 21, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Comportamentos desalinhados à cultura organizacional são tratados de forma consistente.',
'Bloco 2 — Cultura Organizacional',
'likert', 22, 1.0, true,
'{"category": "cultura_organizacional", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 3 — GESTÃO MAIOR E LIDERANÇA (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os líderes estão preparados para gerir pessoas.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 23, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Há clareza de papéis e responsabilidades dos sócios, gestão maior e liderança.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 24, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'As decisões são comunicadas de forma clara e objetiva.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 25, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe alinhamento de comunicação entre sócios, líderes e equipes.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 26, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os líderes acompanham o desempenho de seus times regularmente.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 27, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os líderes são avaliados por resultados e também por práticas de gestão de pessoas.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 28, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe coerência entre decisões da liderança e as diretrizes organizacionais estabelecidas.',
'Bloco 3 — Gestão Maior e Liderança',
'likert', 29, 1.0, true,
'{"category": "gestao_lideranca", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 4 — RECRUTAMENTO E SELEÇÃO (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O perfil das vagas é bem definido antes do início das contratações.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 30, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O processo seletivo é estruturado e padronizado.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 31, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'As contratações realizadas são assertivas.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 32, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O tempo de contratação é adequado às necessidades do negócio.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 33, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui processo estruturado de recrutamento e seleção, com controles e indicadores definidos.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 34, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O responsável pelo recrutamento e seleção possui competência técnica em gestão de pessoas necessária para analisar e selecionar perfis adequados às vagas.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 35, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O índice de turnover está sob controle.',
'Bloco 4 — Recrutamento e Seleção',
'likert', 36, 1.0, true,
'{"category": "recrutamento_selecao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 5 — ONBOARDING E INTEGRAÇÃO (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui processo de onboarding estruturado.',
'Bloco 5 — Onboarding e Integração',
'likert', 37, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe um responsável definido pela elaboração, revisão periódica e acompanhamento da aplicabilidade do onboarding.',
'Bloco 5 — Onboarding e Integração',
'likert', 38, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O novo colaborador entende a cultura e as expectativas da empresa.',
'Bloco 5 — Onboarding e Integração',
'likert', 39, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Possui o manual do colaborador com as principais informações, regras, diretrizes e expectativas como guia oficial de convivência, cultura e conduta.',
'Bloco 5 — Onboarding e Integração',
'likert', 40, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O onboarding contribui para reduzir erros e retrabalho.',
'Bloco 5 — Onboarding e Integração',
'likert', 41, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe acompanhamento nos primeiros 90 dias.',
'Bloco 5 — Onboarding e Integração',
'likert', 42, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O gestor participa ativamente do processo de integração.',
'Bloco 5 — Onboarding e Integração',
'likert', 43, 1.0, true,
'{"category": "onboarding", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 6 — DESEMPENHO E METAS (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existem metas individuais claras.',
'Bloco 6 — Desempenho e Metas',
'likert', 44, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O desempenho é avaliado periodicamente.',
'Bloco 6 — Desempenho e Metas',
'likert', 45, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os feedbacks são frequentes e construtivos.',
'Bloco 6 — Desempenho e Metas',
'likert', 46, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Baixo desempenho é tratado com plano de ação.',
'Bloco 6 — Desempenho e Metas',
'likert', 47, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os resultados alcançados são reconhecidos.',
'Bloco 6 — Desempenho e Metas',
'likert', 48, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui diretrizes ou política formal de gestão de desempenho e metas.',
'Bloco 6 — Desempenho e Metas',
'likert', 49, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe um responsável técnico pelo processo de criação e implantação da gestão de desempenho e metas.',
'Bloco 6 — Desempenho e Metas',
'likert', 50, 1.0, true,
'{"category": "desempenho_metas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 7 — TREINAMENTO E DESENVOLVIMENTO (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe levantamento de necessidades de treinamento.',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 51, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os treinamentos oferecidos são aplicáveis e contribuem efetivamente para o desempenho dos liderados no dia a dia de trabalho.',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 52, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe um Plano de Desenvolvimento Individual (PDI).',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 53, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os sócios e lideranças participam de treinamentos voltados à gestão de pessoas e à estratégia do negócio.',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 54, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existem programas de capacitação contínua e revisões periódicas para atualização de competências técnicas, comportamentais e práticas de gestão de pessoas.',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 55, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Há um gestor capacitado designado para treinar e desenvolver competências técnicas, comportamentais e práticas de gestão de pessoas.',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 56, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O aprendizado gera melhoria de performance.',
'Bloco 7 — Treinamento e Desenvolvimento',
'likert', 57, 1.0, true,
'{"category": "treinamento_desenvolvimento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 8 — REMUNERAÇÃO E RECONHECIMENTO (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A política de remuneração é clara.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 58, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os salários estão alinhados ao mercado.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 59, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe reconhecimento além do salário.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 60, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe bonificação, premiação ou remunerações variáveis.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 61, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os benefícios são percebidos como valor pelos colaboradores.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 62, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A remuneração estimula a performance.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 63, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui ou está estruturando um plano de cargos, salários e carreira, com definição clara de implantação interna ou por meio de terceirização.',
'Bloco 8 — Remuneração e Reconhecimento',
'likert', 64, 1.0, true,
'{"category": "remuneracao", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 9 — COMUNICAÇÃO INTERNA (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A comunicação interna é clara e objetiva e as informações chegam a todos de forma adequada.',
'Bloco 9 — Comunicação Interna',
'likert', 65, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe alinhamento entre as áreas.',
'Bloco 9 — Comunicação Interna',
'likert', 66, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Ruídos de comunicação são tratados.',
'Bloco 9 — Comunicação Interna',
'likert', 67, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Mudanças organizacionais são comunicadas de forma eficiente.',
'Bloco 9 — Comunicação Interna',
'likert', 68, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui comunicação interna estruturada, com ferramentas (como intranet, sites ou canais digitais).',
'Bloco 9 — Comunicação Interna',
'likert', 69, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui áreas (Marketing, Endomarketing e/ou TI/Tecnologia) para apoiar e estruturar a comunicação interna e as iniciativas organizacionais.',
'Bloco 9 — Comunicação Interna',
'likert', 70, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Há um gestor capacitado designado para gerenciar as ferramentas de comunicação interna corporativa/institucional (marketing, endomarketing, TI/Tecnologia).',
'Bloco 9 — Comunicação Interna',
'likert', 71, 1.0, true,
'{"category": "comunicacao_interna", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 10 — CLIMA, ENGAJAMENTO E RETENÇÃO (6 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os colaboradores se sentem engajados.',
'Bloco 10 — Clima, Engajamento e Retenção',
'likert', 72, 1.0, true,
'{"category": "clima_engajamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa elabora e aplica formulários de avaliação de clima organizacional, engajamento e retenção, utilizando os resultados para ações de melhoria.',
'Bloco 10 — Clima, Engajamento e Retenção',
'likert', 73, 1.0, true,
'{"category": "clima_engajamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existe acompanhamento periódico do clima organizacional.',
'Bloco 10 — Clima, Engajamento e Retenção',
'likert', 74, 1.0, true,
'{"category": "clima_engajamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'As pessoas se sentem valorizadas pela empresa.',
'Bloco 10 — Clima, Engajamento e Retenção',
'likert', 75, 1.0, true,
'{"category": "clima_engajamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa consegue reter talentos-chave.',
'Bloco 10 — Clima, Engajamento e Retenção',
'likert', 76, 1.0, true,
'{"category": "clima_engajamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa realiza entrevistas de desligamento e utiliza controles e indicadores para analisar os motivos de saída e apoiar decisões de gestão de pessoas.',
'Bloco 10 — Clima, Engajamento e Retenção',
'likert', 77, 1.0, true,
'{"category": "clima_engajamento", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 11 — PROCESSOS, COMPLIANCE E GESTÃO OPERACIONAL (7 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os processos de gestão de pessoas são padronizados.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 78, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Existem POPs, organogramas e controle de documentos e rotinas legais.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 79, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A pessoa responsável pela gestão de pessoas cumpre prazos e obrigações legais.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 80, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Indicadores de gestão de pessoas são acompanhados regularmente.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 81, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A pessoa responsável pela gestão de pessoas utiliza dados para tomada de decisão.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 82, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui código de ética e conduta, canal de denúncias seguro com garantia de anonimato e não retaliação, além de políticas claras contra assédio e de promoção da isonomia salarial.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 83, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'Os processos de admissão, demissão e gestão da jornada de trabalho estão em conformidade com a legislação vigente.',
'Bloco 11 — Processos, Compliance e Gestão Operacional',
'likert', 84, 1.0, true,
'{"category": "processos_compliance", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 12 — VISÃO FUTURA E MATURIDADE (6 perguntas Likert)
-- =====================================================
((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O departamento e o setor de gestão de pessoas estão preparados para o crescimento da empresa.',
'Bloco 12 — Visão Futura e Maturidade',
'likert', 85, 1.0, true,
'{"category": "visao_futura", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa possui sucessores mapeados.',
'Bloco 12 — Visão Futura e Maturidade',
'likert', 86, 1.0, true,
'{"category": "visao_futura", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A gestão de pessoas sustenta a estratégia futura.',
'Bloco 12 — Visão Futura e Maturidade',
'likert', 87, 1.0, true,
'{"category": "visao_futura", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'O departamento de gestão de pessoas é visto como área estratégica.',
'Bloco 12 — Visão Futura e Maturidade',
'likert', 88, 1.0, true,
'{"category": "visao_futura", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa está preparada para mudanças.',
'Bloco 12 — Visão Futura e Maturidade',
'likert', 89, 1.0, true,
'{"category": "visao_futura", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'pessoas'),
'A empresa realiza processos de due diligence em Gestão de Pessoas, garantindo conformidade legal, trabalhista e mitigação de riscos.',
'Bloco 12 — Visão Futura e Maturidade',
'likert', 90, 1.0, true,
'{"category": "visao_futura", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb);

-- Atualizar nome e descrição do bloco
UPDATE blocks 
SET 
  name = 'Gestão de Pessoas',
  description = 'Diagnóstico Organizacional de Gestão de Pessoas: 12 blocos abrangendo estratégia, cultura, liderança, R&S, onboarding, desempenho, T&D, remuneração, comunicação, clima, compliance e visão futura.'
WHERE slug = 'pessoas';

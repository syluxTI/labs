
-- =====================================================
-- ATUALIZAÇÃO DO PILAR: GESTÃO DE PESSOAS
-- Desativar perguntas antigas e inserir as novas
-- =====================================================

-- 1. Desativar todas as perguntas antigas do bloco "pessoas"
UPDATE questions 
SET is_active = false 
WHERE block_id = 'b0000000-0000-0000-0000-000000000002';

-- 2. Inserir as novas perguntas

-- PERFIL ORGANIZACIONAL (escolha única)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, config) VALUES
('b0000000-0000-0000-0000-000000000002', 'Tempo de atuação da empresa', 'single_choice', 1, true, 
 '{"options": ["Menos de 2 anos", "De 2 a 5 anos", "De 6 a 10 anos", "Mais de 10 anos"], "category": "perfil_organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'Número total de colaboradores (incluindo líderes, gestores e sócios)', 'single_choice', 2, true, 
 '{"options": ["Até 10 colaboradores", "De 11 a 30 colaboradores", "De 31 a 50 colaboradores", "De 51 a 100 colaboradores", "Acima de 100 colaboradores"], "category": "perfil_organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'Estrutura organizacional atual', 'single_choice', 3, true, 
 '{"options": ["Empresa sem níveis formais de liderança", "Liderança informal (donos/gestores acumulam funções)", "Lideranças definidas, porém com estrutura simples", "Estrutura organizacional formalizada com múltiplos níveis"], "category": "perfil_organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'Quantidade aproximada de áreas ou departamentos', 'single_choice', 4, true, 
 '{"options": ["1 a 2 áreas", "3 a 4 áreas", "5 a 7 áreas", "Mais de 7 áreas"], "category": "perfil_organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'Expectativa para crescimento: abrir sociedade ou novas filiais para os próximos 12 a 24 meses', 'single_choice', 5, true, 
 '{"options": ["Manter o tamanho atual", "Crescer de forma gradual", "Crescer de forma acelerada", "Reestruturar a empresa"], "category": "perfil_organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'Nível de envolvimento dos sócios com a cultura organizacional (propósito, visão, missão valores)', 'single_choice', 6, true, 
 '{"options": ["Total – atua diretamente", "Parcial – acompanha indicadores e decisões", "Baixo – atuação pontual", "Nenhum/sem interesse"], "category": "perfil_organizacional"}'),

-- BLOCO 1 — ESTRATÉGIA DE PESSOAS (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'A empresa possui uma estratégia de gestão de pessoas alinhada à estratégia do negócio.', 'likert', 7, true, 
 '{"category": "estrategia_pessoas", "block_name": "Estratégia de Pessoas"}'),

('b0000000-0000-0000-0000-000000000002', 'As metas organizacionais são claras e compreendidas pelos colaboradores.', 'likert', 8, true, 
 '{"category": "estrategia_pessoas", "block_name": "Estratégia de Pessoas"}'),

('b0000000-0000-0000-0000-000000000002', 'A pessoa responsável pela gestão de pessoas participa ativamente das decisões estratégicas da empresa.', 'likert', 9, true, 
 '{"category": "estrategia_pessoas", "block_name": "Estratégia de Pessoas"}'),

('b0000000-0000-0000-0000-000000000002', 'Existe planejamento estruturado de força de trabalho.', 'likert', 10, true, 
 '{"category": "estrategia_pessoas", "block_name": "Estratégia de Pessoas"}'),

('b0000000-0000-0000-0000-000000000002', 'As lideranças entendem seu papel no desenvolvimento das pessoas.', 'likert', 11, true, 
 '{"category": "estrategia_pessoas", "block_name": "Estratégia de Pessoas"}'),

-- BLOCO 2 — CULTURA ORGANIZACIONAL (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'Propósito, missão, visão e valores estão claros e são praticados no dia a dia.', 'likert', 12, true, 
 '{"category": "cultura_organizacional", "block_name": "Cultura Organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'A cultura organizacional é coerente com o comportamento das lideranças.', 'likert', 13, true, 
 '{"category": "cultura_organizacional", "block_name": "Cultura Organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'As pessoas sabem claramente o que é esperado delas.', 'likert', 14, true, 
 '{"category": "cultura_organizacional", "block_name": "Cultura Organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'A empresa aplica ferramentas formais para mensuração de clima organizacional.', 'likert', 15, true, 
 '{"category": "cultura_organizacional", "block_name": "Cultura Organizacional"}'),

('b0000000-0000-0000-0000-000000000002', 'Existe abertura para diálogo e feedback.', 'likert', 16, true, 
 '{"category": "cultura_organizacional", "block_name": "Cultura Organizacional"}'),

-- BLOCO 3 — GESTÃO MAIOR E LIDERANÇA (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'A liderança está preparada para gerir pessoas.', 'likert', 17, true, 
 '{"category": "gestao_lideranca", "block_name": "Gestão Maior e Liderança"}'),

('b0000000-0000-0000-0000-000000000002', 'Há clareza de papéis, responsabilidades e alinhamento entre sócios, líderes e áreas.', 'likert', 18, true, 
 '{"category": "gestao_lideranca", "block_name": "Gestão Maior e Liderança"}'),

('b0000000-0000-0000-0000-000000000002', 'As decisões são coerentes com as diretrizes organizacionais e comunicadas de forma clara.', 'likert', 19, true, 
 '{"category": "gestao_lideranca", "block_name": "Gestão Maior e Liderança"}'),

('b0000000-0000-0000-0000-000000000002', 'A comunicação interna é estruturada e as informações chegam adequadamente às equipes.', 'likert', 20, true, 
 '{"category": "gestao_lideranca", "block_name": "Gestão Maior e Liderança"}'),

('b0000000-0000-0000-0000-000000000002', 'Ruídos de comunicação são identificados e tratados pela organização.', 'likert', 21, true, 
 '{"category": "gestao_lideranca", "block_name": "Gestão Maior e Liderança"}'),

-- BLOCO 4 — RECRUTAMENTO E SELEÇÃO (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'O perfil das vagas é bem definido antes do início das contratações.', 'likert', 22, true, 
 '{"category": "recrutamento_selecao", "block_name": "Recrutamento e Seleção"}'),

('b0000000-0000-0000-0000-000000000002', 'O processo seletivo é estruturado e padronizado.', 'likert', 23, true, 
 '{"category": "recrutamento_selecao", "block_name": "Recrutamento e Seleção"}'),

('b0000000-0000-0000-0000-000000000002', 'O recrutamento e seleção e as contratações são realizadas assertivas.', 'likert', 24, true, 
 '{"category": "recrutamento_selecao", "block_name": "Recrutamento e Seleção"}'),

('b0000000-0000-0000-0000-000000000002', 'O responsável pelo recrutamento e seleção possui competência técnica em gestão de pessoas necessária para analisar e selecionar perfis adequados às vagas.', 'likert', 25, true, 
 '{"category": "recrutamento_selecao", "block_name": "Recrutamento e Seleção"}'),

-- BLOCO 5 — ONBOARDING E INTEGRAÇÃO (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'A empresa possui processo de onboarding estruturado.', 'likert', 26, true, 
 '{"category": "onboarding_integracao", "block_name": "Onboarding e Integração"}'),

('b0000000-0000-0000-0000-000000000002', 'O novo colaborador entende a cultura e as expectativas da empresa.', 'likert', 27, true, 
 '{"category": "onboarding_integracao", "block_name": "Onboarding e Integração"}'),

('b0000000-0000-0000-0000-000000000002', 'O onboarding contribui para reduzir erros e retrabalho.', 'likert', 28, true, 
 '{"category": "onboarding_integracao", "block_name": "Onboarding e Integração"}'),

('b0000000-0000-0000-0000-000000000002', 'O gestor participa ativamente do processo de integração.', 'likert', 29, true, 
 '{"category": "onboarding_integracao", "block_name": "Onboarding e Integração"}'),

-- BLOCO 6 — DESEMPENHO E METAS (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'Existem metas individuais claras.', 'likert', 30, true, 
 '{"category": "desempenho_metas", "block_name": "Desempenho e Metas"}'),

('b0000000-0000-0000-0000-000000000002', 'O desempenho é avaliado periodicamente.', 'likert', 31, true, 
 '{"category": "desempenho_metas", "block_name": "Desempenho e Metas"}'),

('b0000000-0000-0000-0000-000000000002', 'Os feedbacks são frequentes e construtivos.', 'likert', 32, true, 
 '{"category": "desempenho_metas", "block_name": "Desempenho e Metas"}'),

('b0000000-0000-0000-0000-000000000002', 'Os resultados alcançados são reconhecidos.', 'likert', 33, true, 
 '{"category": "desempenho_metas", "block_name": "Desempenho e Metas"}'),

('b0000000-0000-0000-0000-000000000002', 'A empresa possui diretrizes ou política formal de gestão de desempenho e metas.', 'likert', 34, true, 
 '{"category": "desempenho_metas", "block_name": "Desempenho e Metas"}'),

-- BLOCO 7 — TREINAMENTO E DESENVOLVIMENTO (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'Existe levantamento de necessidades de treinamento.', 'likert', 35, true, 
 '{"category": "treinamento_desenvolvimento", "block_name": "Treinamento e Desenvolvimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Existe um Plano de Desenvolvimento Individual (PDI).', 'likert', 36, true, 
 '{"category": "treinamento_desenvolvimento", "block_name": "Treinamento e Desenvolvimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Os sócios e lideranças participam de treinamentos voltados à gestão de pessoas e à estratégia do negócio.', 'likert', 37, true, 
 '{"category": "treinamento_desenvolvimento", "block_name": "Treinamento e Desenvolvimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Existem programas de capacitação contínua.', 'likert', 38, true, 
 '{"category": "treinamento_desenvolvimento", "block_name": "Treinamento e Desenvolvimento"}'),

('b0000000-0000-0000-0000-000000000002', 'O aprendizado gera melhoria de performance.', 'likert', 39, true, 
 '{"category": "treinamento_desenvolvimento", "block_name": "Treinamento e Desenvolvimento"}'),

-- BLOCO 8 — REMUNERAÇÃO E RECONHECIMENTO (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'A política de remuneração é clara.', 'likert', 40, true, 
 '{"category": "remuneracao_reconhecimento", "block_name": "Remuneração e Reconhecimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Os salários estão alinhados ao mercado.', 'likert', 41, true, 
 '{"category": "remuneracao_reconhecimento", "block_name": "Remuneração e Reconhecimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Existe reconhecimento além do salário.', 'likert', 42, true, 
 '{"category": "remuneracao_reconhecimento", "block_name": "Remuneração e Reconhecimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Existe bonificação, premiação ou remunerações variáveis.', 'likert', 43, true, 
 '{"category": "remuneracao_reconhecimento", "block_name": "Remuneração e Reconhecimento"}'),

('b0000000-0000-0000-0000-000000000002', 'Os benefícios são percebidos como valor pelos colaboradores.', 'likert', 44, true, 
 '{"category": "remuneracao_reconhecimento", "block_name": "Remuneração e Reconhecimento"}'),

-- BLOCO 9 — CLIMA, ENGAJAMENTO E RETENÇÃO (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'A empresa acompanha indicadores de engajamento ou turnover.', 'likert', 45, true, 
 '{"category": "clima_engajamento", "block_name": "Clima, Engajamento e Retenção"}'),

('b0000000-0000-0000-0000-000000000002', 'Existe acompanhamento periódico do clima organizacional.', 'likert', 46, true, 
 '{"category": "clima_engajamento", "block_name": "Clima, Engajamento e Retenção"}'),

('b0000000-0000-0000-0000-000000000002', 'A empresa consegue reter talentos-chave.', 'likert', 47, true, 
 '{"category": "clima_engajamento", "block_name": "Clima, Engajamento e Retenção"}'),

('b0000000-0000-0000-0000-000000000002', 'A empresa realiza controles de indicadores para apoiar decisões de gestão de pessoas?', 'likert', 48, true, 
 '{"category": "clima_engajamento", "block_name": "Clima, Engajamento e Retenção"}'),

-- BLOCO 10 — VISÃO FUTURA E MATURIDADE (Likert 1-5)
('b0000000-0000-0000-0000-000000000002', 'O departamento e o setor de gestão de pessoas estão preparados para o crescimento da empresa.', 'likert', 49, true, 
 '{"category": "visao_futura", "block_name": "Visão Futura e Maturidade"}'),

('b0000000-0000-0000-0000-000000000002', 'A empresa possui sucessores mapeados.', 'likert', 50, true, 
 '{"category": "visao_futura", "block_name": "Visão Futura e Maturidade"}'),

('b0000000-0000-0000-0000-000000000002', 'A gestão de pessoas sustenta a estratégia futura.', 'likert', 51, true, 
 '{"category": "visao_futura", "block_name": "Visão Futura e Maturidade"}'),

('b0000000-0000-0000-0000-000000000002', 'O departamento de gestão de pessoas é visto como área estratégica.', 'likert', 52, true, 
 '{"category": "visao_futura", "block_name": "Visão Futura e Maturidade"}'),

('b0000000-0000-0000-0000-000000000002', 'A empresa está preparada para mudanças.', 'likert', 53, true, 
 '{"category": "visao_futura", "block_name": "Visão Futura e Maturidade"}');

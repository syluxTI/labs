-- =============================================
-- ATUALIZAÇÃO DO PILAR DE MARKETING
-- Substituir 10 blocos antigos por 6 novos blocos com 42 perguntas
-- =============================================

-- 1. Deletar respostas existentes das perguntas dos blocos de Marketing
DELETE FROM diagnostic_answers
WHERE question_id IN (
  SELECT q.id FROM questions q
  WHERE q.block_id IN (
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10'
  )
);

-- 2. Deletar perguntas existentes dos blocos de Marketing
DELETE FROM questions
WHERE block_id IN (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10'
);

-- 3. Deletar os 10 blocos antigos de Marketing
DELETE FROM blocks
WHERE id IN (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09',
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10'
);

-- 4. Criar os 6 novos blocos temáticos de Marketing (order_index começa em 51)
INSERT INTO blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active) VALUES
-- Bloco 1: Direção Estratégica de Marketing
('d1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'mkt_direcao', 'Direção Estratégica de Marketing', 'Avalia clareza de objetivos, estratégia e alinhamento do marketing ao crescimento', '🎯', 51, 1.0, true),

-- Bloco 2: Posicionamento, Marca & Proposta de Valor
('d1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'mkt_posicionamento', 'Posicionamento, Marca & Proposta de Valor', 'Avalia clareza de posicionamento, proposta de valor e consistência de marca', '💎', 52, 1.0, true),

-- Bloco 3: Aquisição, Canais e Geração de Demanda
('d1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'mkt_canais', 'Aquisição, Canais e Geração de Demanda', 'Avalia estratégia de canais, geração de leads e diversificação de fontes', '📢', 53, 1.0, true),

-- Bloco 4: Conteúdo, Comunicação e Autoridade
('d1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'mkt_conteudo', 'Conteúdo, Comunicação e Autoridade', 'Avalia produção de conteúdo, linha editorial e construção de autoridade', '✍️', 54, 1.0, true),

-- Bloco 5: Métricas de Marketing
('d1000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'mkt_metricas', 'Métricas de Marketing', 'Avalia uso de dados, integração com vendas e tomada de decisão baseada em métricas', '📊', 55, 1.0, true),

-- Bloco 6: Time, Execução e Maturidade Futura
('d1000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'mkt_maturidade', 'Time, Execução e Maturidade Futura', 'Avalia estrutura do time, processos e capacidade de escala', '🏆', 56, 1.0, true);

-- 5. Inserir as 42 perguntas nos respectivos blocos

-- =============================================
-- BLOCO 1: Direção Estratégica de Marketing (5 perguntas)
-- =============================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('d1000000-0000-0000-0000-000000000001', 'Existe um objetivo claro de marketing alinhado ao crescimento do negócio.', 'likert', 1, true, 1.0, '{"category": "Direção Estratégica"}', true),
('d1000000-0000-0000-0000-000000000001', 'O marketing sabe exatamente qual resultado precisa gerar.', 'likert', 2, true, 1.0, '{"category": "Direção Estratégica"}', true),
('d1000000-0000-0000-0000-000000000001', 'As ações de marketing seguem uma estratégia definida — não apenas iniciativas pontuais.', 'likert', 3, true, 1.0, '{"category": "Direção Estratégica"}', true),
('d1000000-0000-0000-0000-000000000001', 'Existe clareza do papel do marketing nos próximos 12 meses.', 'likert', 4, true, 1.0, '{"category": "Direção Estratégica"}', true),
('d1000000-0000-0000-0000-000000000001', 'Existe distinção clara entre branding, geração de demanda e receita.', 'likert', 5, true, 1.0, '{"category": "Direção Estratégica"}', true);

-- =============================================
-- BLOCO 2: Posicionamento, Marca & Proposta de Valor (7 perguntas)
-- =============================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('d1000000-0000-0000-0000-000000000002', 'A proposta de valor é clara e diferenciada.', 'likert', 1, true, 1.0, '{"category": "Posicionamento & Marca"}', true),
('d1000000-0000-0000-0000-000000000002', 'O público entende rapidamente o que a empresa faz.', 'likert', 2, true, 1.0, '{"category": "Posicionamento & Marca"}', true),
('d1000000-0000-0000-0000-000000000002', 'A marca transmite autoridade e confiança.', 'likert', 3, true, 1.0, '{"category": "Posicionamento & Marca"}', true),
('d1000000-0000-0000-0000-000000000002', 'Existe coerência entre discurso, identidade visual e entrega.', 'likert', 4, true, 1.0, '{"category": "Posicionamento & Marca"}', true),
('d1000000-0000-0000-0000-000000000002', 'O posicionamento é consistente em todos os canais.', 'likert', 5, true, 1.0, '{"category": "Posicionamento & Marca"}', true),
('d1000000-0000-0000-0000-000000000002', 'O marketing fortalece o valor percebido do negócio.', 'likert', 6, true, 1.0, '{"category": "Posicionamento & Marca"}', true),
('d1000000-0000-0000-0000-000000000002', 'Existe clareza sobre o público ideal — e sobre quem não é.', 'likert', 7, true, 1.0, '{"category": "Posicionamento & Marca"}', true);

-- =============================================
-- BLOCO 3: Aquisição, Canais e Geração de Demanda (7 perguntas)
-- =============================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('d1000000-0000-0000-0000-000000000003', 'Existe clareza sobre os canais utilizados e o papel de cada um no funil.', 'likert', 1, true, 1.0, '{"category": "Canais & Demanda"}', true),
('d1000000-0000-0000-0000-000000000003', 'Os canais são escolhidos por retorno e estratégia — não por tendência.', 'likert', 2, true, 1.0, '{"category": "Canais & Demanda"}', true),
('d1000000-0000-0000-0000-000000000003', 'A empresa não depende de um único canal de aquisição.', 'likert', 3, true, 1.0, '{"category": "Canais & Demanda"}', true),
('d1000000-0000-0000-0000-000000000003', 'O marketing gera leads de forma consistente.', 'likert', 4, true, 1.0, '{"category": "Canais & Demanda"}', true),
('d1000000-0000-0000-0000-000000000003', 'Existe definição clara do que é um lead qualificado.', 'likert', 5, true, 1.0, '{"category": "Canais & Demanda"}', true),
('d1000000-0000-0000-0000-000000000003', 'O volume e a qualidade dos leads sustentam o crescimento esperado.', 'likert', 6, true, 1.0, '{"category": "Canais & Demanda"}', true),
('d1000000-0000-0000-0000-000000000003', 'Testes e otimizações fazem parte da rotina de marketing.', 'likert', 7, true, 1.0, '{"category": "Canais & Demanda"}', true);

-- =============================================
-- BLOCO 4: Conteúdo, Comunicação e Autoridade (6 perguntas)
-- =============================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('d1000000-0000-0000-0000-000000000004', 'Existe uma linha editorial definida e alinhada ao posicionamento.', 'likert', 1, true, 1.0, '{"category": "Conteúdo & Autoridade"}', true),
('d1000000-0000-0000-0000-000000000004', 'O conteúdo reforça autoridade e educa o mercado.', 'likert', 2, true, 1.0, '{"category": "Conteúdo & Autoridade"}', true),
('d1000000-0000-0000-0000-000000000004', 'Existe consistência na produção e publicação de conteúdo.', 'likert', 3, true, 1.0, '{"category": "Conteúdo & Autoridade"}', true),
('d1000000-0000-0000-0000-000000000004', 'O marketing não depende apenas de anúncios para gerar demanda.', 'likert', 4, true, 1.0, '{"category": "Conteúdo & Autoridade"}', true),
('d1000000-0000-0000-0000-000000000004', 'Sabemos por que produzimos cada tipo de conteúdo.', 'likert', 5, true, 1.0, '{"category": "Conteúdo & Autoridade"}', true),
('d1000000-0000-0000-0000-000000000004', 'O conteúdo gera relacionamento, não apenas alcance.', 'likert', 6, true, 1.0, '{"category": "Conteúdo & Autoridade"}', true);

-- =============================================
-- BLOCO 5: Métricas de Marketing (7 perguntas)
-- =============================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('d1000000-0000-0000-0000-000000000005', 'Métricas relevantes de marketing estão claramente definidas.', 'likert', 1, true, 1.0, '{"category": "Métricas & Performance"}', true),
('d1000000-0000-0000-0000-000000000005', 'Decisões de marketing são tomadas com base em dados.', 'likert', 2, true, 1.0, '{"category": "Métricas & Performance"}', true),
('d1000000-0000-0000-0000-000000000005', 'Existe clareza do custo de gerar um cliente.', 'likert', 3, true, 1.0, '{"category": "Métricas & Performance"}', true),
('d1000000-0000-0000-0000-000000000005', 'Métricas de vaidade não guiam decisões estratégicas.', 'likert', 4, true, 1.0, '{"category": "Métricas & Performance"}', true),
('d1000000-0000-0000-0000-000000000005', 'Marketing e vendas possuem metas conectadas.', 'likert', 5, true, 1.0, '{"category": "Métricas & Performance"}', true),
('d1000000-0000-0000-0000-000000000005', 'Existe alinhamento e feedback recorrente entre marketing e vendas.', 'likert', 6, true, 1.0, '{"category": "Métricas & Performance"}', true),
('d1000000-0000-0000-0000-000000000005', 'O marketing responde por parte do resultado comercial.', 'likert', 7, true, 1.0, '{"category": "Métricas & Performance"}', true);

-- =============================================
-- BLOCO 6: Time, Execução e Maturidade Futura (10 perguntas)
-- =============================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('d1000000-0000-0000-0000-000000000006', 'Existe um time de marketing estruturado, com papéis claros.', 'likert', 1, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'Os processos de marketing são documentados e replicáveis.', 'likert', 2, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'A operação não depende de pessoas-chave.', 'likert', 3, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'O marketing consegue sustentar crescimento sem gerar caos.', 'likert', 4, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'Existe liderança clara na área de marketing.', 'likert', 5, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'Sabemos quais são os principais gargalos do marketing hoje.', 'likert', 6, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'Existe clareza sobre o próximo nível de maturidade.', 'likert', 7, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'O marketing está no nível exigido pelo negócio atual.', 'likert', 8, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'A empresa sabe o que precisa mudar agora.', 'likert', 9, true, 1.0, '{"category": "Time & Maturidade"}', true),
('d1000000-0000-0000-0000-000000000006', 'O marketing sustenta a estratégia futura da empresa.', 'likert', 10, true, 1.0, '{"category": "Time & Maturidade"}', true);
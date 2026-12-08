-- =============================================
-- REESTRUTURAR MARKETING COMO SINGLE-BLOCO
-- Igual ao pilar de Processos (1 bloco com agrupamento temático via config.category)
-- =============================================

-- 1. Deletar respostas existentes das perguntas dos blocos de Marketing
DELETE FROM diagnostic_answers
WHERE question_id IN (
  SELECT q.id FROM questions q
  WHERE q.block_id IN (
    SELECT id FROM blocks WHERE slug LIKE 'mkt_%'
  )
);

-- 2. Deletar perguntas existentes dos blocos de Marketing
DELETE FROM questions
WHERE block_id IN (
  SELECT id FROM blocks WHERE slug LIKE 'mkt_%'
);

-- 3. Deletar os blocos de Marketing antigos
DELETE FROM blocks WHERE slug LIKE 'mkt_%';

-- 4. Criar bloco único de Marketing (igual ao padrão dos outros pilares)
INSERT INTO blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'marketing', 'Diagnóstico de Marketing', 'Avalia maturidade do marketing, clareza estratégica, geração de demanda e integração com vendas', '📣', 5, 1.0, true);

-- 5. Inserir as 42 perguntas com agrupamento temático via config.category

-- BLOCO TEMÁTICO 1: Direção Estratégica de Marketing (5 perguntas)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'Existe um objetivo claro de marketing alinhado ao crescimento do negócio.', 'likert', 1, true, 1.0, '{"category": "direcao_estrategica", "block_name": "Direção Estratégica de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing sabe exatamente qual resultado precisa gerar.', 'likert', 2, true, 1.0, '{"category": "direcao_estrategica", "block_name": "Direção Estratégica de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'As ações de marketing seguem uma estratégia definida — não apenas iniciativas pontuais.', 'likert', 3, true, 1.0, '{"category": "direcao_estrategica", "block_name": "Direção Estratégica de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe clareza do papel do marketing nos próximos 12 meses.', 'likert', 4, true, 1.0, '{"category": "direcao_estrategica", "block_name": "Direção Estratégica de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe distinção clara entre branding, geração de demanda e receita.', 'likert', 5, true, 1.0, '{"category": "direcao_estrategica", "block_name": "Direção Estratégica de Marketing"}', true);

-- BLOCO TEMÁTICO 2: Posicionamento, Marca & Proposta de Valor (7 perguntas)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'A proposta de valor é clara e diferenciada.', 'likert', 6, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true),
('e0000000-0000-0000-0000-000000000005', 'O público entende rapidamente o que a empresa faz.', 'likert', 7, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true),
('e0000000-0000-0000-0000-000000000005', 'A marca transmite autoridade e confiança.', 'likert', 8, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe coerência entre discurso, identidade visual e entrega.', 'likert', 9, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true),
('e0000000-0000-0000-0000-000000000005', 'O posicionamento é consistente em todos os canais.', 'likert', 10, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing fortalece o valor percebido do negócio.', 'likert', 11, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe clareza sobre o público ideal — e sobre quem não é.', 'likert', 12, true, 1.0, '{"category": "posicionamento_marca", "block_name": "Posicionamento, Marca & Proposta de Valor"}', true);

-- BLOCO TEMÁTICO 3: Aquisição, Canais e Geração de Demanda (7 perguntas)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'Existe clareza sobre os canais utilizados e o papel de cada um no funil.', 'likert', 13, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true),
('e0000000-0000-0000-0000-000000000005', 'Os canais são escolhidos por retorno e estratégia — não por tendência.', 'likert', 14, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true),
('e0000000-0000-0000-0000-000000000005', 'A empresa não depende de um único canal de aquisição.', 'likert', 15, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing gera leads de forma consistente.', 'likert', 16, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe definição clara do que é um lead qualificado.', 'likert', 17, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true),
('e0000000-0000-0000-0000-000000000005', 'O volume e a qualidade dos leads sustentam o crescimento esperado.', 'likert', 18, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true),
('e0000000-0000-0000-0000-000000000005', 'Testes e otimizações fazem parte da rotina de marketing.', 'likert', 19, true, 1.0, '{"category": "canais_demanda", "block_name": "Aquisição, Canais e Geração de Demanda"}', true);

-- BLOCO TEMÁTICO 4: Conteúdo, Comunicação e Autoridade (6 perguntas)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'Existe uma linha editorial definida e alinhada ao posicionamento.', 'likert', 20, true, 1.0, '{"category": "conteudo_autoridade", "block_name": "Conteúdo, Comunicação e Autoridade"}', true),
('e0000000-0000-0000-0000-000000000005', 'O conteúdo reforça autoridade e educa o mercado.', 'likert', 21, true, 1.0, '{"category": "conteudo_autoridade", "block_name": "Conteúdo, Comunicação e Autoridade"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe consistência na produção e publicação de conteúdo.', 'likert', 22, true, 1.0, '{"category": "conteudo_autoridade", "block_name": "Conteúdo, Comunicação e Autoridade"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing não depende apenas de anúncios para gerar demanda.', 'likert', 23, true, 1.0, '{"category": "conteudo_autoridade", "block_name": "Conteúdo, Comunicação e Autoridade"}', true),
('e0000000-0000-0000-0000-000000000005', 'Sabemos por que produzimos cada tipo de conteúdo.', 'likert', 24, true, 1.0, '{"category": "conteudo_autoridade", "block_name": "Conteúdo, Comunicação e Autoridade"}', true),
('e0000000-0000-0000-0000-000000000005', 'O conteúdo gera relacionamento, não apenas alcance.', 'likert', 25, true, 1.0, '{"category": "conteudo_autoridade", "block_name": "Conteúdo, Comunicação e Autoridade"}', true);

-- BLOCO TEMÁTICO 5: Métricas de Marketing (7 perguntas)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'Métricas relevantes de marketing estão claramente definidas.', 'likert', 26, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Decisões de marketing são tomadas com base em dados.', 'likert', 27, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe clareza do custo de gerar um cliente.', 'likert', 28, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Métricas de vaidade não guiam decisões estratégicas.', 'likert', 29, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Marketing e vendas possuem metas conectadas.', 'likert', 30, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe alinhamento e feedback recorrente entre marketing e vendas.', 'likert', 31, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing responde por parte do resultado comercial.', 'likert', 32, true, 1.0, '{"category": "metricas_performance", "block_name": "Métricas de Marketing"}', true);

-- BLOCO TEMÁTICO 6: Time, Execução e Maturidade Futura (10 perguntas)
INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config, is_active) VALUES
('e0000000-0000-0000-0000-000000000005', 'Existe um time de marketing estruturado, com papéis claros.', 'likert', 33, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'Os processos de marketing são documentados e replicáveis.', 'likert', 34, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'A operação não depende de pessoas-chave.', 'likert', 35, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing consegue sustentar crescimento sem gerar caos.', 'likert', 36, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe liderança clara na área de marketing.', 'likert', 37, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'Sabemos quais são os principais gargalos do marketing hoje.', 'likert', 38, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'Existe clareza sobre o próximo nível de maturidade.', 'likert', 39, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing está no nível exigido pelo negócio atual.', 'likert', 40, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'A empresa sabe o que precisa mudar agora.', 'likert', 41, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true),
('e0000000-0000-0000-0000-000000000005', 'O marketing sustenta a estratégia futura da empresa.', 'likert', 42, true, 1.0, '{"category": "time_maturidade", "block_name": "Time, Execução e Maturidade Futura"}', true);
-- 1. Identificar e deletar respostas associadas às perguntas do bloco Vendas
DELETE FROM diagnostic_answers 
WHERE question_id IN (
  SELECT id FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000004'
);

-- 2. Deletar perguntas antigas do bloco Vendas/Comercial
DELETE FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000004';

-- 3. Inserir novas perguntas do documento atualizado

-- ============================================
-- 1. DIREÇÃO & OBJETIVO COMERCIAL (Escala 1-5)
-- ============================================

INSERT INTO questions (block_id, text, input_type, order_index, is_required, weight, config) VALUES
('b0000000-0000-0000-0000-000000000004', 'Existe meta clara de faturamento.', 'likert', 1, true, 1.0, 
'{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe meta de crescimento definida.', 'likert', 2, true, 1.0, 
'{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Sabemos quais produtos/serviços impulsionam o crescimento.', 'likert', 3, true, 1.0, 
'{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Conseguimos projetar onde estaremos em 12 meses.', 'likert', 4, true, 1.0, 
'{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'A equipe entende a direção comercial da empresa.', 'likert', 5, true, 1.0, 
'{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 2. PROPOSTA DE VALOR (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'A proposta de valor é clara para o cliente.', 'likert', 6, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Sabemos por que o cliente nos escolhe.', 'likert', 7, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe estratégia além da venda pontual.', 'likert', 8, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Há estrutura para upsell e cross-sell.', 'likert', 9, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Crescer não significa vender pior.', 'likert', 10, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O time entende o impacto de descontos.', 'likert', 11, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'A margem é protegida com consciência.', 'likert', 12, true, 1.0, 
'{"category": "2. Proposta de Valor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 3. FUNIL & PREVISIBILIDADE (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'Existe funil de vendas definido.', 'likert', 13, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'As etapas do funil são claras.', 'likert', 14, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Conhecemos nossas conversões.', 'likert', 15, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Conseguimos prever o faturamento.', 'likert', 16, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O funil é acompanhado com frequência.', 'likert', 17, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O volume de oportunidades é saudável.', 'likert', 18, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'A meta é compatível com a capacidade do time.', 'likert', 19, true, 1.0, 
'{"category": "3. Funil & Previsibilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 4. GERAÇÃO DE DEMANDA (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'Sabemos de onde vêm os leads.', 'likert', 20, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Conhecemos o canal que mais converte.', 'likert', 21, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Não dependemos de um único canal.', 'likert', 22, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Os leads chegam qualificados.', 'likert', 23, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O volume sustenta as metas.', 'likert', 24, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Entendemos o custo de aquisição.', 'likert', 25, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Avaliamos canais por retorno, não por vaidade.', 'likert', 26, true, 1.0, 
'{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 5. TIME DE VENDAS (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'Cada vendedor possui meta clara.', 'likert', 27, true, 1.0, 
'{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe organização de funções.', 'likert', 28, true, 1.0, 
'{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O time suporta crescimento.', 'likert', 29, true, 1.0, 
'{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 6. GESTÃO & ROTINA COMERCIAL (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'Existe rotina de acompanhamento comercial.', 'likert', 30, true, 1.0, 
'{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Indicadores são monitorados.', 'likert', 31, true, 1.0, 
'{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existem metas intermediárias.', 'likert', 32, true, 1.0, 
'{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O CRM é usado estrategicamente.', 'likert', 33, true, 1.0, 
'{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O time recebe feedback estruturado.', 'likert', 34, true, 1.0, 
'{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 7. EFICIÊNCIA & EXPERIÊNCIA DE COMPRA (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'Sabemos por que perdemos vendas.', 'likert', 35, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe follow-up estruturado.', 'likert', 36, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O cliente entende o próximo passo.', 'likert', 37, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O preço não é a principal objeção.', 'likert', 38, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Poucas vendas se perdem por falta de retorno.', 'likert', 39, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O processo é claro para o cliente.', 'likert', 40, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe padrão de comunicação.', 'likert', 41, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'A jornada de compra é simples.', 'likert', 42, true, 1.0, 
'{"category": "7. Eficiência & Experiência de Compra", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 8. PÓS-VENDA & RETENÇÃO (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'O pós-venda é estruturado.', 'likert', 43, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe acompanhamento do cliente.', 'likert', 44, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Há estratégia de recompra.', 'likert', 45, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Clientes indicam novos clientes.', 'likert', 46, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'A perda de clientes é controlada.', 'likert', 47, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Sabemos o valor do cliente ao longo do tempo.', 'likert', 48, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Crescer significa aumentar valor, não só volume.', 'likert', 49, true, 1.0, 
'{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 9. MATURIDADE & FUTURO (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'Existe visão clara de futuro.', 'likert', 50, true, 1.0, 
'{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Conhecemos os riscos do negócio.', 'likert', 51, true, 1.0, 
'{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Sabemos nossas alavancas de crescimento.', 'likert', 52, true, 1.0, 
'{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O processo precisa evoluir agora.', 'likert', 53, true, 1.0, 
'{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Conseguimos projetar o cenário futuro.', 'likert', 54, true, 1.0, 
'{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

-- ============================================
-- 10. ESTRUTURA COMERCIAL (Escala 1-5)
-- ============================================

('b0000000-0000-0000-0000-000000000004', 'O comercial é formalmente estruturado.', 'likert', 55, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'As funções são claras.', 'likert', 56, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Existe fluxo de decisão definido.', 'likert', 57, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O time sabe a quem recorrer.', 'likert', 58, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'A estrutura comporta crescimento.', 'likert', 59, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'Novas pessoas são integradas com facilidade.', 'likert', 60, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'),

('b0000000-0000-0000-0000-000000000004', 'O conhecimento comercial não depende de memória individual.', 'likert', 61, true, 1.0, 
'{"category": "10. Estrutura Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}');
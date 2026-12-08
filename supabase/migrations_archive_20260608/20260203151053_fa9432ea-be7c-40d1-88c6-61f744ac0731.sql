-- =====================================================
-- DIAGNÓSTICO DE PROCESSOS - ATUALIZAÇÃO COMPLETA
-- Primeiro limpar respostas órfãs, depois perguntas
-- =====================================================

-- 1. Deletar respostas que referenciam perguntas do bloco Processos
DELETE FROM diagnostic_answers 
WHERE question_id IN (
  SELECT id FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000005'
);

-- 2. Remover todas as perguntas existentes do bloco Processos
DELETE FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000005';

-- 3. Inserir as 50 novas perguntas conforme documento

-- ========================================
-- BLOCO 1: Fluxo & Jornada (5 perguntas)
-- ========================================
INSERT INTO questions (block_id, text, input_type, order_index, is_required, config, weight) VALUES
('b0000000-0000-0000-0000-000000000005', 'O caminho do cliente é claro do início ao fim.', 'likert', 1, true, 
  '{"category": "1. Fluxo & Jornada", "block_name": "Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As áreas entendem como o trabalho flui.', 'likert', 2, true, 
  '{"category": "1. Fluxo & Jornada", "block_name": "Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O cliente não percebe falhas internas.', 'likert', 3, true, 
  '{"category": "1. Fluxo & Jornada", "block_name": "Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A operação funciona sem depender da memória das pessoas.', 'likert', 4, true, 
  '{"category": "1. Fluxo & Jornada", "block_name": "Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O processo é previsível, não improvisado.', 'likert', 5, true, 
  '{"category": "1. Fluxo & Jornada", "block_name": "Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 2: Padronização (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'As atividades principais seguem padrão definido.', 'likert', 6, true, 
  '{"category": "2. Padronização", "block_name": "Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Novas pessoas conseguem se adaptar rapidamente.', 'likert', 7, true, 
  '{"category": "2. Padronização", "block_name": "Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As responsabilidades são claras.', 'likert', 8, true, 
  '{"category": "2. Padronização", "block_name": "Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O time sabe exatamente o que se espera dele.', 'likert', 9, true, 
  '{"category": "2. Padronização", "block_name": "Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O trabalho não depende de interpretação individual.', 'likert', 10, true, 
  '{"category": "2. Padronização", "block_name": "Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 3: Dependência de Pessoas (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'O negócio não depende exclusivamente do dono.', 'likert', 11, true, 
  '{"category": "3. Dependência de Pessoas", "block_name": "Dependência de Pessoas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O conhecimento está na empresa, não em indivíduos.', 'likert', 12, true, 
  '{"category": "3. Dependência de Pessoas", "block_name": "Dependência de Pessoas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A saída de alguém não quebra a operação.', 'likert', 13, true, 
  '{"category": "3. Dependência de Pessoas", "block_name": "Dependência de Pessoas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Funções críticas possuem substituição possível.', 'likert', 14, true, 
  '{"category": "3. Dependência de Pessoas", "block_name": "Dependência de Pessoas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A operação é sustentável sem depender de heróis.', 'likert', 15, true, 
  '{"category": "3. Dependência de Pessoas", "block_name": "Dependência de Pessoas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 4: Rotina & Controle (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'Existe organização clara da operação.', 'likert', 16, true, 
  '{"category": "4. Rotina & Controle", "block_name": "Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As prioridades são visíveis.', 'likert', 17, true, 
  '{"category": "4. Rotina & Controle", "block_name": "Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Tarefas e prazos são acompanhados.', 'likert', 18, true, 
  '{"category": "4. Rotina & Controle", "block_name": "Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Problemas são resolvidos com rapidez.', 'likert', 19, true, 
  '{"category": "4. Rotina & Controle", "block_name": "Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As áreas se alinham com frequência.', 'likert', 20, true, 
  '{"category": "4. Rotina & Controle", "block_name": "Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 5: Falhas & Retrabalho (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'Erros não são recorrentes.', 'likert', 21, true, 
  '{"category": "5. Falhas & Retrabalho", "block_name": "Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Há pouco retrabalho.', 'likert', 22, true, 
  '{"category": "5. Falhas & Retrabalho", "block_name": "Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O time não vive apagando incêndios.', 'likert', 23, true, 
  '{"category": "5. Falhas & Retrabalho", "block_name": "Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Problemas têm a causa tratada, não só o efeito.', 'likert', 24, true, 
  '{"category": "5. Falhas & Retrabalho", "block_name": "Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Falhas raramente chegam ao cliente.', 'likert', 25, true, 
  '{"category": "5. Falhas & Retrabalho", "block_name": "Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 6: Ferramentas (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'As ferramentas ajudam a operação.', 'likert', 26, true, 
  '{"category": "6. Ferramentas", "block_name": "Ferramentas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Existe padrão de uso dos sistemas.', 'likert', 27, true, 
  '{"category": "6. Ferramentas", "block_name": "Ferramentas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Informações não se perdem.', 'likert', 28, true, 
  '{"category": "6. Ferramentas", "block_name": "Ferramentas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A tecnologia reduz dependência de pessoas.', 'likert', 29, true, 
  '{"category": "6. Ferramentas", "block_name": "Ferramentas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O crescimento não gera confusão operacional.', 'likert', 30, true, 
  '{"category": "6. Ferramentas", "block_name": "Ferramentas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 7: Tempo & Produtividade (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'O tempo do time é bem utilizado.', 'likert', 31, true, 
  '{"category": "7. Tempo & Produtividade", "block_name": "Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O time planeja mais do que reage.', 'likert', 32, true, 
  '{"category": "7. Tempo & Produtividade", "block_name": "Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Todos sabem o que é prioridade.', 'likert', 33, true, 
  '{"category": "7. Tempo & Produtividade", "block_name": "Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O foco está no que gera valor.', 'likert', 34, true, 
  '{"category": "7. Tempo & Produtividade", "block_name": "Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As tarefas são claras e objetivas.', 'likert', 35, true, 
  '{"category": "7. Tempo & Produtividade", "block_name": "Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 8: Estrutura entre Áreas (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'As áreas sabem o que entregam e o que recebem.', 'likert', 36, true, 
  '{"category": "8. Estrutura entre Áreas", "block_name": "Estrutura entre Áreas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Não há sobreposição constante de funções.', 'likert', 37, true, 
  '{"category": "8. Estrutura entre Áreas", "block_name": "Estrutura entre Áreas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Os gargalos são conhecidos.', 'likert', 38, true, 
  '{"category": "8. Estrutura entre Áreas", "block_name": "Estrutura entre Áreas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A operação não depende de improviso.', 'likert', 39, true, 
  '{"category": "8. Estrutura entre Áreas", "block_name": "Estrutura entre Áreas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Crescer não desorganiza os setores.', 'likert', 40, true, 
  '{"category": "8. Estrutura entre Áreas", "block_name": "Estrutura entre Áreas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 9: Escalabilidade (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'O processo suporta aumento de volume.', 'likert', 41, true, 
  '{"category": "9. Escalabilidade", "block_name": "Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Crescer não significa perder controle.', 'likert', 42, true, 
  '{"category": "9. Escalabilidade", "block_name": "Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A empresa sabe onde quebraria primeiro.', 'likert', 43, true, 
  '{"category": "9. Escalabilidade", "block_name": "Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O modelo é replicável.', 'likert', 44, true, 
  '{"category": "9. Escalabilidade", "block_name": "Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'O crescimento gera ordem, não caos.', 'likert', 45, true, 
  '{"category": "9. Escalabilidade", "block_name": "Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),

-- ========================================
-- BLOCO 10: Consciência Operacional (5 perguntas)
-- ========================================
('b0000000-0000-0000-0000-000000000005', 'O time entende o todo do negócio.', 'likert', 46, true, 
  '{"category": "10. Consciência Operacional", "block_name": "Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As áreas se comunicam bem.', 'likert', 47, true, 
  '{"category": "10. Consciência Operacional", "block_name": "Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'Existe visão de processo.', 'likert', 48, true, 
  '{"category": "10. Consciência Operacional", "block_name": "Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'As pessoas entendem o impacto do seu trabalho.', 'likert', 49, true, 
  '{"category": "10. Consciência Operacional", "block_name": "Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0),
('b0000000-0000-0000-0000-000000000005', 'A empresa depende mais de estrutura do que de esforço.', 'likert', 50, true, 
  '{"category": "10. Consciência Operacional", "block_name": "Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}', 1.0);
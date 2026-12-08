
-- Deletar todas as respostas da sessão do cliente.teste@vanguard.com.br
DELETE FROM diagnostic_answers 
WHERE session_id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Resetar a sessão para o estado inicial
UPDATE diagnostic_sessions 
SET 
  status = 'not_started',
  current_block_id = NULL,
  current_question_index = 0,
  overall_score = NULL,
  maturity_level = NULL,
  started_at = NULL,
  completed_at = NULL,
  updated_at = now()
WHERE id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Resetar o campo diagnostic_completed_at na empresa
UPDATE companies 
SET diagnostic_completed_at = NULL
WHERE id = '18368327-0250-4ec9-9520-8b36a956f3ee';

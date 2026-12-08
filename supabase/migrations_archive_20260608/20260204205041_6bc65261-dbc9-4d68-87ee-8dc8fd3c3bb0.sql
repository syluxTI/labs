
-- Deletar respostas do diagnóstico
DELETE FROM diagnostic_answers 
WHERE session_id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Resetar sessão de diagnóstico
UPDATE diagnostic_sessions 
SET 
  status = 'not_started',
  started_at = NULL,
  completed_at = NULL,
  current_block_id = NULL,
  current_question_index = 0,
  overall_score = NULL,
  maturity_level = NULL,
  reviewed_at = NULL,
  reviewed_by = NULL
WHERE id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Resetar onboarding do usuário
DELETE FROM user_onboarding 
WHERE user_id = '1ee25e5a-cac9-4728-bffc-5897d3acd655';

-- Resetar campos da empresa
UPDATE companies 
SET 
  diagnostic_completed_at = NULL,
  onboarding_completed_at = NULL,
  devolutiva_completed_at = NULL,
  journey_status = 'onboarding'
WHERE id = '18368327-0250-4ec9-9520-8b36a956f3ee';

-- Deletar block_scores se existirem
DELETE FROM block_scores 
WHERE session_id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Deletar consulting_sessions (agendamentos) se existirem
DELETE FROM consulting_sessions 
WHERE company_id = '18368327-0250-4ec9-9520-8b36a956f3ee';

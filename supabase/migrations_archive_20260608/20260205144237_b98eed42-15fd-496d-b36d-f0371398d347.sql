
-- Reset diagnostic answers for the session
DELETE FROM diagnostic_answers 
WHERE session_id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Reset diagnostic session to initial state
UPDATE diagnostic_sessions 
SET status = 'not_started',
    current_block_id = NULL,
    current_question_index = 0,
    overall_score = NULL,
    maturity_level = NULL,
    started_at = NULL,
    completed_at = NULL,
    metadata = '{}',
    updated_at = now()
WHERE id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';

-- Reset onboarding to initial state
UPDATE user_onboarding
SET boas_vindas_completed = false,
    palavras_ceo_completed = false,
    modo_trabalho_completed = false,
    sobre_programa_completed = false,
    completed_at = NULL,
    updated_at = now()
WHERE user_id = '1ee25e5a-cac9-4728-bffc-5897d3acd655';

-- Reset company journey status
UPDATE companies
SET journey_status = 'onboarding',
    diagnostic_completed_at = NULL,
    devolutiva_completed_at = NULL,
    updated_at = now()
WHERE id = '18368327-0250-4ec9-9520-8b36a956f3ee';

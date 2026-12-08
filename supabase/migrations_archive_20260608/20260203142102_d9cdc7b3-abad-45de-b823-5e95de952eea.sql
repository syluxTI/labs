-- Deletar respostas do diagnóstico da sessão de teste
DELETE FROM diagnostic_answers WHERE session_id = '7544450b-03fb-4604-a78c-99b0fdacb2ed';

-- Resetar status da sessão para recomeçar
UPDATE diagnostic_sessions 
SET status = 'not_started', 
    current_block_id = NULL, 
    current_question_index = 0,
    started_at = NULL,
    completed_at = NULL,
    overall_score = NULL,
    maturity_level = NULL
WHERE id = '7544450b-03fb-4604-a78c-99b0fdacb2ed';
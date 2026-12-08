
-- Limpar TODOS os dados do Raio-x 360
DELETE FROM diagnostic_answers;
DELETE FROM diagnostic_block_scores;
DELETE FROM diagnostic_sessions;

-- Limpar TODAS as devolutivas agendadas
DELETE FROM consulting_sessions;

-- Resetar status de diagnóstico em todas as empresas
UPDATE companies SET diagnostic_completed_at = NULL, devolutiva_completed_at = NULL;

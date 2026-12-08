-- Limpar todas as respostas do diagnóstico da sessão atual
DELETE FROM diagnostic_answers 
WHERE session_id IN (
  SELECT id FROM diagnostic_sessions 
  WHERE company_id = 'c0000000-0000-0000-0000-000000000001'
);

-- Limpar todas as sessões de diagnóstico da empresa
DELETE FROM diagnostic_sessions 
WHERE company_id = 'c0000000-0000-0000-0000-000000000001';

-- Limpar block_scores se existirem
DELETE FROM block_scores 
WHERE session_id IN (
  SELECT id FROM diagnostic_sessions 
  WHERE company_id = 'c0000000-0000-0000-0000-000000000001'
);
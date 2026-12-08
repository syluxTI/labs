-- Limpar respostas e sessões para teste limpo
DELETE FROM diagnostic_answers 
WHERE session_id IN (
  SELECT id FROM diagnostic_sessions 
  WHERE company_id = 'c0000000-0000-0000-0000-000000000001'
);

DELETE FROM diagnostic_sessions 
WHERE company_id = 'c0000000-0000-0000-0000-000000000001';
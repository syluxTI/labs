
-- Deletar respostas do diagnóstico do usuário junior.hyller
DELETE FROM diagnostic_answers 
WHERE session_id = 'c35b6eb1-8c40-45cf-81e8-9b3e39ed1e97';

-- Deletar sessão do diagnóstico
DELETE FROM diagnostic_sessions 
WHERE id = 'c35b6eb1-8c40-45cf-81e8-9b3e39ed1e97';

-- Deletar agendamentos de consultoria (se houver)
DELETE FROM consulting_sessions 
WHERE company_id = '97c7d573-7598-459d-acb1-1aee3b6a03dc';

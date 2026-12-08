-- Limpar dados do usuário junior.hyller para teste completo

-- 1. Deletar respostas do diagnóstico
DELETE FROM diagnostic_answers WHERE session_id = '0e507354-cd70-4ed5-aa48-c92fbdf55f24';

-- 2. Deletar block_scores
DELETE FROM block_scores WHERE session_id = '0e507354-cd70-4ed5-aa48-c92fbdf55f24';

-- 3. Deletar sessão de diagnóstico
DELETE FROM diagnostic_sessions WHERE id = '0e507354-cd70-4ed5-aa48-c92fbdf55f24';

-- 4. Deletar onboarding
DELETE FROM user_onboarding WHERE user_id = 'd34e6483-582c-46af-bd62-1896d80f8f55';

-- 5. Deletar sessões de consultoria (devolutiva)
DELETE FROM consulting_sessions WHERE company_id = '97c7d573-7598-459d-acb1-1aee3b6a03dc';
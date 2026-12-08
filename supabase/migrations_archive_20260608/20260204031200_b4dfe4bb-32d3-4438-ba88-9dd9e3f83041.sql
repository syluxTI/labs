
-- Limpar dados de onboarding do usuário junior.hyller
DELETE FROM user_onboarding WHERE user_id = 'd34e6483-582c-46af-bd62-1896d80f8f55';

-- Limpar respostas de diagnóstico relacionadas à empresa do usuário
DELETE FROM diagnostic_answers WHERE session_id IN (
  SELECT ds.id FROM diagnostic_sessions ds
  JOIN profiles p ON ds.company_id = p.company_id
  WHERE p.id = 'd34e6483-582c-46af-bd62-1896d80f8f55'
);

-- Limpar sessões de diagnóstico
DELETE FROM diagnostic_sessions WHERE company_id IN (
  SELECT company_id FROM profiles WHERE id = 'd34e6483-582c-46af-bd62-1896d80f8f55'
);

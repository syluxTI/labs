
-- Reset user_onboarding para o usuário de teste
DELETE FROM user_onboarding 
WHERE user_id = 'd52c05aa-93af-45c9-bc23-c3ff37088784';

-- Reset diagnostic_answers para a empresa de teste
DELETE FROM diagnostic_answers 
WHERE session_id IN (
  SELECT id FROM diagnostic_sessions 
  WHERE company_id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
);

-- Reset block_scores para a empresa de teste
DELETE FROM block_scores 
WHERE session_id IN (
  SELECT id FROM diagnostic_sessions 
  WHERE company_id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
);

-- Reset diagnostic_sessions para a empresa de teste
DELETE FROM diagnostic_sessions 
WHERE company_id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

-- Reset consulting_sessions para a empresa de teste
DELETE FROM consulting_sessions 
WHERE company_id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

-- Reset timestamps na empresa
UPDATE companies 
SET 
  onboarding_completed_at = NULL,
  diagnostic_completed_at = NULL,
  devolutiva_completed_at = NULL,
  journey_status = 'onboarding'
WHERE id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

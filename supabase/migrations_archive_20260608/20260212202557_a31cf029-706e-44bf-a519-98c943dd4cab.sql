-- Create diagnostic session for the test company and mark as completed.
-- Gated on the test respondent existing in auth.users — em produção sempre
-- existe; num stack local fresco a inserção é simplesmente pulada.
INSERT INTO diagnostic_sessions (
  id, company_id, diagnostic_id, respondent_id, status,
  started_at, completed_at
)
SELECT
  gen_random_uuid(),
  'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  'a0000000-0000-0000-0000-000000000001',
  'd52c05aa-93af-45c9-bc23-c3ff37088784',
  'completed',
  now() - interval '1 day',
  now()
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = 'd52c05aa-93af-45c9-bc23-c3ff37088784');

-- Mark company diagnostic as completed (UPDATE no-ops if the row doesn't exist).
UPDATE companies
SET diagnostic_completed_at = now(),
    journey_status = 'active'
WHERE id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

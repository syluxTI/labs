
DELETE FROM diagnostic_answers WHERE session_id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';
DELETE FROM block_scores WHERE session_id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';
UPDATE diagnostic_sessions SET status = 'not_started', current_question_index = 0, current_block_id = NULL, started_at = NULL, completed_at = NULL, overall_score = NULL, maturity_level = NULL, reviewed_at = NULL, reviewed_by = NULL, metadata = '{}'::jsonb, notes = NULL WHERE id = 'adf8b5cf-d6a7-4f70-86f4-c80f165f58cc';
UPDATE companies SET diagnostic_completed_at = NULL WHERE id = '18368327-0250-4ec9-9520-8b36a956f3ee';

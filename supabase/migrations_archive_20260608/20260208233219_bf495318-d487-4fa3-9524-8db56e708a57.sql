
-- Clean up test user diagnostic data
DELETE FROM diagnostic_answers WHERE session_id IN ('adf8b5cf-d6a7-4f70-86f4-c80f165f58cc', 'e4abe31b-fc7d-4af5-b81d-49d7dda2cf0f');
DELETE FROM diagnostic_block_scores WHERE session_id IN ('adf8b5cf-d6a7-4f70-86f4-c80f165f58cc', 'e4abe31b-fc7d-4af5-b81d-49d7dda2cf0f');
DELETE FROM diagnostic_sessions WHERE id IN ('adf8b5cf-d6a7-4f70-86f4-c80f165f58cc', 'e4abe31b-fc7d-4af5-b81d-49d7dda2cf0f');
UPDATE companies SET diagnostic_completed_at = NULL WHERE id IN ('18368327-0250-4ec9-9520-8b36a956f3ee', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');

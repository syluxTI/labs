
-- Remove all diagnostic answers linked to Compliance questions
DELETE FROM diagnostic_answers 
WHERE question_id IN (SELECT id FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000001');

-- Remove all block scores for Compliance
DELETE FROM block_scores 
WHERE block_id = 'b0000000-0000-0000-0000-000000000001';

-- Remove all Compliance questions
DELETE FROM questions 
WHERE block_id = 'b0000000-0000-0000-0000-000000000001';

-- Remove the Compliance block itself
DELETE FROM blocks 
WHERE id = 'b0000000-0000-0000-0000-000000000001';

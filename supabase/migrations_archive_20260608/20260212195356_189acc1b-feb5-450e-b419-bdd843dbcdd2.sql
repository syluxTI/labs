-- Remove duplicate consultant record (no sessions attached)
DELETE FROM consultants WHERE id = '7be7f737-c0ef-42b1-abf8-99bd2ea47fe3';

-- Add unique constraint to prevent future duplicates
ALTER TABLE consultants ADD CONSTRAINT consultants_user_id_unique UNIQUE (user_id);
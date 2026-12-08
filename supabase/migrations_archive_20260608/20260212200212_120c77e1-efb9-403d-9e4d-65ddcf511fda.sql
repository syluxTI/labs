-- Delete consultant records with no sessions and no valid purpose
DELETE FROM consultants WHERE id = 'c131f134-78ed-46e6-8d3a-dbea954049f1'; -- Ravel Nava duplicate (no sessions, no user_id)
DELETE FROM consultants WHERE id = '031b6f2f-edf7-436d-adc3-149a795f5a9a'; -- "Consultor" ghost record (inactive, no sessions)

-- Deactivate non-consultant records that have sessions (can't delete)
UPDATE consultants SET is_active = false WHERE id = '4d997fd5-06f1-49c7-a3d1-54c29f4e77ba'; -- Ravel Nava (has 1 session)
UPDATE consultants SET is_active = false WHERE id = '7c58c4e8-13c5-4bd9-b6fa-0233dd703395'; -- beatriz.brleducacao (not a consultant)
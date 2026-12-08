
DELETE FROM diagnostic_answers 
WHERE session_id = 'c49ee0b6-f0cc-46b4-90f9-2cb8a47e04b1'
AND question_id IN (
  SELECT q.id FROM questions q
  JOIN blocks b ON q.block_id = b.id
  WHERE b.slug = 'processos'
);

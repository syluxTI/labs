-- 1. Deletar respostas das perguntas do bloco antigo de Marketing
DELETE FROM diagnostic_answers 
WHERE question_id IN (SELECT id FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000006');

-- 2. Deletar perguntas do bloco antigo de Marketing (genérico)
DELETE FROM questions WHERE block_id = 'b0000000-0000-0000-0000-000000000006';

-- 3. Deletar o bloco antigo de Marketing do Diagnóstico 360º
DELETE FROM blocks WHERE id = 'b0000000-0000-0000-0000-000000000006';

-- 4. Mover os 10 blocos corretos de Marketing para o Diagnóstico 360º
UPDATE blocks 
SET diagnostic_id = 'a0000000-0000-0000-0000-000000000001'
WHERE diagnostic_id = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

-- 5. Deletar o diagnóstico separado de Marketing (agora vazio)
DELETE FROM diagnostics WHERE id = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
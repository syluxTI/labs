-- Desativar o bloco de Compliance (não deletar, apenas desativar)
UPDATE blocks 
SET is_active = false 
WHERE slug = 'compliance';

-- Também desativar todas as perguntas do bloco de Compliance
UPDATE questions 
SET is_active = false 
WHERE block_id = (SELECT id FROM blocks WHERE slug = 'compliance');
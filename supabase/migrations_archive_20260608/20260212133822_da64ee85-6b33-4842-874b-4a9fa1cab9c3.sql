
-- 1. Remover Ricky completamente das tabelas públicas
DELETE FROM user_roles WHERE user_id = '02a5aea9-c5f2-4f12-8558-a467b06091b8';
DELETE FROM company_assignments WHERE user_id = '02a5aea9-c5f2-4f12-8558-a467b06091b8';
DELETE FROM company_team_members WHERE user_id = '02a5aea9-c5f2-4f12-8558-a467b06091b8';
DELETE FROM profiles WHERE id = '02a5aea9-c5f2-4f12-8558-a467b06091b8';

-- 2. Desativar Consultor Demo na tabela consultants (não aparece para clientes)
UPDATE consultants SET is_active = false WHERE id = '031b6f2f-edf7-436d-adc3-149a795f5a9a';

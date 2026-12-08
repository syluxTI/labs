
-- Remove the scheduled devolutiva for Empresa Cliente Teste
DELETE FROM consulting_sessions WHERE id = '6c6b4915-dc01-403d-8704-0638e28d1b74';

-- Deactivate the test consultant
UPDATE consultants SET is_active = false WHERE email = 'consultor.teste@vanguard.com.br';

-- Atribuir role de consultor / CS / Admin para usuários de produção. Cada
-- INSERT é condicional ao usuário existir em auth.users — em produção sempre
-- existe; num stack local fresco a inserção é simplesmente pulada.

INSERT INTO user_roles (user_id, role)
SELECT 'ced75e07-5b8b-4e9b-80e9-026de6dfc45b', 'consultant'
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = 'ced75e07-5b8b-4e9b-80e9-026de6dfc45b')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO user_roles (user_id, role)
SELECT '6117ab72-8240-401a-bd54-28d36ceef113', 'cs'
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '6117ab72-8240-401a-bd54-28d36ceef113')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO user_roles (user_id, role)
SELECT '4cef23cf-43b5-4582-af41-49da680056c6', 'admin'
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '4cef23cf-43b5-4582-af41-49da680056c6')
ON CONFLICT (user_id, role) DO NOTHING;
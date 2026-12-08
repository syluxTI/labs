-- Adicionar role admin ao usuário consultoria@brleducacao.com.br.
-- Conditional on the user existing so a fresh local Supabase stack
-- (which has no prod users) can apply the migration without an FK error.
INSERT INTO user_roles (user_id, role)
SELECT '3ae5e904-a6b4-4026-b659-6d110dd4b286', 'admin'
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '3ae5e904-a6b4-4026-b659-6d110dd4b286')
ON CONFLICT (user_id, role) DO NOTHING;
-- Criar empresa de teste para o usuário frank.costa@ouua.com.br
INSERT INTO companies (id, name, trading_name, segment, size, journey_status)
VALUES (
  'c0000000-0000-0000-0000-000000000001',
  'Tech Distribuidora',
  'Tech Distribuidora LTDA',
  'Distribuição',
  '31_50',
  'onboarding'
)
ON CONFLICT (id) DO NOTHING;

-- Vincular perfil à empresa
UPDATE profiles
SET company_id = 'c0000000-0000-0000-0000-000000000001'
WHERE email = 'frank.costa@ouua.com.br';

-- Adicionar role de cliente ao usuário
INSERT INTO user_roles (user_id, role)
SELECT id, 'client'
FROM profiles
WHERE email = 'frank.costa@ouua.com.br'
ON CONFLICT DO NOTHING;
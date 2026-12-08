
-- Criar empresa de teste para simulação do diagnóstico
INSERT INTO public.companies (
  id,
  name,
  trading_name,
  segment,
  size,
  journey_status,
  is_active
) VALUES (
  'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  'Empresa Teste Lovable Ltda',
  'Teste Lovable',
  'Tecnologia',
  'PME (11-50)',
  'active',
  true
) ON CONFLICT (id) DO NOTHING;

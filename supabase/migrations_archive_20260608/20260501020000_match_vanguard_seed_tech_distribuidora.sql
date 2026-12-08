-- ============================================================================
-- Seed: popula o perfil Match Vanguard da Tech Distribuidora (empresa de teste)
-- com dados realistas e publica, pra validar o fluxo end-to-end.
--
-- Idempotente: ON CONFLICT (company_id) atualiza se já existe.
-- ============================================================================

INSERT INTO public.match_vanguard_profiles (
  company_id,
  pitch,
  product_name,
  product_description,
  price_text,
  categories,
  looking_for,
  whatsapp_contact,
  email_contact,
  website,
  instagram,
  is_published
)
SELECT
  c.id,
  'Distribuição B2B de eletrônicos com logística própria no Sudeste',
  'Distribuição de eletrônicos B2B',
  'Atendemos lojistas com mix completo de eletrônicos, prazo curto de entrega e condições especiais para parceiros recorrentes. Operação ativa em SP, RJ, MG e ES.',
  'Pedido mínimo R$ 5.000',
  ARRAY['varejo','distribuicao','b2b','eletronicos'],
  'Parcerias com lojas de varejo, marketplaces e revendedores no Sudeste',
  '11999990001',
  'contato@techdistribuidora.com.br',
  COALESCE(NULLIF(c.website, ''), 'https://techdistribuidora.com.br'),
  COALESCE(NULLIF(c.instagram_handle, ''), 'techdistribuidora'),
  true
FROM shared.companies c
WHERE c.name ILIKE '%Tech Distribuidora%'
   OR c.trading_name ILIKE '%Tech Distribuidora%'
ON CONFLICT (company_id) DO UPDATE SET
  pitch = EXCLUDED.pitch,
  product_name = EXCLUDED.product_name,
  product_description = EXCLUDED.product_description,
  price_text = EXCLUDED.price_text,
  categories = EXCLUDED.categories,
  looking_for = EXCLUDED.looking_for,
  whatsapp_contact = EXCLUDED.whatsapp_contact,
  email_contact = EXCLUDED.email_contact,
  website = EXCLUDED.website,
  instagram = EXCLUDED.instagram,
  is_published = true,
  unpublished_at = NULL;

-- Local-only seed data. Auto-run by `supabase db reset` and on first
-- `supabase start`. NEVER applied to production.
--
-- Provisions an admin user usable straight after a fresh local stack:
--   email:    admin.teste@vanguard.com.br
--   password: admin.teste
--
-- The admin lands in the Vanguard staff portal via /login and reaches
-- /maestro/admin/* without going through the /maestro/login code gate.
-- Also seeds one active maestro event (TESTE123) so the /maestro/login
-- code-gate flow can be exercised locally without manually creating one.

-- The seed runs with a bare search_path. The prod role-sync trigger
-- public.handle_staff_role_assigned (fired when the seed writes roles) does an
-- unqualified INSERT INTO staff_profiles and sets no search_path of its own, so
-- it inherits this session's path. `public` resolves that; `extensions` covers
-- the pgcrypto (crypt/gen_salt) calls below.
SET search_path TO public, shared, extensions, pg_temp;

-- 1. Auth user. Standard supabase pattern: insert directly into auth.users
--    with bcrypt hash via pgcrypto's crypt(). instance_id is the default
--    '00000000-0000-0000-0000-000000000000' that supabase-auth uses when
--    no SAML/multi-tenancy is configured.
INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated', 'admin.teste@vanguard.com.br',
  extensions.crypt('admin.teste', extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Admin Teste"}'::jsonb,
  '', '', '', '',
  false, false
)
ON CONFLICT (id) DO NOTHING;

-- 2. Email-provider identity. Required by GoTrue for password sign-in;
--    supabase signup normally creates this but seed inserts skip the API.
INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
)
VALUES (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  jsonb_build_object(
    'sub', '11111111-1111-4111-8111-111111111111'::text,
    'email', 'admin.teste@vanguard.com.br',
    'email_verified', true
  ),
  'email',
  'admin.teste@vanguard.com.br',
  now(), now(), now()
)
ON CONFLICT (provider, provider_id) DO NOTHING;

-- 3. Vanguard profile + admin role. Direto em shared.profiles: a view
--    public.profiles tem INSTEAD OF trigger (Fase 3 TI-390) e não aceita
--    ON CONFLICT.
INSERT INTO shared.profiles (id, email, full_name, is_active)
VALUES ('11111111-1111-4111-8111-111111111111', 'admin.teste@vanguard.com.br', 'Admin Teste', true)
ON CONFLICT (id) DO NOTHING;

-- BRL-335: roles vivem em shared.user_roles_v2 (as tabelas v1 foram arquivadas).
INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('11111111-1111-4111-8111-111111111111', 'vanguard', 'admin')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 4. Maestro role + product entitlement so MaestroLayout grants access.
INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('11111111-1111-4111-8111-111111111111', 'maestro', 'admin')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 5. Plan catalog. The schema-only baseline ships shared.product_plans empty.
--    company_entitlements.plan_id (Fase 2 TI-390) tem FK para product_plans —
--    o catálogo precisa existir antes de qualquer entitlement.
INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete) VALUES
  ('vanguard:standard',  'vanguard', 'Vanguard Standard',  'standard',   NULL, true),
  ('core:standard',      'core',     'Core Standard',      'standard',   NULL, true),
  ('maestro:event',      'maestro',  'Maestro Event',      'event',      1,    false),
  ('maestro:pro',        'maestro',  'Maestro Pro',        'pro',        1,    true),
  ('maestro:business',   'maestro',  'Maestro Business',   'business',   2,    true),
  ('maestro:enterprise', 'maestro',  'Maestro Enterprise', 'enterprise', NULL, true),
  ('match:standard',     'match',    'Match Standard',     'standard',   NULL, true),
  ('atlas:standard',     'atlas',    'Atlas Standard',     'standard',   NULL, true),
  ('salus:standard',     'salus',    'Salus Standard',     'standard',   NULL, true)
ON CONFLICT (id) DO NOTHING;

-- (Fase 2 TI-390) O admin não precisa de entitlement: staff interno tem
-- bypass em has_product_access/get_my_products, e a role maestro admin acima
-- cobre o portal.

-- 6. One active local test event so /maestro/login's code gate has something
--    to validate against. Code: TESTE123.
INSERT INTO maestro.enrollment_events (id, slug, name, access_code, active, created_by)
VALUES (
  '33333333-3333-4333-8333-333333333333',
  'teste-local',
  'Evento de Teste Local',
  'TESTE123',
  true,
  '11111111-1111-4111-8111-111111111111'
)
ON CONFLICT (id) DO NOTHING;

-- ===========================================================================
-- 6. BRL Match local fixtures.
--    Provisions a client (cliente.teste) plus a second company to interact
--    with, so the Match product is exercisable end-to-end on a fresh stack:
--      cliente.teste@vanguard.com.br / cliente.teste  -> Tech Distribuidora
--      parceiro.teste@vanguard.com.br / parceiro.teste -> Fontes Media
--    Both get the `match` entitlement. Fontes already sent Tech a pending
--    match, so cliente.teste lands on a populated /match dashboard.
-- ===========================================================================

-- 6.0 Reference data the schema-only baseline doesn't carry.
INSERT INTO match.industries (id, name, name_normalized) VALUES
  ('a0000000-0000-0000-0000-0000000000a1', 'Tecnologia', 'tecnologia'),
  ('a0000000-0000-0000-0000-0000000000a2', 'Marketing', 'marketing')
ON CONFLICT (id) DO NOTHING;

-- 6.1 Companies. cnpj guarda só dígitos (14), formato canônico imposto pela
-- constraint companies_cnpj_format_chk.
-- Tech Distribuidora usa um journey_status CANÔNICO (ver src/lib/journey-status.ts):
-- 'devolutiva_awaiting_schedule' destrava onboarding + diagnóstico no portal do
-- cliente e deixa a Devolutiva disponível para agendar. ('active' não pertence à
-- pipeline canônica → helpers de jornada retornam false → sidebar toda trancada.)
INSERT INTO shared.companies (id, name, trading_name, segment, cnpj, journey_status, is_active) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'Tech Distribuidora', 'Tech Distribuidora LTDA', 'Distribuição de eletrônicos', NULL,             'devolutiva_awaiting_schedule', true),
  ('c0000000-0000-0000-0000-000000000002', 'Fontes Media',       'Fontes Media LTDA',       'Agência de marketing',        NULL,             'active', true),
  ('c0000000-0000-0000-0000-000000000003', 'Café Aurora',        'Café Aurora ME',          'Alimentação',                 '11444777000161', 'active', true)
ON CONFLICT (id) DO NOTHING;

-- 6.2 Auth users (same direct-insert pattern as the admin above).
INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
) VALUES
  ('00000000-0000-0000-0000-000000000000', 'c1111111-1111-4111-8111-111111111111',
   'authenticated', 'authenticated', 'cliente.teste@vanguard.com.br',
   extensions.crypt('cliente.teste', extensions.gen_salt('bf')),
   now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Cliente Teste"}'::jsonb,
   '', '', '', '', false, false),
  ('00000000-0000-0000-0000-000000000000', 'c2222222-2222-4222-8222-222222222222',
   'authenticated', 'authenticated', 'parceiro.teste@vanguard.com.br',
   extensions.crypt('parceiro.teste', extensions.gen_salt('bf')),
   now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Parceiro Teste"}'::jsonb,
   '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

-- 6.3 Email identities (GoTrue password sign-in).
INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES
  ('c1111111-1111-4111-8111-1111111111aa', 'c1111111-1111-4111-8111-111111111111',
   jsonb_build_object('sub', 'c1111111-1111-4111-8111-111111111111'::text, 'email', 'cliente.teste@vanguard.com.br', 'email_verified', true),
   'email', 'cliente.teste@vanguard.com.br', now(), now(), now()),
  ('c2222222-2222-4222-8222-2222222222aa', 'c2222222-2222-4222-8222-222222222222',
   jsonb_build_object('sub', 'c2222222-2222-4222-8222-222222222222'::text, 'email', 'parceiro.teste@vanguard.com.br', 'email_verified', true),
   'email', 'parceiro.teste@vanguard.com.br', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

-- 6.4 Profiles + pertença (Fase 3 TI-390: profiles não tem mais company_id;
--     o vínculo usuário↔empresa é linha em shared.users_companies).
INSERT INTO shared.profiles (id, email, full_name, is_active) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'cliente.teste@vanguard.com.br',  'Cliente Teste',  true),
  ('c2222222-2222-4222-8222-222222222222', 'parceiro.teste@vanguard.com.br', 'Parceiro Teste', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'c1111111-1111-4111-8111-111111111111'),
  ('c0000000-0000-0000-0000-000000000002', 'c2222222-2222-4222-8222-222222222222')
ON CONFLICT (company_id, user_id) DO NOTHING;

-- 6.5 Client role + match entitlement for both.
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'vanguard', 'client'),
  ('c2222222-2222-4222-8222-222222222222', 'vanguard', 'client')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- (Fase 2 TI-390) Acesso é por empresa: entitlements das empresas dos dois.
INSERT INTO shared.company_entitlements (company_id, product, plan_id, status) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'match', 'match:standard', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'atlas', 'atlas:standard', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'salus', 'salus:standard', 'active'),
  ('c0000000-0000-0000-0000-000000000002', 'match', 'match:standard', 'active')
ON CONFLICT (company_id, product) DO NOTHING;

-- 6.6 Published Match profiles for both companies.
-- referral_code is supplied explicitly: the trg_set_referral_code trigger runs
-- with search_path=match,pg_temp and its gen_random_bytes() call can't resolve
-- pgcrypto from there. Setting the code up front short-circuits that path.
INSERT INTO match.profiles (
  id, company_id, display_name, pitch, categories, looking_for,
  place_ra, industry_id, is_published, whatsapp_contact, email_contact, website, instagram, referral_code
) VALUES
  ('b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
   'Tech Distribuidora',
   'Distribuição B2B de eletrônicos com logística própria no Centro-Oeste.',
   ARRAY['varejo','distribuicao','b2b','eletronicos'],
   'Parcerias com lojas de varejo, marketplaces e revendedores.',
   'Sudoeste/Octogonal', 'a0000000-0000-0000-0000-0000000000a1', true,
   '61992400376', 'contato@techdistribuidora.com.br', 'techdistribuidora.com.br', 'techdistribuidora', 'TECHDIST'),
  ('b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002',
   'Fontes Media',
   'Agência de marketing de performance focada em aquisição para e-commerce.',
   ARRAY['marketing','trafego-pago','conteudo','b2b'],
   'Empresas de tecnologia e distribuição que querem escalar aquisição.',
   'Asa Sul', 'a0000000-0000-0000-0000-0000000000a2', true,
   '61998887766', 'contato@fontesmedia.com.br', 'fontesmedia.com.br', 'fontesmedia', 'FONTESMD')
ON CONFLICT (id) DO NOTHING;

-- 6.7 A couple of products for the company cliente.teste will browse.
INSERT INTO match.profile_products (id, profile_id, name, description, price, category, sort_order, status) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002',
   'Gestão de Tráfego Pago', 'Campanhas em Meta e Google Ads com gestão semanal e relatórios.', 2500, 'Serviço', 0, 'active'),
  ('d0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002',
   'Produção de Conteúdo', 'Pacote mensal de criativos e social media para e-commerce.', 1800, 'Serviço', 1, 'active')
ON CONFLICT (id) DO NOTHING;

-- 6.7b Terceira empresa de teste — Verde Logística (parceiro2.teste).
--      Sem matches pré-existentes: serve pra testar o fluxo de dar match do
--      zero (Tech ↔ Fontes já nascem com interação via 6.8).
INSERT INTO shared.companies (id, name, trading_name, segment, journey_status, is_active) VALUES
  ('c0000000-0000-0000-0000-000000000003', 'Verde Logística', 'Verde Logística LTDA', 'Logística e transporte', 'active', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
) VALUES
  ('00000000-0000-0000-0000-000000000000', 'c3333333-3333-4333-8333-333333333333',
   'authenticated', 'authenticated', 'parceiro2.teste@vanguard.com.br',
   extensions.crypt('parceiro2.teste', extensions.gen_salt('bf')),
   now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Parceiro Teste 2"}'::jsonb,
   '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES
  ('c3333333-3333-4333-8333-3333333333aa', 'c3333333-3333-4333-8333-333333333333',
   jsonb_build_object('sub', 'c3333333-3333-4333-8333-333333333333'::text, 'email', 'parceiro2.teste@vanguard.com.br', 'email_verified', true),
   'email', 'parceiro2.teste@vanguard.com.br', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active) VALUES
  ('c3333333-3333-4333-8333-333333333333', 'parceiro2.teste@vanguard.com.br', 'Parceiro Teste 2', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('c0000000-0000-0000-0000-000000000003', 'c3333333-3333-4333-8333-333333333333')
ON CONFLICT (company_id, user_id) DO NOTHING;

INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('c3333333-3333-4333-8333-333333333333', 'vanguard', 'client')
ON CONFLICT (user_id, product, role) DO NOTHING;

INSERT INTO shared.company_entitlements (company_id, product, plan_id, status) VALUES
  ('c0000000-0000-0000-0000-000000000003', 'match', 'match:standard', 'active')
ON CONFLICT (company_id, product) DO NOTHING;

INSERT INTO match.profiles (
  id, company_id, display_name, pitch, categories, looking_for,
  place_ra, industry_id, is_published, whatsapp_contact, email_contact, website, instagram, referral_code
) VALUES
  ('b0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003',
   'Verde Logística',
   'Transporte e logística B2B com frota própria e entregas no DF e entorno.',
   ARRAY['logistica','transporte','b2b','entregas'],
   'Distribuidoras, e-commerces e indústrias que precisam de entrega rápida.',
   'Taguatinga', 'a0000000-0000-0000-0000-0000000000a1', true,
   '61997776655', 'contato@verdelogistica.com.br', 'verdelogistica.com.br', 'verdelogistica', 'VERDELOG')
ON CONFLICT (id) DO NOTHING;

INSERT INTO match.profile_products (id, profile_id, name, description, price, category, sort_order, status) VALUES
  ('d0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000003',
   'Entrega Expressa DF', 'Coleta e entrega no mesmo dia em todo o Distrito Federal.', 120, 'Logística e Transporte', 0, 'active'),
  ('d0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000003',
   'Armazenagem e Fulfillment', 'Estoque, separação e expedição pra e-commerce.', 3500, 'Logística e Transporte', 1, 'active')
ON CONFLICT (id) DO NOTHING;

-- 6.8 Fontes Media sends Tech Distribuidora a pending match, so cliente.teste
--     opens the dashboard with a "Match pendente" to respond to.
INSERT INTO match.interests (
  id, from_company_id, to_company_id, from_user_id, status, listing_id, created_at
) VALUES (
  'e0000000-0000-0000-0000-000000000001',
  'c0000000-0000-0000-0000-000000000002',
  'c0000000-0000-0000-0000-000000000001',
  'c2222222-2222-4222-8222-222222222222',
  'pending',
  'd0000000-0000-0000-0000-000000000001',
  now()
)
ON CONFLICT (id) DO NOTHING;

-- ===========================================================================
-- 7. Produtos-por-empresa: fixture multi-empresa pra exercitar o grid de
--    /produtos escopado por empresa ativa (get_company_products = produtos do
--    DONO da empresa). Faz cliente.teste pertencer a UMA empresa com
--    conjuntos de produtos DIFERENTES, reproduzindo o cenário em um login:
--
--      Tech Distribuidora (primária) -> vanguard, maestro, core, match, atlas
--      Fontes Media                  -> só vanguard
--
--    Ao logar como cliente.teste@vanguard.com.br / cliente.teste:
--      1. O switcher de empresa aparece (1 empresa).
--      2. Tech Distribuidora mostra todos os cards liberados do cliente.
--      3. Trocar p/ Fontes Media -> só Vanguard fica; o resto fica travado.
--
--    NB: o seed roda DEPOIS das migrações; as linhas de pertença entram
--    explícitas aqui para ficar determinístico.
-- ===========================================================================

-- 7.1 Entitlements da Tech Distribuidora (Fases 2–3 TI-390: acesso é
--     users_companies ⋈ company_entitlements; get_my_products/hasProduct
--     derivam daqui). match/atlas/salus já vieram na seção 6.5; a Fontes
--     fica só com match — trocar de empresa trava os outros cards.
INSERT INTO shared.company_entitlements (company_id, product, plan_id, status) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'vanguard', 'vanguard:standard', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'maestro',  'maestro:event',     'active'),
  ('c0000000-0000-0000-0000-000000000001', 'core',     'core:standard',     'active')
ON CONFLICT (company_id, product) DO NOTHING;

-- 7.2 Pertença já criada na seção 6.4 (users_companies).

-- ===========================================================================
-- 8. Usuário CS (Customer Success) pra atribuição automática ao liberar CORE.
--    grant_product_access('core') chama core.pick_next_cs(); sem nenhum CS no
--    pool a RPC estoura "Nenhum CS disponível para atribuição automática".
--    O pool exige role 'cs' + is_active_core = true E EXCLUI e-mails de teste
--    (`%.teste@vanguard.com.br`, `cs.teste@%`, ...), por isso o domínio brl.dev.
--      email:    cs.local@brl.dev
--      password: cs.local
-- ===========================================================================
INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
) VALUES (
  '00000000-0000-0000-0000-000000000000', 'c5000000-0000-4000-8000-0000000000c5',
  'authenticated', 'authenticated', 'cs.local@brl.dev',
  extensions.crypt('cs.local', extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"CS Local"}'::jsonb,
  '', '', '', '', false, false
) ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES (
  'c5000000-0000-4000-8000-0000000000aa', 'c5000000-0000-4000-8000-0000000000c5',
  jsonb_build_object('sub', 'c5000000-0000-4000-8000-0000000000c5'::text, 'email', 'cs.local@brl.dev', 'email_verified', true),
  'email', 'cs.local@brl.dev', now(), now(), now()
) ON CONFLICT (provider, provider_id) DO NOTHING;

-- is_active_core = true é exigido pelo pick_next_cs (default já é true, mas
-- deixamos explícito). Sem company_id: CS é equipe interna, não cliente.
INSERT INTO shared.profiles (id, email, full_name, is_active, is_active_core)
VALUES ('c5000000-0000-4000-8000-0000000000c5', 'cs.local@brl.dev', 'CS Local', true, true)
ON CONFLICT (id) DO UPDATE SET is_active = true, is_active_core = true;

INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('c5000000-0000-4000-8000-0000000000c5', 'vanguard', 'cs')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- ===========================================================================
-- 8b. Segundo usuário CS — permite testar fluxos com CSs distintos (ex.:
--     bloqueios de horário criados por CSs diferentes). Fica FORA do
--     core.cs_pool de propósito, para não alterar a rotação do
--     pick_next_cs() nos testes de atribuição automática.
--       email:    cs2.local@brl.dev
--       password: cs2.local
-- ===========================================================================
INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
) VALUES (
  '00000000-0000-0000-0000-000000000000', 'c5000000-0000-4000-8000-0000000000c6',
  'authenticated', 'authenticated', 'cs2.local@brl.dev',
  extensions.crypt('cs2.local', extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"CS Local 2"}'::jsonb,
  '', '', '', '', false, false
) ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES (
  'c5000000-0000-4000-8000-0000000000ab', 'c5000000-0000-4000-8000-0000000000c6',
  jsonb_build_object('sub', 'c5000000-0000-4000-8000-0000000000c6'::text, 'email', 'cs2.local@brl.dev', 'email_verified', true),
  'email', 'cs2.local@brl.dev', now(), now(), now()
) ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active, is_active_core)
VALUES ('c5000000-0000-4000-8000-0000000000c6', 'cs2.local@brl.dev', 'CS Local 2', true, true)
ON CONFLICT (id) DO UPDATE SET is_active = true, is_active_core = true;

INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('c5000000-0000-4000-8000-0000000000c6', 'vanguard', 'cs')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- ===========================================================================
-- 8c. Consultora do pool de entrevistas do dono (CORE). As edge functions
--     core-get-cs-availability (com engagement_id) e core-book-dono-interview
--     distribuem o host por carga entre core.cs_pool (BRL-287). Esta usuária
--     entra no pool na seção 13.3 junto do cs.local — dois membros permitem
--     testar a rotação por carga localmente.
--       email:    renataoliveira@brleducacao.com.br
--       password: renata.local
-- ===========================================================================
INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
) VALUES (
  '00000000-0000-0000-0000-000000000000', 'cd000000-0000-4000-8000-0000000000d1',
  'authenticated', 'authenticated', 'renataoliveira@brleducacao.com.br',
  extensions.crypt('renata.local', extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Renata Oliveira"}'::jsonb,
  '', '', '', '', false, false
) ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES (
  'cd000000-0000-4000-8000-0000000000da', 'cd000000-0000-4000-8000-0000000000d1',
  jsonb_build_object('sub', 'cd000000-0000-4000-8000-0000000000d1'::text, 'email', 'renataoliveira@brleducacao.com.br', 'email_verified', true),
  'email', 'renataoliveira@brleducacao.com.br', now(), now(), now()
) ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active, is_active_core)
VALUES ('cd000000-0000-4000-8000-0000000000d1', 'renataoliveira@brleducacao.com.br', 'Renata Oliveira', true, true)
ON CONFLICT (id) DO UPDATE SET is_active = true, is_active_core = true;

-- Role 'consultant' espelha o critério de prod do pool de entrevistas do
-- dono (migração brl287: role consultant + GCal conectado + is_active_core).
INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('cd000000-0000-4000-8000-0000000000d1', 'vanguard', 'consultant')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- ===========================================================================
-- 9. Carteira de empresas variada (popula listas de admin/diretor/CS).
--    Empresas SINTÉTICAS — nada copiado de produção. journey_status cobre
--    vários estágios do funil pra exercitar filtros e dashboards.
-- ===========================================================================
INSERT INTO shared.companies (id, name, trading_name, segment, journey_status, is_active) VALUES
  ('ce000000-0000-4000-8000-000000000001', 'Padaria Pão Nosso',     'Pão Nosso Alimentos LTDA',  'Alimentação e food service',  'lead',                  true),
  ('ce000000-0000-4000-8000-000000000002', 'Studio Bem-Estar',      'Bem-Estar Saúde LTDA',      'Saúde e estética',            'onboarding',            true),
  ('ce000000-0000-4000-8000-000000000003', 'Oficina TorqueMax',     'TorqueMax Automotiva LTDA', 'Serviços automotivos',        'active',                true),
  ('ce000000-0000-4000-8000-000000000004', 'Contabilidade Cifrão',  'Cifrão Contabilidade ME',   'Serviços contábeis',          'devolutiva_scheduled',  true),
  ('ce000000-0000-4000-8000-000000000005', 'EduFuturo Cursos',      'EduFuturo Educação LTDA',   'Educação e cursos',           'action_plan_kr2_doing', true),
  ('ce000000-0000-4000-8000-000000000006', 'ModaViva Confecções',   'ModaViva Confecções LTDA',  'Moda e vestuário',            'churn_risk',            true)
ON CONFLICT (id) DO NOTHING;

-- ===========================================================================
-- 10. Catálogo do Diagnóstico Vanguard (template + 5 pilares + perguntas).
--     As migrações só CRIAM as tabelas; o catálogo fica vazio localmente, então
--     o fluxo de diagnóstico não tem o que renderizar sem isto. O template usa o
--     id a0000000-…-0001 que o app/edge-function (seed-test-answers) espera.
--     Conteúdo das perguntas é genérico de gestão (não é dado pessoal).
-- ===========================================================================
-- IMPORTANTE: o slug DEVE ser 'diagnostico-360' — é o que o frontend procura
-- (useDiagnosticBlocks / useUserDiagnosticSession fazem .single() por este slug;
-- um slug divergente dá 406/PGRST116 e trava o dashboard). Espelha a produção.
INSERT INTO vanguard.diagnostic_templates (id, name, slug, description, version, is_active) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Diagnóstico 360º',
   'diagnostico-360', 'Diagnóstico organizacional dos 5 pilares: Pessoas, Financeiro, Vendas, Processos e Marketing.',
   '1.0', true)
ON CONFLICT (id) DO NOTHING;

-- 10.1 Blocos/pilares (nomes e ícones espelham os pilares reais da metodologia).
INSERT INTO vanguard.diagnostic_blocks (id, diagnostic_id, name, slug, description, icon, order_index, weight) VALUES
  ('bb000000-0000-4000-8000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Gestão de Pessoas',              'pessoas',    'Estratégia, cultura, liderança e desenvolvimento de pessoas.', 'Users',      1, 1.0),
  ('bb000000-0000-4000-8000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Diagnóstico Financeiro',         'financeiro', 'Controles, fluxo de caixa, rentabilidade e planejamento.',     'Wallet',     2, 1.0),
  ('bb000000-0000-4000-8000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Diagnóstico de Vendas/Comercial','vendas',     'Direção comercial, geração de demanda e previsibilidade.',     'TrendingUp', 3, 1.0),
  ('bb000000-0000-4000-8000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diagnóstico de Processos',       'processos',  'Estrutura operacional, padronização e dependência de pessoas.','Settings',   4, 1.0),
  ('bb000000-0000-4000-8000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Diagnóstico de Marketing',       'marketing',  'Clareza estratégica, geração de demanda e integração c/ vendas.','📣',         5, 1.0)
ON CONFLICT (id) DO NOTHING;

-- 10.2 Perguntas (mix de input_type: single_choice/choice usam config.options;
--      likert é escala 1–5). ~2–3 por bloco — o bastante pra testar o fluxo.
INSERT INTO vanguard.diagnostic_questions (id, block_id, text, input_type, order_index, weight, config) VALUES
  -- Pessoas
  ('bc000000-0000-4000-8000-000000000001', 'bb000000-0000-4000-8000-000000000001', 'Tempo de atuação da empresa',                       'single_choice', 1, 1.0, '{"options":["Menos de 2 anos","De 2 a 5 anos","De 6 a 10 anos","Mais de 10 anos"]}'::jsonb),
  ('bc000000-0000-4000-8000-000000000002', 'bb000000-0000-4000-8000-000000000001', 'Número total de colaboradores',                      'single_choice', 2, 1.0, '{"options":["Até 10 colaboradores","De 11 a 30 colaboradores","De 31 a 100 colaboradores","Mais de 100 colaboradores"]}'::jsonb),
  ('bc000000-0000-4000-8000-000000000003', 'bb000000-0000-4000-8000-000000000001', 'A liderança é bem definida e estruturada.',          'likert',        3, 1.0, '{}'::jsonb),
  -- Financeiro
  ('bc000000-0000-4000-8000-000000000004', 'bb000000-0000-4000-8000-000000000002', 'A empresa possui um método estruturado de controle financeiro.', 'choice', 1, 1.0, '{"options":["planilha","simples","sistemas"]}'::jsonb),
  ('bc000000-0000-4000-8000-000000000005', 'bb000000-0000-4000-8000-000000000002', 'O fluxo de caixa é acompanhado de perto.',           'likert',        2, 1.0, '{}'::jsonb),
  -- Vendas
  ('bc000000-0000-4000-8000-000000000006', 'bb000000-0000-4000-8000-000000000003', 'Existe meta clara de faturamento.',                  'likert',        1, 1.0, '{}'::jsonb),
  ('bc000000-0000-4000-8000-000000000007', 'bb000000-0000-4000-8000-000000000003', 'O time comercial tem previsibilidade de vendas.',    'likert',        2, 1.0, '{}'::jsonb),
  -- Processos
  ('bc000000-0000-4000-8000-000000000008', 'bb000000-0000-4000-8000-000000000004', 'O caminho do cliente é claro do início ao fim.',     'likert',        1, 1.0, '{}'::jsonb),
  ('bc000000-0000-4000-8000-000000000009', 'bb000000-0000-4000-8000-000000000004', 'Os processos estão documentados e padronizados.',    'likert',        2, 1.0, '{}'::jsonb),
  -- Marketing
  ('bc000000-0000-4000-8000-00000000000a', 'bb000000-0000-4000-8000-000000000005', 'Existe objetivo de marketing alinhado ao crescimento.','likert',      1, 1.0, '{}'::jsonb),
  ('bc000000-0000-4000-8000-00000000000b', 'bb000000-0000-4000-8000-000000000005', 'O marketing gera demanda previsível para vendas.',   'likert',        2, 1.0, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 10.3 Uma sessão CONCLUÍDA pra Tech Distribuidora (empresa primária do
--      cliente.teste), respondida pelo próprio cliente.teste. Dá um diagnóstico
--      com resultado pronto pra abrir a devolutiva/resultados.
INSERT INTO vanguard.diagnostic_sessions (
  id, company_id, diagnostic_id, respondent_id, status,
  overall_score, maturity_level, started_at, completed_at
) VALUES (
  'bd000000-0000-4000-8000-000000000001',
  'c0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'c1111111-1111-4111-8111-111111111111',
  'completed',
  3.5, 'definido', now() - interval '2 days', now() - interval '1 day'
)
ON CONFLICT (id) DO NOTHING;

-- 10.4 Respostas da sessão (value em jsonb; likert também grava raw_score).
INSERT INTO vanguard.diagnostic_answers (id, session_id, question_id, value, raw_score) VALUES
  ('be000000-0000-4000-8000-000000000001', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000001', to_jsonb('De 2 a 5 anos'::text),            NULL),
  ('be000000-0000-4000-8000-000000000002', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000002', to_jsonb('De 11 a 30 colaboradores'::text), NULL),
  ('be000000-0000-4000-8000-000000000003', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000003', to_jsonb(4),                                4),
  ('be000000-0000-4000-8000-000000000004', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000004', to_jsonb('planilha'::text),                 NULL),
  ('be000000-0000-4000-8000-000000000005', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000005', to_jsonb(3),                                3),
  ('be000000-0000-4000-8000-000000000006', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000006', to_jsonb(4),                                4),
  ('be000000-0000-4000-8000-000000000007', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000007', to_jsonb(3),                                3),
  ('be000000-0000-4000-8000-000000000008', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000008', to_jsonb(3),                                3),
  ('be000000-0000-4000-8000-000000000009', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-000000000009', to_jsonb(4),                                4),
  ('be000000-0000-4000-8000-00000000000a', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-00000000000a', to_jsonb(4),                                4),
  ('be000000-0000-4000-8000-00000000000b', 'bd000000-0000-4000-8000-000000000001', 'bc000000-0000-4000-8000-00000000000b', to_jsonb(3),                                3)
ON CONFLICT (id) DO NOTHING;

-- 10.5 cliente.teste já passou pelo onboarding (pula os modais de boas-vindas).
INSERT INTO vanguard.user_onboarding (
  user_id, boas_vindas_completed, palavras_ceo_completed,
  modo_trabalho_completed, sobre_programa_completed, completed_at
) VALUES (
  'c1111111-1111-4111-8111-111111111111', true, true, true, true, now()
)
ON CONFLICT (user_id) DO NOTHING;

-- ===========================================================================
-- 11. Maestro: dois alunos matriculados no evento TESTE123, com perfil de
--     negócio e algumas submissões de atividade — pra exercitar a visão de
--     participante e o painel admin do Maestro com dados reais de jornada.
--     Usuários DEDICADOS (não o cliente.teste) pra não colidir com o trigger
--     trg_event_xor_paid (evento grátis × assinatura paga).
-- ===========================================================================
INSERT INTO auth.users (
  instance_id, id, aud, role, email,
  encrypted_password, email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_super_admin, is_sso_user
) VALUES
  ('00000000-0000-0000-0000-000000000000', 'af000000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'aluno1.teste@vanguard.com.br',
   extensions.crypt('aluno1.teste', extensions.gen_salt('bf')),
   now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Aluno Teste 1"}'::jsonb,
   '', '', '', '', false, false),
  ('00000000-0000-0000-0000-000000000000', 'af000000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'aluno2.teste@vanguard.com.br',
   extensions.crypt('aluno2.teste', extensions.gen_salt('bf')),
   now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Aluno Teste 2"}'::jsonb,
   '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
) VALUES
  ('af000000-0000-4000-8000-0000000000a1', 'af000000-0000-4000-8000-000000000001',
   jsonb_build_object('sub', 'af000000-0000-4000-8000-000000000001'::text, 'email', 'aluno1.teste@vanguard.com.br', 'email_verified', true),
   'email', 'aluno1.teste@vanguard.com.br', now(), now(), now()),
  ('af000000-0000-4000-8000-0000000000a2', 'af000000-0000-4000-8000-000000000002',
   jsonb_build_object('sub', 'af000000-0000-4000-8000-000000000002'::text, 'email', 'aluno2.teste@vanguard.com.br', 'email_verified', true),
   'email', 'aluno2.teste@vanguard.com.br', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, phone, is_active) VALUES
  ('af000000-0000-4000-8000-000000000001', 'aluno1.teste@vanguard.com.br', 'Aluno Teste 1', '61990000001', true),
  ('af000000-0000-4000-8000-000000000002', 'aluno2.teste@vanguard.com.br', 'Aluno Teste 2', '61990000002', true)
ON CONFLICT (id) DO NOTHING;

-- BRL-335: maestro 'student' virou 'client' no vocabulário v2.
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('af000000-0000-4000-8000-000000000001', 'maestro', 'client'),
  ('af000000-0000-4000-8000-000000000002', 'maestro', 'client')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- Empresa do aluno (BRL-223 Fase 2b: cadastro mora em shared.companies;
-- current_monthly_revenue é o ponto médio numérico da faixa do form).
INSERT INTO shared.companies (id, name, segment, years_in_business, number_employees,
                              current_monthly_revenue, services_description,
                              source, journey_status, is_active) VALUES
  ('ac000000-0000-4000-8000-000000000001', 'Cafeteria Grão Fino', 'Alimentação', 3, '8',
   40000, 'Cafeteria e bistrô de bairro', 'maestro', 'client_registered', false),
  ('ac000000-0000-4000-8000-000000000002', 'PetCare Express', 'Pet shop e veterinária', 5, '14',
   75000, 'Banho, tosa e clínica veterinária', 'maestro', 'client_registered', false)
ON CONFLICT (id) DO NOTHING;

-- Pertença + entitlement maestro (coorte de evento) das empresas dos alunos.
INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('ac000000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001'),
  ('ac000000-0000-4000-8000-000000000002', 'af000000-0000-4000-8000-000000000002')
ON CONFLICT (company_id, user_id) DO NOTHING;

INSERT INTO shared.company_entitlements (company_id, product, plan_id, status) VALUES
  ('ac000000-0000-4000-8000-000000000001', 'maestro', 'maestro:event', 'active'),
  ('ac000000-0000-4000-8000-000000000002', 'maestro', 'maestro:event', 'active')
ON CONFLICT (company_id, product) DO NOTHING;

-- Matrícula no evento TESTE123 (o trigger de entitlements libera o Maestro).
INSERT INTO maestro.event_enrollments (user_id, event_id) VALUES
  ('af000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333'),
  ('af000000-0000-4000-8000-000000000002', '33333333-3333-4333-8333-333333333333')
ON CONFLICT (user_id) DO NOTHING;

-- Algumas submissões de atividade pro aluno 1 (entradas/saídas em jsonb).
INSERT INTO maestro.activity_submissions (id, user_id, activity_key, day, bloco_id, input, output) VALUES
  ('ab000000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001', 'definicao-negocio', 1, 1,
   '{"resposta":"Cafeteria de bairro focada em cafés especiais e brunch."}'::jsonb,
   '{"resumo":"Negócio de alimentação com proposta de experiência e cafés especiais."}'::jsonb),
  ('ab000000-0000-4000-8000-000000000002', 'af000000-0000-4000-8000-000000000001', 'publico-alvo', 2, 1,
   '{"resposta":"Moradores e trabalhadores da região, 25-45 anos, classe B."}'::jsonb,
   '{"resumo":"Público local de poder aquisitivo médio que valoriza qualidade e ambiente."}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- ###########################################################################
-- 12. COBERTURA AMPLA — pelo menos 1 linha em CADA tabela que prod hoje tem
--     dados, em todos os schemas (core, atlas, salus, leads, turing, análises
--     do maestro, trilhas/health do vanguard, etc.). Tudo SINTÉTICO/sanitizado.
--     Reaproveita usuários/empresas já semeados; cria só 2 atores extras.
-- ###########################################################################

-- 12.0 Atores extras: 1 consultor interno e 1 usuário Maestro pago (assinatura).
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change, email_change_token_new, is_super_admin, is_sso_user) VALUES
  ('00000000-0000-0000-0000-000000000000', 'cc000000-0000-4000-8000-0000000000c1', 'authenticated', 'authenticated', 'consultor.local@brl.dev', extensions.crypt('consultor.local', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Consultor Local"}'::jsonb, '', '', '', '', false, false),
  ('00000000-0000-0000-0000-000000000000', 'af000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'maestropro.teste@vanguard.com.br', extensions.crypt('maestropro.teste', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Maestro Pro Teste"}'::jsonb, '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at) VALUES
  ('cc000000-0000-4000-8000-0000000000a1', 'cc000000-0000-4000-8000-0000000000c1', jsonb_build_object('sub','cc000000-0000-4000-8000-0000000000c1'::text,'email','consultor.local@brl.dev','email_verified',true), 'email', 'consultor.local@brl.dev', now(), now(), now()),
  ('af000000-0000-4000-8000-0000000000a3', 'af000000-0000-4000-8000-000000000003', jsonb_build_object('sub','af000000-0000-4000-8000-000000000003'::text,'email','maestropro.teste@vanguard.com.br','email_verified',true), 'email', 'maestropro.teste@vanguard.com.br', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active) VALUES
  ('cc000000-0000-4000-8000-0000000000c1', 'consultor.local@brl.dev', 'Consultor Local', true),
  ('af000000-0000-4000-8000-000000000003', 'maestropro.teste@vanguard.com.br', 'Maestro Pro Teste', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('cc000000-0000-4000-8000-0000000000c1', 'vanguard', 'consultant'),
  ('af000000-0000-4000-8000-000000000003', 'vanguard', 'client')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 12.0b Segundo consultor — testar fluxos multi-consultor (ex.: bloquear a
--       agenda de outro consultor pelo BlockTimeDialog, atribuição, agenda).
--         email:    consultor2.local@brl.dev
--         password: consultor2.local
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change, email_change_token_new, is_super_admin, is_sso_user) VALUES
  ('00000000-0000-0000-0000-000000000000', 'cc000000-0000-4000-8000-0000000000c2', 'authenticated', 'authenticated', 'consultor2.local@brl.dev', extensions.crypt('consultor2.local', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Consultor Local 2"}'::jsonb, '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at) VALUES
  ('cc000000-0000-4000-8000-0000000000a2', 'cc000000-0000-4000-8000-0000000000c2', jsonb_build_object('sub','cc000000-0000-4000-8000-0000000000c2'::text,'email','consultor2.local@brl.dev','email_verified',true), 'email', 'consultor2.local@brl.dev', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active) VALUES
  ('cc000000-0000-4000-8000-0000000000c2', 'consultor2.local@brl.dev', 'Consultor Local 2', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('cc000000-0000-4000-8000-0000000000c2', 'vanguard', 'consultant')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 12.0c Consultor de TESTE — obrigatório para o cliente seed conseguir marcar
--       reunião: assign-consultant segrega contas de teste (caller
--       *.teste@vanguard.com.br só é atendido por consultor
--       *.teste@vanguard.com.br). Sem este usuário, o booking do
--       cliente.teste falha com "No active consultants found".
--         email:    consultor.teste@vanguard.com.br
--         password: consultor.teste
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change, email_change_token_new, is_super_admin, is_sso_user) VALUES
  ('00000000-0000-0000-0000-000000000000', 'cc000000-0000-4000-8000-0000000000c3', 'authenticated', 'authenticated', 'consultor.teste@vanguard.com.br', extensions.crypt('consultor.teste', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Consultor Teste"}'::jsonb, '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at) VALUES
  ('cc000000-0000-4000-8000-0000000000a3', 'cc000000-0000-4000-8000-0000000000c3', jsonb_build_object('sub','cc000000-0000-4000-8000-0000000000c3'::text,'email','consultor.teste@vanguard.com.br','email_verified',true), 'email', 'consultor.teste@vanguard.com.br', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active) VALUES
  ('cc000000-0000-4000-8000-0000000000c3', 'consultor.teste@vanguard.com.br', 'Consultor Teste', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('cc000000-0000-4000-8000-0000000000c3', 'vanguard', 'consultant')
ON CONFLICT (user_id, product, role) DO NOTHING;

-- 12.1 shared: glossário, members, entitlements de empresa.
INSERT INTO shared.glossario_termos (produto, termo, definicao) VALUES
  ('vanguard', 'OKR', 'Objectives and Key Results: método de definição de metas e resultados-chave.'),
  ('vanguard', 'KR', 'Key Result: resultado-chave mensurável que indica progresso de um objetivo.'),
  ('maestro', 'MVP', 'Produto Mínimo Viável: menor versão de um produto que entrega valor e gera aprendizado.')
ON CONFLICT (produto, termo) DO NOTHING;

-- (Fase 2 TI-390) company_members foi arquivada; pertença é users_companies
-- (seção 6.4). Entitlements abaixo são redundantes com a seção 7.1 mas ficam
-- pelo ON CONFLICT (documentam o cenário da 12.x).
INSERT INTO shared.company_entitlements (company_id, product, plan_id, status) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'vanguard', 'vanguard:standard', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'core',     'core:standard',     'active')
ON CONFLICT (company_id, product) DO NOTHING;

-- 12.2 leads.
INSERT INTO leads.leads (id, email, full_name, product_slug, telefone) VALUES
  ('da000000-0000-4000-8000-000000000001', 'lead.interessado@example.com', 'Lead Interessado', 'vanguard', '61980000000')
ON CONFLICT (email, product_slug) DO NOTHING;
INSERT INTO leads.mini_quiz_progress (lead_id) VALUES
  ('da000000-0000-4000-8000-000000000001')
ON CONFLICT (lead_id) DO NOTHING;

-- 12.3 public: contatos, tarefas, time, timeline, disponibilidade, sessão de
--      consultoria, chat e clint. Empresa = Tech Distribuidora.
INSERT INTO public.company_contacts (id, company_id, name) VALUES
  ('fc000000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'João da Silva (sócio)')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.company_tasks (id, company_id, title, created_by) VALUES
  ('fc100000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Enviar fluxo de caixa do último trimestre', '11111111-1111-4111-8111-111111111111')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.company_team_members (id, company_id, user_id, role) VALUES
  ('fc200000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'cc000000-0000-4000-8000-0000000000c1', 'consultant')
ON CONFLICT (company_id, user_id, role) DO NOTHING;

INSERT INTO public.company_timeline_events (id, company_id, event_type, title) VALUES
  ('fc300000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'diagnostic_completed', 'Diagnóstico de maturidade concluído')
ON CONFLICT (id) DO NOTHING;

-- (public.consultant_availability foi arquivada em quarantine na BRL-104 —
--  20260717140000; tabela legada sem leitor/escritor, seed removido.)

-- Sessão de cobertura pertence à Fontes Media (empresa SEM conta de cliente):
-- se fosse da Tech Distribuidora, o cronograma do cliente.teste veria uma
-- devolutiva já 'scheduled' e só ofereceria "Reagendar" — nunca "Agendar".
INSERT INTO public.consulting_sessions (id, company_id, session_date, start_time, end_time, consultant_id) VALUES
  ('de000000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000002', CURRENT_DATE + 7, '15:00', '16:00', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (id) DO NOTHING;

-- (chat_participants é populado pelo trigger trg_team_member_chat_participants
--  ao inserir o company_team_members acima — não inserimos manualmente.)

INSERT INTO public.chat_messages (id, company_id, sender_id, sender_type, product, content) VALUES
  ('d1000000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'client', 'vanguard', 'Olá! Tenho uma dúvida sobre o plano de ação.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.chat_ai_suggestions (id, company_id, trigger_message_id) VALUES
  ('d3000000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'd1000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.clint_forwarded_deals (deal_id) VALUES ('deal-seed-0001')
ON CONFLICT (deal_id) DO NOTHING;

INSERT INTO public.clint_sync_state (last_seen_created_at) VALUES (now())
ON CONFLICT (id) DO NOTHING;

-- 12.4 public.turing_* (chain: event -> persona -> participant -> state/messages).
INSERT INTO public.turing_events (id, name, created_by) VALUES
  ('70010000-0000-4000-8000-000000000001', 'Turing Teste Local', '11111111-1111-4111-8111-111111111111')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.turing_personas (id, event_id, display_name, system_prompt) VALUES
  ('70020000-0000-4000-8000-000000000001', '70010000-0000-4000-8000-000000000001', 'Persona Mentor', 'Você é um mentor de negócios objetivo e prático.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.turing_participants (id, event_id, client_user_id, persona_id, mode) VALUES
  ('70030000-0000-4000-8000-000000000001', '70010000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', '70020000-0000-4000-8000-000000000001', 'ai')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.turing_participant_state (participant_id) VALUES
  ('70030000-0000-4000-8000-000000000001')
ON CONFLICT (participant_id) DO NOTHING;
INSERT INTO public.turing_messages (id, participant_id, sender_type, content) VALUES
  ('70040000-0000-4000-8000-000000000001', '70030000-0000-4000-8000-000000000001', 'client', 'Como defino meu público-alvo?')
ON CONFLICT (id) DO NOTHING;

-- 12.5 core: engagement -> cycle -> (leader_contact, meeting, artifact,
--      booking_token, onboarding_doc, plan_action, subcriterio). Tech Distribuidora,
--      dono = cliente.teste (dono primário da empresa); CS = CS Local.
--      owner_user_id DEVE apontar pro dono primário (profiles.company_id = a empresa),
--      não pro consultor — é o que o campo "Dono" do engajamento exibe.
INSERT INTO core.engagements (id, company_id, owner_user_id, cs_user_id) VALUES
  ('ea000000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'c5000000-0000-4000-8000-0000000000c5')
ON CONFLICT (company_id) DO NOTHING;

INSERT INTO core.cycles (id, engagement_id, cycle_number) VALUES
  ('cb000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 1)
ON CONFLICT (engagement_id, cycle_number) DO NOTHING;

INSERT INTO core.leader_contacts (id, engagement_id, full_name, email, added_by) VALUES
  ('1c000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'Maria Líder de Operações', 'maria.lider@example.com', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO core.meetings (id, cycle_id, engagement_id, kind, title, consultant_user_id, session_date, start_time, end_time, scheduled_by) VALUES
  ('11ee0000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'reuniao_quinzenal', 'Reunião quinzenal — ciclo 1', 'cc000000-0000-4000-8000-0000000000c1', CURRENT_DATE + 3, '10:00', '11:00', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO core.artifacts (id, cycle_id, fase, artifact_type, title, created_by) VALUES
  ('a1f00000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'diagnostico', 'mapa_processos', 'Mapa de processos — diagnóstico', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO core.booking_tokens (id, token, leader_contact_id, engagement_id, cycle_id) VALUES
  ('b0000000-0000-4000-8000-0000000000bc', 'tok-seed-0001', '1c000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001')
ON CONFLICT (token) DO NOTHING;

INSERT INTO core.onboarding_documents (id, engagement_id, slot, file_path, file_name, uploaded_by) VALUES
  ('0d000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'dre', 'seed/dre-exemplo.pdf', 'DRE 2025.pdf', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO core.plan_action_progress (id, cycle_id, pilar, action_key, week_number, title) VALUES
  ('9a000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'gestao', 'definir-rituais-gestao', 1, 'Definir rituais de gestão semanais')
ON CONFLICT (cycle_id, pilar, action_key) DO NOTHING;

INSERT INTO core.subcriterio_scores (id, cycle_id, pilar, subcriterio, respondent_kind, nota) VALUES
  ('5c000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'gestao', 'rituais_de_gestao', 'dono', 4)
ON CONFLICT (id) DO NOTHING;

-- 12.6 maestro: fluxo pago (paid_subscription -> business -> product/subscription),
--      perfis e análises de IA. Usuário pago é dedicado (não tem matrícula em evento).
INSERT INTO maestro.paid_subscriptions (user_id) VALUES
  ('af000000-0000-4000-8000-000000000003')
ON CONFLICT (user_id) DO NOTHING;

-- (Fase 2 TI-390) O acesso do assinante e dos sócios vem dos entitlements
-- das empresas (inseridos após a criação das companies, abaixo).

INSERT INTO maestro.plans (id, code, name, description, max_businesses, max_products) VALUES
  ('a9000000-0000-4000-8000-000000000001', 'pro', 'Maestro Pro', 'Plano pago com múltiplos negócios e produtos.', 5, 10)
ON CONFLICT (id) DO NOTHING;

-- O trigger tg_enforce_business_limit lê o limite de
-- shared.product_plans.business_limit (plano 'maestro:pro'), que no baseline é
-- 1. Localmente subimos para o seed do usuário multi-empresa (Bistrô +
-- Vinhos & Cia) passar. Não afeta prod (seed é local-only).
UPDATE shared.product_plans SET business_limit = 5
  WHERE id = 'maestro:pro' AND COALESCE(business_limit, 1) < 2;

-- Assinatura ANTES dos negócios: o trigger de negócios exige uma assinatura
-- Maestro "live" (status active, default) já existente para o usuário.
INSERT INTO maestro.subscriptions (id, user_id, plan_id) VALUES
  ('ba000000-0000-4000-8000-0000000000c2', 'af000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Empresas canônicas (BRL-223 Fase 2b / TI-390): o assinante pertence às
-- duas ("Vinhos & Cia" testa o usuário multi-empresa); ambas têm o
-- entitlement maestro pago.
INSERT INTO shared.companies (id, name, segment, services_description, source, journey_status, is_active) VALUES
  ('ac000000-0000-4000-8000-000000000003', 'Bistrô Sabor & Arte', 'Alimentação', 'Menu degustação', 'maestro', 'client_registered', false),
  ('ac000000-0000-4000-8000-000000000004', 'Vinhos & Cia', 'Bebidas', 'Clube de assinatura de vinhos', 'maestro', 'client_registered', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('ac000000-0000-4000-8000-000000000003', 'af000000-0000-4000-8000-000000000003'),
  ('ac000000-0000-4000-8000-000000000004', 'af000000-0000-4000-8000-000000000003')
ON CONFLICT (company_id, user_id) DO NOTHING;

INSERT INTO shared.company_entitlements (company_id, product, plan_id, status) VALUES
  ('ac000000-0000-4000-8000-000000000003', 'maestro', 'maestro:pro', 'active'),
  ('ac000000-0000-4000-8000-000000000004', 'maestro', 'maestro:pro', 'active')
ON CONFLICT (company_id, product) DO NOTHING;

-- (removido — BRL-295) maestro.businesses foi quarentenada; as empresas
-- canônicas acima são a fonte única e products referencia company_id.
INSERT INTO maestro.products (id, company_id, user_id, name) VALUES
  ('ba000000-0000-4000-8000-0000000000c1', 'ac000000-0000-4000-8000-000000000003', 'af000000-0000-4000-8000-000000000003', 'Menu degustação')
ON CONFLICT (id) DO NOTHING;

-- Onboarding do Maestro: o seed NÃO pré-completa a atividade obrigatória
-- (decisão 13/07, para o fluxo ser testável) — o primeiro login do
-- maestropro.teste cai em /maestro/onboarding, como um pago novo em prod.
-- Depois de responder uma vez, a submissão persiste e os logins seguintes
-- entram direto.

-- (removido — BRL-223) maestro.profiles foi quarentenada; shared.profiles é a
-- fonte única e já é populada pelo trigger handle_new_user na criação dos
-- usuários acima. display_name foi descartado por decisão.

-- 12.6b Sócio do Bistrô (workspace compartilhado do Maestro — BRL-223 Fase 2b).
--       Sem role maestro e sem product_access próprios: o acesso vem por
--       HERANÇA DINÂMICA do dono (maestro.has_access + useEffectiveProductAccess),
--       e a visibilidade das atividades do dono via maestro.same_workspace.
--         email:    socio.teste@vanguard.com.br
--         password: socio.teste
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change, email_change_token_new, is_super_admin, is_sso_user) VALUES
  ('00000000-0000-0000-0000-000000000000', 'af000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'socio.teste@vanguard.com.br', extensions.crypt('socio.teste', extensions.gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Sócio Teste"}'::jsonb, '', '', '', '', false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at) VALUES
  ('af000000-0000-4000-8000-0000000000a4', 'af000000-0000-4000-8000-000000000004', jsonb_build_object('sub','af000000-0000-4000-8000-000000000004'::text,'email','socio.teste@vanguard.com.br','email_verified',true), 'email', 'socio.teste@vanguard.com.br', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name, is_active) VALUES
  ('af000000-0000-4000-8000-000000000004', 'socio.teste@vanguard.com.br', 'Sócio Teste', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('af000000-0000-4000-8000-000000000004', 'vanguard', 'client')
ON CONFLICT (user_id, product, role) DO NOTHING;

INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('ac000000-0000-4000-8000-000000000003', 'af000000-0000-4000-8000-000000000004')
ON CONFLICT (company_id, user_id) DO NOTHING;

INSERT INTO maestro.instagram_analyses (id, user_id, instagram_username) VALUES
  ('5119a000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001', 'graofino.cafe')
ON CONFLICT (id) DO NOTHING;
INSERT INTO maestro.website_analyses (id, user_id, website_url) VALUES
  ('5119b000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001', 'https://graofino.example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO maestro.linkedin_analyses (id, user_id, linkedin_url) VALUES
  ('5119c000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001', 'https://linkedin.com/company/graofino')
ON CONFLICT (id) DO NOTHING;

INSERT INTO maestro.program_state (updated_by)
SELECT '11111111-1111-4111-8111-111111111111' WHERE NOT EXISTS (SELECT 1 FROM maestro.program_state);

-- 12.7 atlas: catálogo + submissão + perfil + role + program_state + evento.
--            Usa cliente.teste.
--
-- Catálogo de runtime do Atlas para dev local. Sem estas linhas TODA atividade
-- do /atlas vira um vazio silencioso: GenericAtlasActivity devolve `null`
-- quando useActivityDefinition() não acha a definition, e os componentes
-- custom (Matriz de Delegação, Raio-X, SWOT, Síndrome…) abortam em `!def`.
-- O catálogo de prod foi semeado out-of-band (fora de migração), então nada
-- nas migrations traz essas linhas. Mesmo problema que o /pulso tinha — ver
-- a seção 12.8 e [[salus-catalog-prod-only]].
--
-- Estado PÓS-paridade-com-o-Pulso (migração 20260824140000): 20 atividades,
-- 11 no Dia 1 + 9 no Dia 3. O Dia 2 vive em maestro.*. Finanças (d3-b1) e
-- Precificação (d3-b2) são conteúdo editorial e não têm atividade. Idempotente
-- via PK.

-- O onboarding-atlas é criado pela migração 20260824150000 na primeira posição
-- livre do bloco (0,0) — localmente, (0,0,0). Liberamos essa posição para o
-- sentinela atlas-dia-output, que é quem a ocupa em prod. A FK das submissões
-- é por activity_key, então mover a posição não afeta nada.
UPDATE atlas.activity_definitions SET order_in_block = 2 WHERE activity_key = 'onboarding-atlas';

-- Fixture sintética, mantida só pela submissão com FK logo abaixo. Estacionada
-- em (1,1,99) para não colidir com a d1-b1-triade-168h real, que é a (1,1,1).
UPDATE atlas.activity_definitions SET order_in_block = 99 WHERE activity_key = 'atlas-seed-1';
INSERT INTO atlas.activity_definitions (activity_key, kind, day, bloco_id, order_in_block, title) VALUES
  ('atlas-seed-1', 'aplique_agora', 1, 1, 99, 'Defina seu objetivo com IA (Atlas)')
ON CONFLICT (activity_key) DO NOTHING;

INSERT INTO atlas.activity_definitions (activity_key, kind, day, bloco_id, order_in_block, title, system_prompt) VALUES
  ('atlas-dia-output', 'output_doc', 0, 0, 0, 'Documento consolidado do dia', 'Sentinel row. The atlas-dia-output edge function ignores this prompt and uses its own hardcoded one.'),
  ('atlas-planejamento', 'output_doc', 0, 0, 1, 'Plano de 30 Dias Consolidado — 3 Dias Focus', 'Prompts mantidos em supabase/functions/atlas-planejamento/index.ts (5 chamadas Sonnet: frame + plan + kpi + ops-a + ops-b).'),
  ('bloco-1-prompt-inicial', 'ia_na_pratica', 0, 1, 1, 'Prompt inicial — diagnóstico antes da teoria', 'Sentinel. The atlas-activity-prompt-initial edge function carries the canonical prompt.'),
  ('bloco-1-prompt-estruturado', 'ia_na_pratica', 0, 3, 1, 'Prompt estruturado — aplicando os 5 elementos', 'Sentinel. The atlas-activity-prompt-estruturado edge function carries the canonical prompt.'),
  ('d1-b1-triade-168h', 'aplique_agora', 1, 1, 1, 'Tríade do Tempo — Auditoria das 168h', NULL),
  ('d1-b1-pareto-20-80', 'aplique_agora', 1, 1, 2, 'Lei de Pareto — Seus 20%', NULL),
  ('d1-b1-eisenhower', 'aplique_agora', 1, 1, 3, 'Matriz de Eisenhower — Distribuição da Semana', NULL),
  ('d1-b1-quadrante-dono', 'aplique_agora', 1, 1, 4, 'Quadrante do Dono — Em Que Modo Você Está', NULL),
  ('d1-b1-matriz-delegacao', 'aplique_agora', 1, 1, 5, 'Matriz de Delegação N1-N4 — 5 Atividades', NULL),
  ('d1-b1-time-blocking', 'aplique_agora', 1, 1, 6, 'Time Blocking — Sua Semana em 5 Blocos', NULL),
  ('d1-b2-fase-empresa', 'aplique_agora', 1, 2, 1, 'Mapa das 4 Fases — Onde Sua Empresa Está', NULL),
  ('d1-b2-raio-x-360', 'aplique_agora', 1, 2, 2, 'Raio-X 360° — 9 Dimensões + Área Crítica', NULL),
  ('d1-b2-swot-area-critica', 'aplique_agora', 1, 2, 3, 'SWOT da Área Crítica', NULL),
  ('d1-b3-bmc', 'aplique_agora', 1, 3, 1, 'Business Model Canvas — 9 Blocos', NULL),
  ('d1-b4-matriz-maturidade', 'aplique_agora', 1, 4, 1, 'Matriz de Maturidade do Time — Vontade × Habilidade', NULL),
  ('d3-b3-sindrome', 'aplique_agora', 3, 3, 1, 'Síndrome do Empresário — Auto-Diagnóstico (7 Sinais)', NULL),
  ('d3-b3-mapa-familia-empresa', 'aplique_agora', 3, 3, 2, 'Mapa Família-Empresa — 3 Círculos + Zona Crítica', NULL),
  ('d3-b3-sucessao', 'aplique_agora', 3, 3, 3, 'Reflexão sobre Sucessão — 1 Cenário + Vulnerabilidade', NULL),
  ('d3-b3-acordo-saude', 'aplique_agora', 3, 3, 4, 'Acordo de Saúde — 3 a 5 Metas para 90 Dias', NULL),
  ('d3-b4-diagnostico-cultura', 'aplique_agora', 3, 4, 1, 'Diagnóstico de Cultura Atual', NULL),
  ('d3-b4-quatro-elementos', 'aplique_agora', 3, 4, 2, 'Os 4 Elementos da Cultura Forte', NULL),
  ('d3-b4-rituais', 'aplique_agora', 3, 4, 3, 'Auditoria dos 7 Rituais', NULL),
  ('d3-b5-mito', 'aplique_agora', 3, 5, 1, 'Mito Dominante + Conversa Adiada', NULL),
  ('d3-b5-marca-pratica', 'aplique_agora', 3, 5, 2, 'Método MARCA — Prática Mental (1 Conversa Real)', NULL)
ON CONFLICT (activity_key) DO NOTHING;
INSERT INTO atlas.activity_submissions (id, user_id, activity_key, day, bloco_id, input, output) VALUES
  ('a715a000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'atlas-seed-1', 1, 1, '{"resposta":"Aumentar eficiência operacional."}'::jsonb, '{"resumo":"Objetivo focado em eficiência operacional."}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO atlas.business_profiles (user_id, email, full_name, company_name) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'cliente.teste@vanguard.com.br', 'Cliente Teste', 'Tech Distribuidora')
ON CONFLICT (user_id) DO NOTHING;
-- BRL-224: role atlas vive em shared.user_roles_v2 (student→client)
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES ('c1111111-1111-4111-8111-111111111111', 'atlas', 'client')
ON CONFLICT DO NOTHING;
INSERT INTO atlas.program_state (updated_by)
SELECT '11111111-1111-4111-8111-111111111111' WHERE NOT EXISTS (SELECT 1 FROM atlas.program_state);
-- Evento + matrícula, para o /atlas/acesso/<slug> e o atlas-enroll serem
-- exercitáveis localmente (espelha o do Pulso na seção 12.8).
INSERT INTO atlas.enrollment_events (id, slug, name, access_code) VALUES
  ('a7000000-0000-4000-8000-000000000001', 'atlas-teste', 'Evento Atlas Teste', 'ATLAS123')
ON CONFLICT (id) DO NOTHING;
INSERT INTO atlas.event_enrollments (user_id, event_id) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'a7000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO NOTHING;

-- 12.8 salus: evento + definição + submissão + perfil + matrícula + role.
INSERT INTO salus.enrollment_events (id, slug, name, access_code) VALUES
  ('5a000000-0000-4000-8000-000000000001', 'salus-teste', 'Evento Salus Teste', 'SALUS123')
ON CONFLICT (id) DO NOTHING;
-- Reconcile onboarding-salus position drift before seeding the real catalog:
-- migration 20260720170000 seeds it at (0,0,0), but prod's catalog puts it at
-- (0,0,2). Freeing (0,0,0) avoids a uq_salus_activity_definitions_position clash
-- with the salus-dia-output sentinel below (FK is on activity_key, so moving the
-- position doesn't touch any submission).
UPDATE salus.activity_definitions SET order_in_block = 2 WHERE activity_key = 'onboarding-salus';

-- Synthetic fixture kept only for the activity_submissions FK just below. Parked
-- at (1,1,99) so it doesn't collide with the real d1-b1-triade-168h at (1,1,1).
INSERT INTO salus.activity_definitions (activity_key, kind, day, bloco_id, order_in_block, title) VALUES
  ('salus-seed-1', 'aplique_agora', 1, 1, 99, 'Diagnóstico inicial (Salus)')
ON CONFLICT (activity_key) DO NOTHING;

-- Salus runtime catalog (Pulso) para dev local. Sem estas linhas toda atividade
-- catalog-backed — Matriz de Delegação, Síndrome, etc. — vira skeleton eterno,
-- porque MatrizDelegacaoActivity & cia. abortam em `!def` quando
-- useActivityDefinition() retorna null. O catálogo de prod foi semeado
-- out-of-band (fora de migração), então 20260617120004_salus_backfill_catalog
-- copia de um atlas.* vazio localmente e não traz nada. Reproduzido aqui só p/
-- dev. Idempotente via PK.
-- Estado PÓS-BRL-352 (numeração final do /pulso). A migração
-- 20260722120000_brl352_* apaga os removidos e renumera os sobreviventes no
-- catálogo REAL de prod; localmente ela roda antes deste seed (catálogo ainda
-- vazio) e é quase no-op, então este seed precisa já refletir o estado final —
-- senão o reset reintroduziria a numeração antiga. Mantém d1-b1-matriz-delegacao
-- (corrige o "não carrega em dev"). Ver [[salus-catalog-prod-only]].
INSERT INTO salus.activity_definitions (activity_key, kind, day, bloco_id, order_in_block, title, system_prompt) VALUES
  ('salus-dia-output', 'output_doc', 0, 0, 0, 'Documento consolidado do dia', 'Sentinel row. The salus-dia-output edge function ignores this prompt and uses its own hardcoded one.'),
  ('salus-planejamento', 'output_doc', 0, 0, 1, 'Plano de 30 Dias Consolidado — 3 Dias Focus', 'Prompts mantidos em supabase/functions/salus-planejamento/index.ts (3 chamadas Sonnet: frame + plan + ops).'),
  ('onboarding-salus', 'aplique_agora', 0, 0, 2, 'Onboarding do Pulso', NULL),
  ('bloco-1-prompt-inicial', 'ia_na_pratica', 0, 1, 1, 'Prompt inicial — diagnóstico antes da teoria', 'Sentinel. The salus-activity-prompt-initial edge function carries the canonical prompt.'),
  ('bloco-1-prompt-estruturado', 'ia_na_pratica', 0, 3, 1, 'Prompt estruturado — aplicando os 5 elementos', 'Sentinel. The salus-activity-prompt-estruturado edge function carries the canonical prompt.'),
  -- Dia 1 · Bloco 1 (Tempo)
  ('d1-b1-triade-168h', 'aplique_agora', 1, 1, 1, 'Tríade do Tempo — Auditoria das 168h', NULL),
  ('d1-b1-pareto-20-80', 'aplique_agora', 1, 1, 2, 'Lei de Pareto — Seus 20%', NULL),
  ('d1-b1-eisenhower', 'aplique_agora', 1, 1, 3, 'Matriz de Eisenhower — Distribuição da Semana', NULL),
  ('d1-b1-quadrante-dono', 'aplique_agora', 1, 1, 4, 'Quadrante do Dono — Em Que Modo Você Está', NULL),
  ('d1-b1-matriz-delegacao', 'aplique_agora', 1, 1, 5, 'Matriz de Delegação N1-N4 — 5 Atividades', NULL),
  ('d1-b1-time-blocking', 'aplique_agora', 1, 1, 6, 'Time Blocking — Sua Semana em 5 Blocos', NULL),
  -- Dia 1 · Bloco 2 (Raio-X 360° + SWOT)
  ('d1-b2-fase-empresa', 'aplique_agora', 1, 2, 1, 'Mapa das 4 Fases — Onde Sua Empresa Está', NULL),
  ('d1-b2-raio-x-360', 'aplique_agora', 1, 2, 2, 'Raio-X 360° — 9 Dimensões + Área Crítica', NULL),
  ('d1-b2-swot-area-critica', 'aplique_agora', 1, 2, 3, 'SWOT da Área Crítica', NULL),
  -- Dia 1 · Bloco 3 (BMC)
  ('d1-b3-bmc', 'aplique_agora', 1, 3, 1, 'Business Model Canvas — 9 Blocos', NULL),
  -- Dia 1 · Bloco 4 (Liderança — era d1-b5, renumerado por BRL-352)
  ('d1-b4-matriz-maturidade', 'aplique_agora', 1, 4, 1, 'Matriz de Maturidade do Time — Vontade × Habilidade', NULL),
  -- Dia 3 · Bloco 3 (Saúde). Blocos 1 (Finanças) e 2 (Precificação) voltaram ao
  -- /pulso como conteúdo editorial, sem atividades — nada a semear neles.
  ('d3-b3-sindrome', 'aplique_agora', 3, 3, 1, 'Síndrome do Empresário — Auto-Diagnóstico (7 Sinais)', NULL),
  ('d3-b3-mapa-familia-empresa', 'aplique_agora', 3, 3, 2, 'Mapa Família-Empresa — 3 Círculos + Zona Crítica', NULL),
  ('d3-b3-sucessao', 'aplique_agora', 3, 3, 3, 'Reflexão sobre Sucessão — 1 Cenário + Vulnerabilidade', NULL),
  ('d3-b3-acordo-saude', 'aplique_agora', 3, 3, 4, 'Acordo de Saúde — 3 a 5 Metas para 90 Dias', NULL),
  -- Dia 3 · Bloco 4 (Cultura)
  ('d3-b4-diagnostico-cultura', 'aplique_agora', 3, 4, 1, 'Diagnóstico de Cultura Atual', NULL),
  ('d3-b4-quatro-elementos', 'aplique_agora', 3, 4, 2, 'Os 4 Elementos da Cultura Forte', NULL),
  ('d3-b4-rituais', 'aplique_agora', 3, 4, 3, 'Auditoria dos 7 Rituais', NULL),
  -- Dia 3 · Bloco 5 (Pessoas/MARCA)
  ('d3-b5-mito', 'aplique_agora', 3, 5, 1, 'Mito Dominante + Conversa Adiada', NULL),
  ('d3-b5-marca-pratica', 'aplique_agora', 3, 5, 2, 'Método MARCA — Prática Mental (1 Conversa Real)', NULL)
ON CONFLICT (activity_key) DO NOTHING;
INSERT INTO salus.activity_submissions (id, user_id, activity_key, day, bloco_id, input, output) VALUES
  ('5a15a000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'salus-seed-1', 1, 1, '{"resposta":"Mapear riscos de compliance."}'::jsonb, '{"resumo":"Foco inicial em compliance e riscos."}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO salus.business_profiles (user_id, email, full_name) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'cliente.teste@vanguard.com.br', 'Cliente Teste')
ON CONFLICT (user_id) DO NOTHING;
INSERT INTO salus.event_enrollments (user_id, event_id) VALUES
  ('c1111111-1111-4111-8111-111111111111', '5a000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO NOTHING;
-- BRL-224: role salus vive em shared.user_roles_v2 (student→client)
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES ('c1111111-1111-4111-8111-111111111111', 'salus', 'client')
ON CONFLICT DO NOTHING;

-- 12.9 match: tags + vínculo + imagem de produto (complementa seções 6/6.7).
INSERT INTO match.tags (id, name, name_normalized) VALUES
  ('7a900000-0000-4000-8000-000000000001', 'Logistica', 'logistica'),
  ('7a900000-0000-4000-8000-000000000002', 'B2B', 'b2b')
ON CONFLICT (id) DO NOTHING;
INSERT INTO match.profile_tags (profile_id, tag_id) VALUES
  ('b0000000-0000-0000-0000-000000000001', '7a900000-0000-4000-8000-000000000002')
ON CONFLICT (profile_id, tag_id) DO NOTHING;
INSERT INTO match.product_images (id, product_id, url) VALUES
  ('717a0000-0000-4000-8000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'https://cdn.example.com/match/produto-trafego.jpg')
ON CONFLICT (id) DO NOTHING;

-- 12.10 vanguard: trilha (módulo->aula->pergunta->resposta/conclusão), health
--       score, intake de contato, monitoria, KR review, NPS, brand audit.
INSERT INTO vanguard.trilha_modulos (id, title) VALUES
  ('70000000-0000-4000-8000-000000000001', 'Fundamentos de Gestão')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.trilha_aulas (id, module_id, title, panda_video_url) VALUES
  ('7a000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 'Introdução aos rituais de gestão', 'https://player.pandavideo.com.br/seed-aula-1')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.trilhas_questions (id, aula_id, text) VALUES
  ('70900000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'Qual o principal ritual de gestão que você vai implementar?')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.trilhas_responses (id, question_id, user_id, value) VALUES
  ('70900000-0000-4000-8000-0000000000c1', '70900000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', to_jsonb('Reunião semanal de indicadores.'::text))
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.trilha_aula_completions (id, aula_id, user_id) VALUES
  ('7a000000-0000-4000-8000-0000000000c1', '7a000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vanguard.health_score_events (id, company_id, delta, reason, source_table, source_event) VALUES
  ('11ea0000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 10, 'Concluiu aula da trilha', 'trilha_completion', 'aula:7a000000')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vanguard.contacts_intake_pending (id, email) VALUES
  ('c0a70000-0000-4000-8000-000000000001', 'novo.contato@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vanguard.monitorias (id, tema, data, horario) VALUES
  ('30000000-0000-4000-8000-000000000001', 'Monitoria: rotina financeira', CURRENT_DATE + 10, '19:00')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vanguard.kr_evidence_review (id, company_id, consulting_session_id, kr_number, action_index) VALUES
  ('cea70000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'de000000-0000-4000-8000-000000000001', 1, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO vanguard.nps_surveys (id, company_id, user_id, program_indication) VALUES
  ('17750000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1111111-1111-4111-8111-111111111111', 9)
ON CONFLICT (id) DO NOTHING;

INSERT INTO vanguard.brand_audit_sessions (id, company_id, user_id) VALUES
  ('b4a70000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1111111-1111-4111-8111-111111111111')
ON CONFLICT (id) DO NOTHING;

-- ###########################################################################
-- 13. CATÁLOGOS E CAUDA LONGA — tabelas que prod tem dados mas as stats
--     (reltuples) reportavam 0; cobertas aqui pra fechar 100% das tabelas
--     populadas em prod. Tudo sintético; reaproveita atores/empresas/ciclos.
-- ###########################################################################

-- 13.1 public: catálogo de produtos.
--   (public.company_products foi arquivada em quarantine na BRL-104 —
--    20260717140000; a pertença viva é shared.users_companies, já semeada na
--    seção 7.)
INSERT INTO public.products (id, name, slug) VALUES
  ('b9000000-0000-4000-8000-000000000001', 'Vanguard', 'vanguard'),
  ('b9000000-0000-4000-8000-000000000002', 'Atlas',    'atlas'),
  ('b9000000-0000-4000-8000-000000000003', 'Maestro',  'maestro')
ON CONFLICT (slug) DO NOTHING;

-- 13.2 public: convites, dias/agendamentos de consultoria em evento, quota TTS, whatsapp.
INSERT INTO public.client_invites (token, sent_by, client_email) VALUES
  ('invite-seed-0001', 'cc000000-0000-4000-8000-0000000000c1', 'convidado@example.com')
ON CONFLICT (token) DO NOTHING;

INSERT INTO public.event_consultation_days (event_date) VALUES (CURRENT_DATE + 5)
ON CONFLICT (event_date) DO NOTHING;
INSERT INTO public.event_consultation_bookings (consultant, event_date, start_time, end_time, client_name, company_name, monthly_revenue) VALUES
  ('laine', CURRENT_DATE + 5, '09:00', '09:30', 'Cliente Evento', 'Empresa Evento LTDA', 'R$ 50.000 a R$ 100.000')
ON CONFLICT (consultant, event_date, start_time) DO NOTHING;

INSERT INTO public.turing_tts_quota (window_start) VALUES (date_trunc('hour', now()))
ON CONFLICT (window_start) DO NOTHING;

INSERT INTO public.whatsapp_instances (name, api_url, api_key) VALUES
  ('instancia-seed', 'https://evolution.example.com', 'seed-fake-key')
ON CONFLICT (name) DO NOTHING;

-- 13.3 core: cauda (cs_pool, blocked_times, matriz, perfil_ideal, evidence_rejections).
-- Dois membros no pool (cs.local + Renata) exercitam a distribuição por
-- carga das entrevistas do dono (BRL-287).
INSERT INTO core.cs_pool (user_id) VALUES
  ('c5000000-0000-4000-8000-0000000000c5'),
  ('cd000000-0000-4000-8000-0000000000d1')
ON CONFLICT (user_id) DO NOTHING;
INSERT INTO shared.consultant_blocked_times (id, consultant_id, block_date, start_time, end_time, product) VALUES
  ('cb100000-0000-4000-8000-000000000001', 'cc000000-0000-4000-8000-0000000000c1', CURRENT_DATE + 4, '12:00', '13:00', 'core')
ON CONFLICT (id) DO NOTHING;
INSERT INTO core.matriz_decisao (cycle_id, pilar_scores) VALUES
  ('cb000000-0000-4000-8000-000000000001', '{"gestao":3.5,"pessoas":3.0,"operacao":3.2,"receita":3.8}'::jsonb)
ON CONFLICT (cycle_id) DO NOTHING;
INSERT INTO core.perfil_ideal_area_views (cycle_id, area_id, viewer_user_id) VALUES
  ('cb000000-0000-4000-8000-000000000001', 'gestao', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (cycle_id, area_id) DO NOTHING;
INSERT INTO core.plan_action_evidence_rejections (id, progress_id, cycle_id, pilar, rejection_reason) VALUES
  ('9a100000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'gestao', 'Evidência incompleta: faltou anexar a ata da reunião.')
ON CONFLICT (id) DO NOTHING;

-- 13.4 leads: perfil + submissão do mini-quiz.
INSERT INTO leads.mini_quiz_profile (lead_id) VALUES ('da000000-0000-4000-8000-000000000001')
ON CONFLICT (lead_id) DO NOTHING;
INSERT INTO leads.mini_quiz_submissions (id, lead_id, respostas, scores, score_geral, estagio_geral, gargalo_principal) VALUES
  ('da100000-0000-4000-8000-000000000001', 'da000000-0000-4000-8000-000000000001',
   '{"q1":"sim","q2":"as_vezes"}'::jsonb, '{"financeiro":3.0,"vendas":2.5}'::jsonb, 2.8, 'Intuição', 'financeiro')
ON CONFLICT (id) DO NOTHING;

-- 13.5 maestro: cauda (activity_definitions, event_config, análises extra, venues).
INSERT INTO maestro.activity_definitions (activity_key, scope) VALUES ('maestro-seed-1', 'user')
ON CONFLICT (activity_key) DO NOTHING;
INSERT INTO maestro.event_config (id, latitude, longitude) VALUES
  ('e0000000-0000-4000-8000-000000000001', -15.7942, -47.8822)
ON CONFLICT (id) DO NOTHING;
INSERT INTO maestro.google_reviews_analyses (id, user_id, search_query) VALUES
  ('50000000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001', 'cafeteria brasilia asa sul')
ON CONFLICT (id) DO NOTHING;
INSERT INTO maestro.saved_venues (id, name, latitude, longitude) VALUES
  ('5a5e0000-0000-4000-8000-000000000001', 'Espaço de Eventos Central', -15.7942, -47.8822)
ON CONFLICT (id) DO NOTHING;
INSERT INTO maestro.tiktok_analyses (id, user_id, tiktok_username) VALUES
  ('7e000000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000001', 'graofino.cafe')
ON CONFLICT (id) DO NOTHING;

-- 13.6 match: branding (singleton), templates, views, team.
INSERT INTO match.branding (updated_by)
SELECT '11111111-1111-4111-8111-111111111111' WHERE NOT EXISTS (SELECT 1 FROM match.branding);
INSERT INTO match.notification_templates (key, channel) VALUES
  ('match_received', 'email'),
  ('match_mutual',   'whatsapp')
ON CONFLICT (key, channel) DO NOTHING;
INSERT INTO match.profile_views (id, profile_id) VALUES
  ('71e00000-0000-4000-8000-000000000001', 'b0000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;
INSERT INTO match.team (user_id, level) VALUES
  ('11111111-1111-4111-8111-111111111111', 'admin')
ON CONFLICT (user_id) DO NOTHING;

-- 13.7 salus: program_state (singleton); shared: product_visibility.
INSERT INTO salus.program_state (updated_by)
SELECT '11111111-1111-4111-8111-111111111111' WHERE NOT EXISTS (SELECT 1 FROM salus.program_state);
INSERT INTO shared.product_visibility (product_name) VALUES ('vanguard')
ON CONFLICT (product_name) DO NOTHING;

-- 13.8 vanguard: cronograma CS, rejeição de evidência KR, perguntas NPS,
--      diffs de relatório, comentários e ratings de aula.
INSERT INTO vanguard.cs_cronograma_events (id, owner_id, title, event_date, team) VALUES
  ('c5c00000-0000-4000-8000-000000000001', 'cc000000-0000-4000-8000-0000000000c1', 'Reunião de alinhamento CS', CURRENT_DATE + 6, 'consultant')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.cs_cronograma_event_attendees (event_id, consultant_id) VALUES
  ('c5c00000-0000-4000-8000-000000000001', 'cc000000-0000-4000-8000-0000000000c1')
ON CONFLICT (event_id, consultant_id) DO NOTHING;
INSERT INTO vanguard.kr_evidence_rejections (id, review_id, company_id, consulting_session_id, kr_number, action_index, rejection_reason) VALUES
  ('cea71000-0000-4000-8000-000000000001', 'cea70000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'de000000-0000-4000-8000-000000000001', 1, 0, 'Evidência não comprova o resultado-chave.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.nps_questions (id, question_key, question_text) VALUES
  ('17750100-0000-4000-8000-000000000001', 'recomendaria', 'De 0 a 10, o quanto você recomendaria a consultoria?')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.report_diffs (id, session_id, report_type, original, edited, diff) VALUES
  ('4eb00000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-000000000001', 'devolutiva', '{"texto":"versão original"}'::jsonb, '{"texto":"versão editada"}'::jsonb, '{"alterado":true}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.trilha_aula_comments (id, aula_id, user_id, content) VALUES
  ('7a0c0000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'Excelente aula, muito clara!')
ON CONFLICT (id) DO NOTHING;
INSERT INTO vanguard.trilha_aula_ratings (id, aula_id, user_id, rating) VALUES
  ('7a0a0000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', 5)
ON CONFLICT (aula_id, user_id) DO NOTHING;

-- ===========================================================================
-- 14. Automação ClickSign (schema `automations`) — contratos assinados,
--     extração e o formulário de onboarding pós-contrato (o "typeform").
--     Alimenta a aba /hub#onboarding (admin e CS): sem estas linhas ela abre
--     vazia num stack novo, porque nada em prod chega aqui por outro caminho.
--
--     A cadeia é encadeada por FK e precisa desta ordem:
--       clicksign_signed_contracts → clicksign_contract_data
--         → onboarding_form_links → onboarding_form_responses
--
--     Os valores em `respostas` estão no formato de STORAGE (o mesmo que
--     normalizeFieldValue grava): CNPJ/CPF/CEP/RG só dígitos, telefone em
--     E.164, moeda em reais inteiros, data em ISO. A aba do Hub remascara na
--     tela — se alguém "consertar" isto para o formato bonito, o round-trip
--     da edição quebra.
--
--     Os 5 casos cobrem os estados que a tela precisa saber desenhar:
--       doc-seed-vanguard-1  respondido + conta criada (+ carimbo de edição)
--       doc-seed-iron-1      respondido, com uploads e showIf (cônjuge/filhos)
--       doc-seed-vanguard-2  enviado, aguardando resposta
--       doc-seed-iron-2      respondido, mas o provisionamento falhou
--       doc-seed-vanguard-3  link bloqueado (5 erros no desafio do e-mail)
-- ===========================================================================

-- 14.1 Evento de webhook (fase 1) — só para a tabela não ficar vazia; o
-- payload real traz PII dos signatários, aqui vai o mínimo.
INSERT INTO automations.clicksign_events (id, event_name, occurred_at, document_key, document_filename, document_status, fully_signed, payload) VALUES
  ('c1c50000-0000-4000-8000-000000000001', 'auto_close', now() - interval '20 days', 'doc-seed-vanguard-1', 'contrato-vanguard-acme.pdf', 'closed', true,
   '{"document":{"key":"doc-seed-vanguard-1","status":"closed"},"template":{"key":"vanguard"}}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 14.2 PDFs assinados (fase 2). O arquivo não existe no bucket local — a linha
-- só sustenta a FK da extração.
INSERT INTO automations.clicksign_signed_contracts (document_key, storage_path, file_size, downloaded_at) VALUES
  ('doc-seed-vanguard-1', 'doc-seed-vanguard-1/contrato.pdf', 184320, now() - interval '20 days'),
  ('doc-seed-iron-1',     'doc-seed-iron-1/contrato.pdf',     201728, now() - interval '15 days'),
  ('doc-seed-vanguard-2', 'doc-seed-vanguard-2/contrato.pdf', 176128, now() - interval '4 days'),
  ('doc-seed-iron-2',     'doc-seed-iron-2/contrato.pdf',     190464, now() - interval '9 days'),
  ('doc-seed-vanguard-3', 'doc-seed-vanguard-3/contrato.pdf', 172032, now() - interval '2 days')
ON CONFLICT (document_key) DO NOTHING;

-- 14.3 Dados extraídos do contrato (fase 3). É daqui que sai o prefill que o
-- formulário trava e o submit sobrescreve.
INSERT INTO automations.clicksign_contract_data
  (document_key, produto, razao_social, cnpj, representante_nome, representante_email, representante_telefone,
   valor_total_centavos, parcelas_qtd, parcela_valor_centavos, data_contrato, extraction_status, extractor_version, attempts, extracted_at) VALUES
  ('doc-seed-vanguard-1', 'vanguard', 'ACME COMERCIO DE CAFES LTDA', '19876543000121', 'Helena Marques',   'helena@acmecafes.com.br',  '+5561983859034', 4800000, 12, 400000, CURRENT_DATE - 20, 'extracted', 'regex-v1', 1, now() - interval '20 days'),
  ('doc-seed-iron-1',     'iron',     'BETA SOLUCOES INDUSTRIAIS ME', '27654321000188', 'Rodrigo Nunes',    'rodrigo@betasolucoes.com', '+5511987654321', 9600000, 10, 960000, CURRENT_DATE - 15, 'extracted', 'regex-v1', 1, now() - interval '15 days'),
  ('doc-seed-vanguard-2', 'vanguard', 'GAMMA ESTETICA AVANCADA LTDA', '31234567000109', 'Patricia Oliveira','patricia@gammaestetica.com.br', '+5521998877665', 4800000, 12, 400000, CURRENT_DATE - 4,  'extracted', 'regex-v1', 1, now() - interval '4 days'),
  ('doc-seed-iron-2',     'iron',     'DELTA LOGISTICA EIRELI',      '40987654000132', 'Marcos Tavares',   'marcos@deltalog.com.br',   '+5541996655443', 9600000, 10, 960000, CURRENT_DATE - 9,  'extracted', 'regex-v1', 1, now() - interval '9 days'),
  ('doc-seed-vanguard-3', 'vanguard', 'EPSILON MODA LTDA',           '55432109000176', 'Juliana Prado',    'juliana@epsilonmoda.com',  '+5548991122334', 4800000, 12, 400000, CURRENT_DATE - 2,  'extracted', 'regex-v1', 1, now() - interval '2 days')
ON CONFLICT (document_key) DO NOTHING;

-- 14.4 Magic links do formulário (fase 4) + desfecho do provisionamento
-- (fase 5). token_hash é sha256 hex (64 chars) e é UNIQUE — os valores abaixo
-- são placeholders; nenhum token real abre estes links.
INSERT INTO automations.onboarding_form_links
  (id, document_key, produto, email_destino, token_hash, status, challenge_attempts, send_attempts,
   provision_status, provision_error, provisioned_user_id, expires_at, sent_at, submitted_at, created_at) VALUES
  ('0b000000-0000-4000-8000-000000000001', 'doc-seed-vanguard-1', 'vanguard', 'helena@acmecafes.com.br', repeat('a1', 32),
   'submitted', 0, 1, 'created', NULL, 'c1111111-1111-4111-8111-111111111111',
   now() + interval '10 days', now() - interval '19 days', now() - interval '18 days', now() - interval '20 days'),
  ('0b000000-0000-4000-8000-000000000002', 'doc-seed-iron-1', 'iron', 'rodrigo@betasolucoes.com', repeat('b2', 32),
   'submitted', 0, 1, 'attached', NULL, 'af000000-0000-4000-8000-000000000003',
   now() + interval '15 days', now() - interval '14 days', now() - interval '13 days', now() - interval '15 days'),
  ('0b000000-0000-4000-8000-000000000003', 'doc-seed-vanguard-2', 'vanguard', 'patricia@gammaestetica.com.br', repeat('c3', 32),
   'sent', 1, 1, NULL, NULL, NULL,
   now() + interval '26 days', now() - interval '4 days', NULL, now() - interval '4 days'),
  ('0b000000-0000-4000-8000-000000000004', 'doc-seed-iron-2', 'iron', 'marcos@deltalog.com.br', repeat('d4', 32),
   'submitted', 0, 1, 'email_failed', 'sendCredentialsEmail: 422 recipient rejected', NULL,
   now() + interval '21 days', now() - interval '8 days', now() - interval '7 days', now() - interval '9 days'),
  ('0b000000-0000-4000-8000-000000000005', 'doc-seed-vanguard-3', 'vanguard', 'juliana@epsilonmoda.com', repeat('e5', 32),
   'blocked', 5, 1, NULL, NULL, NULL,
   now() + interval '28 days', now() - interval '2 days', NULL, now() - interval '2 days')
ON CONFLICT (document_key) DO NOTHING;

-- 14.5 Respostas. `updated_by` na primeira linha simula uma correção já feita
-- pelo CS (cs.local) — é o que faz a gaveta mostrar "Editado por ... em ...".
-- Em doc-seed-vanguard-1 vai de propósito uma chave FORA das seções
-- (`origem_indicacao_legado`): a aba tem que exibi-la em "Outras respostas"
-- em vez de engolir o dado.
INSERT INTO automations.onboarding_form_responses (document_key, respostas, submitted_at, updated_at, updated_by) VALUES
  ('doc-seed-vanguard-1', '{
    "nome_completo": "Helena Marques",
    "email": "helena@acmecafes.com.br",
    "whatsapp": "+5561983859034",
    "instagram_pessoal": "@helena.marques",
    "data_nascimento": "1985-03-12",
    "endereco_residencial": "SQS 210, Bloco C, Apt 402 - Brasília/DF",
    "hobbies": "Corrida de rua, leitura e torrar café em casa",
    "estado_civil": "Casado(a)",
    "qtd_filhos": "2",
    "nome_empresa": "ACME COMERCIO DE CAFES LTDA",
    "cnpj": "19876543000121",
    "instagram_empresa": "@acmecafes",
    "indicacao": "Indicação de um ex-aluno do Vanguard",
    "idade_empresa": "8",
    "qtd_unidades": "3",
    "endereco_matriz": "SIA Trecho 3, Lote 625 - Brasília/DF",
    "tem_socios": "1",
    "segmento": "Alimentação e Bebidas",
    "descricao_servicos": "Torrefação própria e três cafeterias em Brasília, com venda de grãos no atacado para restaurantes.",
    "faturamento_medio_2025": "180000",
    "previsao_faturamento_2026": "260000",
    "qtd_colaboradores": "34",
    "ticket_medio": "42",
    "maiores_dores": "1) Margem apertada no atacado; 2) Time comercial sem processo; 3) Caixa apertado nos meses de baixa.",
    "expectativas_vanguard": "Estruturar o comercial e sair da operação para conseguir abrir a quarta unidade.",
    "ja_participou_brl": "Sim, participei do Imersão em 2024",
    "complemento": "Prefiro reuniões no início da manhã.",
    "origem_indicacao_legado": "campanha-2024-q3"
  }'::jsonb, now() - interval '18 days', now() - interval '11 days', 'c5000000-0000-4000-8000-0000000000c5'),

  -- Iron: exercita os campos condicionais (Casado + 2 filhos → cônjuge e
  -- filhos 1/2 aparecem, 3/4 não) e os uploads. Os arquivos NÃO existem no
  -- bucket local, então a pré-visualização cai no fallback — que é
  -- justamente o caminho que vale ver desenhado.
  ('doc-seed-iron-1', '{
    "nome_completo": "Rodrigo Nunes",
    "whatsapp": "+5511987654321",
    "email": "rodrigo@betasolucoes.com",
    "nome_cracha": "Rodrigo",
    "instagram": "@rodrigonunes",
    "sexo": "Masculino",
    "rg": "123456789",
    "cpf": "52998224725",
    "contato_emergencia": "Ana Nunes - (11) 98888-7777",
    "data_nascimento": "1979-11-04",
    "estado_civil": "Casado(a)",
    "endereco": "Rua das Palmeiras, 1200",
    "endereco_complemento": "Casa 2",
    "cidade": "São Paulo",
    "estado": "SP",
    "cep": "04567000",
    "pais": "Brasil",
    "nome_conjuge": "Ana Nunes",
    "idade_conjuge": "44",
    "data_nascimento_conjuge": "1981-06-22",
    "qtd_filhos": "2",
    "filho1_nome": "Pedro Nunes",
    "filho1_nascimento": "2012-02-18",
    "filho2_nome": "Laura Nunes",
    "filho2_nascimento": "2016-09-30",
    "hobbies": "Ciclismo e churrasco com a família",
    "foto_path": "doc-seed-iron-1/foto",
    "restricao_alimentar": "Intolerância a lactose",
    "necessidade_especial": "Nenhuma",
    "esportes": "Ciclismo de estrada",
    "tamanho_camiseta": "G",
    "numero_calcado": "42",
    "estilo_musical": "Rock nacional",
    "nome_empresa": "BETA SOLUCOES INDUSTRIAIS ME",
    "cnpj": "27654321000188",
    "inscricao_estadual": "110042490114",
    "telefone_empresa": "+551133334444",
    "funcao_empresa": "Diretor industrial",
    "qtd_colaboradores": "68",
    "faturamento_ultimo_ano": "7200000",
    "expectativa_faturamento": "9500000",
    "logo_path": "doc-seed-iron-1/logo",
    "resumo_empresa": "Fabricação de peças usinadas sob medida para a indústria automotiva.",
    "empresa_endereco": "Av. Industrial, 4500",
    "empresa_complemento": "Galpão 3",
    "empresa_cidade": "Diadema",
    "empresa_estado": "SP",
    "empresa_cep": "09950000",
    "empresa_pais": "Brasil"
  }'::jsonb, now() - interval '13 days', NULL, NULL),

  -- Provisionamento falhou (e-mail rejeitado): respostas existem e precisam
  -- ficar editáveis para o time corrigir o e-mail e reprocessar.
  ('doc-seed-iron-2', '{
    "nome_completo": "Marcos Tavares",
    "whatsapp": "+5541996655443",
    "email": "marcos@deltalog.com.br",
    "nome_cracha": "Marcos",
    "instagram": "@marcostavares",
    "sexo": "Masculino",
    "rg": "987654321",
    "cpf": "15350946056",
    "contato_emergencia": "Beatriz Tavares - (41) 99555-4433",
    "data_nascimento": "1988-07-19",
    "estado_civil": "Solteiro(a)",
    "endereco": "Rua XV de Novembro, 880",
    "endereco_complemento": "Apto 91",
    "cidade": "Curitiba",
    "estado": "PR",
    "cep": "80020310",
    "pais": "Brasil",
    "qtd_filhos": "Não tenho filhos",
    "hobbies": "Trilha e fotografia",
    "restricao_alimentar": "Nenhuma",
    "necessidade_especial": "Nenhuma",
    "esportes": "Corrida",
    "tamanho_camiseta": "M",
    "numero_calcado": "40",
    "estilo_musical": "MPB",
    "nome_empresa": "DELTA LOGISTICA EIRELI",
    "cnpj": "40987654000132",
    "inscricao_estadual": "9012345678",
    "telefone_empresa": "+554133221100",
    "funcao_empresa": "Sócio-administrador",
    "qtd_colaboradores": "25",
    "faturamento_ultimo_ano": "3400000",
    "expectativa_faturamento": "4800000",
    "resumo_empresa": "Transporte rodoviário de cargas fracionadas no Sul do país.",
    "empresa_endereco": "Rodovia BR-116, km 92",
    "empresa_complemento": "Pátio 4",
    "empresa_cidade": "Curitiba",
    "empresa_estado": "PR",
    "empresa_cep": "81690000",
    "empresa_pais": "Brasil"
  }'::jsonb, now() - interval '7 days', NULL, NULL)
ON CONFLICT (document_key) DO NOTHING;

-- Fase 2c — Cadastro do Pulso (Salus) para o shared.
--
-- Fecha para o Salus o que a BRL-223b fez para o Maestro: o cadastro do
-- formulário de evento (/pulso/acesso/<slug>) passa a viver em shared.profiles
-- (pessoa) + shared.companies (empresa), e salus.business_profiles deixa de ser
-- fonte de dado. A 20260715100000 registrou explicitamente que atlas/salus
-- tinham ficado de fora; esta migration cobre o salus.
--
-- Dores e expectativas NÃO vão para shared.companies. Decisão da BRL-295:
-- resposta dada dentro de um produto é dado DO PRODUTO — main_pain_points foi
-- inclusive removida de shared.companies naquela migration. Elas viram uma
-- submissão sintética 'onboarding-salus' em salus.activity_submissions,
-- espelhando o 'onboarding-maestro'.
--
-- O que esta migration faz:
--   1. Reescreve salus.ensure_user_role() para parar de semear
--      salus.business_profiles (a linha vazia existia só para o gate de setup).
--   2. Faz o backfill dos cadastros existentes para o shared.
--   3. Faz o backfill de dores/expectativas para 'onboarding-salus'.
--
-- A tabela salus.business_profiles é DELIBERADAMENTE mantida como está, sem
-- escrita e sem leitura, para permitir conferir o backfill em produção. A
-- quarentena dela fica para uma issue de corte final, na mesma disciplina da
-- BRL-224 -> BRL-335.

-- ---------------------------------------------------------------------------
-- 1. ensure_user_role() sem o seed de business_profiles
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "salus"."ensure_user_role"() RETURNS "salus"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public'
    AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role_v2         shared.app_role_v2;
  v_is_global_admin boolean;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'salus'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
  IF v_role_v2 IS NOT NULL THEN
    RETURN CASE WHEN v_role_v2 = 'admin'
                THEN 'admin'::salus.app_role
                ELSE 'student'::salus.app_role END;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (v_user_id, 'salus', 'admin')
    ON CONFLICT DO NOTHING;
    RETURN 'admin'::salus.app_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'salus'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'salus', 'client')
  ON CONFLICT DO NOTHING;

  RETURN 'student'::salus.app_role;
END;
$$;

COMMENT ON FUNCTION "salus"."ensure_user_role"() IS 'Self-heal RPC. Returns the caller''s salus role from shared.user_roles_v2 (v2 vocabulary mapped back to admin/student); if missing, provisions ''admin'' for global admins (any role=admin in v2) and ''client'' for users with an active salus entitlement. Otherwise returns NULL. Fase 2c: não semeia mais salus.business_profiles — o cadastro vive em shared.profiles/companies.';

-- ---------------------------------------------------------------------------
-- 2. Backfill do cadastro para o shared
-- ---------------------------------------------------------------------------

-- 2a. Pessoa. Só preenche o que está VAZIO no shared — nunca sobrescreve.
UPDATE shared.profiles p
SET
  full_name          = COALESCE(NULLIF(btrim(p.full_name), ''), NULLIF(btrim(bp.full_name), '')),
  phone              = COALESCE(p.phone, NULLIF(btrim(bp.phone), '')),
  instagram_personal = COALESCE(p.instagram_personal, NULLIF(btrim(bp.instagram_personal), '')),
  linkedin_personal  = COALESCE(p.linkedin_personal, NULLIF(btrim(bp.linkedin_personal), '')),
  accepted_terms_at  = COALESCE(p.accepted_terms_at, bp.accepted_terms_at)
FROM salus.business_profiles bp
WHERE p.id = bp.user_id;

-- 2b. Empresa, para quem tem company_name e ainda não tem empresa primária.
--
-- number_employees: integer no salus, text no shared.
-- current_monthly_revenue: rótulo de faixa (text) no salus, NUMERIC no shared.
-- Convertemos pegando o PONTO MÉDIO da faixa. Os rótulos abaixo são cópia
-- literal de REVENUE_BRACKET_MIDPOINTS em
-- src/components/maestro/enrollment-form-helpers.tsx — inclusive o travessão
-- (–, U+2013), que NÃO é hífen. Conferido contra os dados de produção em
-- 20/07: 138 das 147 linhas casam com um destes rótulos, 8 são NULL e 1 tem
-- número cru (tratada no COALESCE abaixo).
-- Um laço, e não um INSERT ... RETURNING em massa: a empresa criada precisa
-- voltar para o SEU dono, e nome de empresa não é chave (dois usuários podem
-- digitar o mesmo nome). Hoje não há colisão em prod, mas o mesmo SQL roda em
-- reset local e em branch — a versão por linha é correta por construção.
-- São ~144 linhas; custo irrelevante.
DO $$
DECLARE
  c          record;
  v_company  uuid;
  v_revenue  numeric;
  v_count    integer := 0;
BEGIN
  FOR c IN
    SELECT
      bp.user_id,
      btrim(bp.company_name) AS company_name,
      bp.segment, bp.main_product, bp.years_in_business, bp.number_employees,
      btrim(bp.current_monthly_revenue) AS current_monthly_revenue,
      bp.projected_annual_revenue, bp.average_ticket, bp.has_partners,
      bp.website, bp.instagram_enterprise, bp.linkedin_company
    FROM salus.business_profiles bp
    JOIN shared.profiles p ON p.id = bp.user_id
    WHERE bp.company_name IS NOT NULL
      AND btrim(bp.company_name) <> ''
      AND p.company_id IS NULL
  LOOP
    v_revenue := CASE btrim(c.current_monthly_revenue)
      WHEN 'Até R$ 10 mil'               THEN 5000
      WHEN 'R$ 10 mil – R$ 30 mil'       THEN 20000
      WHEN 'R$ 30 mil – R$ 50 mil'       THEN 40000
      WHEN 'R$ 50 mil – R$ 100 mil'      THEN 75000
      WHEN 'R$ 100 mil – R$ 250 mil'     THEN 175000
      WHEN 'R$ 250 mil – R$ 500 mil'     THEN 375000
      WHEN 'R$ 500 mil – R$ 1 milhão'    THEN 750000
      WHEN 'R$ 1 milhão – R$ 5 milhões'  THEN 3000000
      WHEN 'Acima de R$ 5 milhões'       THEN 5000000
      -- 1 linha em prod guarda o número cru em vez do rótulo.
      ELSE CASE WHEN c.current_monthly_revenue ~ '^[0-9]+(\.[0-9]+)?$'
                THEN c.current_monthly_revenue::numeric END
    END;

    INSERT INTO shared.companies (
      name, segment, services_description, years_in_business, number_employees,
      current_monthly_revenue, projected_annual_revenue, average_ticket,
      has_partners, website, instagram_handle, linkedin_handle,
      source, journey_status, is_active
    ) VALUES (
      c.company_name, c.segment, c.main_product, c.years_in_business,
      c.number_employees::text, v_revenue, c.projected_annual_revenue,
      c.average_ticket, c.has_partners, c.website, c.instagram_enterprise,
      c.linkedin_company, 'salus', 'client_registered', false
    )
    RETURNING id INTO v_company;

    UPDATE shared.profiles SET company_id = v_company WHERE id = c.user_id;
    v_count := v_count + 1;
  END LOOP;

  RAISE NOTICE 'Fase 2c: % empresa(s) criada(s) a partir de salus.business_profiles', v_count;
END $$;

-- 2c. Definição da atividade sintética.
--
-- Diferença do Maestro que quase passou batido: salus.activity_submissions tem
-- FK activity_key -> salus.activity_definitions (maestro.activity_submissions
-- NÃO tem). Sem esta linha, tanto o backfill abaixo quanto o insert do
-- salus-enroll violam a FK — no enroll o erro é engolido como não-fatal, então
-- falharia em silêncio.
--
-- kind='aplique_agora' é o único que dispensa system_prompt
-- (activity_definitions_prompt_required). day/bloco_id 0 = fora do programa,
-- mesma convenção do 'onboarding-maestro', do 'salus-dia-output' e do
-- 'salus-planejamento'.
--
-- A POSIÇÃO é calculada, não fixa. A tabela tem DUAS restrições únicas: a PK em
-- activity_key e o índice uq_salus_activity_definitions_position em
-- (day, bloco_id, order_in_block). Um ON CONFLICT (activity_key) só cobre a
-- primeira — a versão anterior desta migration fixava (0,0,0) e quebrou em prod
-- com 23505, porque lá essa posição já é do 'salus-dia-output'. No banco local
-- a posição estava livre (o catálogo local é bem menor que o de prod), então o
-- supabase:reset passava limpo. Pegar o próximo order_in_block livre do bloco
-- (0,0) funciona nos dois.
INSERT INTO salus.activity_definitions (activity_key, kind, day, bloco_id, order_in_block, title)
SELECT
  'onboarding-salus',
  'aplique_agora',
  0,
  0,
  COALESCE(
    (SELECT max(order_in_block) FROM salus.activity_definitions WHERE day = 0 AND bloco_id = 0),
    -1
  ) + 1,
  'Onboarding do Pulso'
WHERE NOT EXISTS (
  SELECT 1 FROM salus.activity_definitions WHERE activity_key = 'onboarding-salus'
);

-- 2d. Dores e expectativas -> submissão sintética 'onboarding-salus'.
INSERT INTO salus.activity_submissions (user_id, activity_key, day, bloco_id, input, output)
SELECT
  bp.user_id,
  'onboarding-salus',
  0,
  0,
  jsonb_strip_nulls(jsonb_build_object(
    'main_pain_points',   NULLIF(btrim(bp.main_pain_points), ''),
    'salus_expectations', NULLIF(btrim(bp.salus_expectations), '')
  )),
  '{}'::jsonb
FROM salus.business_profiles bp
WHERE COALESCE(NULLIF(btrim(bp.main_pain_points), ''), NULLIF(btrim(bp.salus_expectations), '')) IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM salus.activity_submissions s
    WHERE s.user_id = bp.user_id AND s.activity_key = 'onboarding-salus'
  );

COMMENT ON TABLE salus.business_profiles IS
  'LEGADA (Fase 2c, 20/07/2026): não é mais lida nem escrita. O cadastro vive em shared.profiles + shared.companies e as dores/expectativas na atividade onboarding-salus. Mantida temporariamente para conferência do backfill; quarentena no corte final.';

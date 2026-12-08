-- Fase 2c — Cadastro do Atlas para o shared.
--
-- Fecha para o Atlas o que a 20260713150000 (BRL-223b) fez para o Maestro e a
-- 20260720170000 fez para o Pulso: o cadastro do formulário de evento
-- (/atlas/acesso/<slug>) passa a viver em shared.profiles (pessoa) +
-- shared.companies (empresa), e atlas.business_profiles deixa de ser fonte de
-- dado. A 20260715100000 registrou explicitamente que atlas/salus tinham
-- ficado de fora; a do salus saiu em julho, esta cobre o atlas.
--
-- Dores e expectativas NÃO vão para shared.companies. Decisão da BRL-295:
-- resposta dada dentro de um produto é dado DO PRODUTO — main_pain_points foi
-- inclusive removida de shared.companies naquela migration. Elas viram uma
-- submissão sintética 'onboarding-atlas' em atlas.activity_submissions,
-- espelhando o 'onboarding-maestro' e o 'onboarding-salus'.
--
-- DIFERENÇA em relação à migration gêmea do Pulso: lá a empresa recém-criada
-- era ligada ao dono com `UPDATE shared.profiles SET company_id = ...`. Essa
-- coluna MORREU na Fase 3 do TI-390 (20260730160000) — a pertença agora é uma
-- linha em shared.users_companies. Copiar a 20260720170000 literalmente
-- quebraria com "column company_id does not exist".
--
-- O que esta migration faz:
--   1. Reescreve atlas.ensure_user_role() para parar de semear
--      atlas.business_profiles (a linha vazia existia só para o gate de setup).
--   2. Cria a definition da atividade sintética 'onboarding-atlas'.
--   3. Faz o backfill dos cadastros existentes para o shared.
--   4. Faz o backfill de dores/expectativas para 'onboarding-atlas'.
--
-- A tabela atlas.business_profiles é DELIBERADAMENTE mantida como está, sem
-- escrita e sem leitura, para permitir conferir o backfill em produção. A
-- quarentena dela fica para uma issue de corte final, na mesma disciplina da
-- BRL-224 -> BRL-335 e do Pulso.

-- ---------------------------------------------------------------------------
-- 1. ensure_user_role() sem o seed de business_profiles
-- ---------------------------------------------------------------------------
-- Cópia da versão vigente (20260730150000, gate por entitlement de empresa)
-- com os três INSERT INTO atlas.business_profiles removidos. Sem eles a função
-- não precisa mais ler auth.users, então as variáveis de e-mail/nome saem
-- junto. O gate continua sendo shared.has_active_entitlement.
CREATE OR REPLACE FUNCTION "atlas"."ensure_user_role"() RETURNS "atlas"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public'
    AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role_v2         shared.app_role_v2;
  v_is_global_admin boolean;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'atlas'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
  IF v_role_v2 IS NOT NULL THEN
    RETURN CASE WHEN v_role_v2 = 'admin'
                THEN 'admin'::atlas.app_role
                ELSE 'student'::atlas.app_role END;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (v_user_id, 'atlas', 'admin')
    ON CONFLICT DO NOTHING;
    RETURN 'admin'::atlas.app_role;
  END IF;

  -- Gate por empresa (Fase 2 TI-390) — sem o bypass de staff: staff caiu nos
  -- ramos acima.
  IF NOT shared.has_active_entitlement(v_user_id, 'atlas'::public.product_name) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'atlas', 'client')
  ON CONFLICT DO NOTHING;

  RETURN 'student'::atlas.app_role;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Definição da atividade sintética
-- ---------------------------------------------------------------------------
-- atlas.activity_submissions tem FK activity_key -> atlas.activity_definitions
-- (maestro.activity_submissions NÃO tem). Sem esta linha, tanto o backfill
-- abaixo quanto o insert do atlas-enroll violam a FK — no enroll o erro é
-- engolido como não-fatal, então falharia em silêncio.
--
-- kind='aplique_agora' é o único que dispensa system_prompt
-- (activity_definitions_prompt_required). day/bloco_id 0 = fora do programa,
-- mesma convenção do 'onboarding-maestro', do 'atlas-dia-output' e do
-- 'atlas-planejamento'.
--
-- A POSIÇÃO é calculada, não fixa. A tabela tem DUAS restrições únicas: a PK em
-- activity_key e o índice uq_atlas_activity_definitions_position em
-- (day, bloco_id, order_in_block). Um ON CONFLICT (activity_key) só cobre a
-- primeira — no Pulso a versão com posição fixa (0,0,0) quebrou em prod com
-- 23505, porque lá essa posição já era do 'salus-dia-output'. O catálogo local
-- é bem menor que o de prod, então o reset passava limpo e o erro só aparecia
-- depois do merge. Pegar o próximo order_in_block livre do bloco (0,0)
-- funciona nos dois.
INSERT INTO atlas.activity_definitions (activity_key, kind, day, bloco_id, order_in_block, title)
SELECT
  'onboarding-atlas',
  'aplique_agora',
  0,
  0,
  COALESCE(
    (SELECT max(order_in_block) FROM atlas.activity_definitions WHERE day = 0 AND bloco_id = 0),
    -1
  ) + 1,
  'Onboarding do Atlas'
WHERE NOT EXISTS (
  SELECT 1 FROM atlas.activity_definitions WHERE activity_key = 'onboarding-atlas'
);

-- ---------------------------------------------------------------------------
-- 3. Backfill do cadastro existente
-- ---------------------------------------------------------------------------

-- 3a. Pessoa. Só preenche o que está VAZIO no shared — nunca sobrescreve.
-- O telefone entra cru; a normalização para E.164 é do trigger que a
-- 20260723130000 (BRL-207b) instalou em shared.profiles.
UPDATE shared.profiles p
SET
  full_name          = COALESCE(NULLIF(btrim(p.full_name), ''), NULLIF(btrim(bp.full_name), '')),
  phone              = COALESCE(p.phone, NULLIF(btrim(bp.phone), '')),
  instagram_personal = COALESCE(p.instagram_personal, NULLIF(btrim(bp.instagram_personal), '')),
  linkedin_personal  = COALESCE(p.linkedin_personal, NULLIF(btrim(bp.linkedin_personal), '')),
  tiktok_personal    = COALESCE(p.tiktok_personal, NULLIF(btrim(bp.tiktok_personal), '')),
  accepted_terms_at  = COALESCE(p.accepted_terms_at, bp.accepted_terms_at)
FROM atlas.business_profiles bp
WHERE p.id = bp.user_id;

-- 3b. Empresa, para quem tem company_name e ainda não tem NENHUMA pertença.
--
-- number_employees: integer no atlas, text no shared.
-- current_monthly_revenue: rótulo de faixa (text) no atlas, NUMERIC no shared.
-- Convertemos pegando o PONTO MÉDIO da faixa. Os rótulos abaixo são cópia
-- literal de REVENUE_BRACKET_MIDPOINTS em
-- src/components/maestro/enrollment-form-helpers.tsx — inclusive o travessão
-- (–, U+2013), que NÃO é hífen. Quem não casar com nenhum rótulo e não for
-- número cru fica NULL, que é o comportamento aceito da coluna.
--
-- Um laço, e não um INSERT ... RETURNING em massa: a empresa criada precisa
-- voltar para o SEU dono, e nome de empresa não é chave (dois usuários podem
-- digitar o mesmo nome).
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
    FROM atlas.business_profiles bp
    JOIN shared.profiles p ON p.id = bp.user_id
    WHERE bp.company_name IS NOT NULL
      AND btrim(bp.company_name) <> ''
      AND NOT EXISTS (
        SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = bp.user_id
      )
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
      c.linkedin_company, 'atlas', 'client_registered', false
    )
    RETURNING id INTO v_company;

    -- Fase 3 TI-390: a pertença é users_companies, não profiles.company_id.
    INSERT INTO shared.users_companies (company_id, user_id)
    VALUES (v_company, c.user_id)
    ON CONFLICT DO NOTHING;

    v_count := v_count + 1;
  END LOOP;

  RAISE NOTICE 'Fase 2c: % empresa(s) criada(s) a partir de atlas.business_profiles', v_count;
END $$;

-- 3c. Dores e expectativas -> submissão sintética 'onboarding-atlas'.
INSERT INTO atlas.activity_submissions (user_id, activity_key, day, bloco_id, input, output)
SELECT
  bp.user_id,
  'onboarding-atlas',
  0,
  0,
  jsonb_strip_nulls(jsonb_build_object(
    'main_pain_points',   NULLIF(btrim(bp.main_pain_points), ''),
    'atlas_expectations', NULLIF(btrim(bp.atlas_expectations), '')
  )),
  '{}'::jsonb
FROM atlas.business_profiles bp
WHERE COALESCE(NULLIF(btrim(bp.main_pain_points), ''), NULLIF(btrim(bp.atlas_expectations), '')) IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM atlas.activity_submissions s
    WHERE s.user_id = bp.user_id AND s.activity_key = 'onboarding-atlas'
  );

COMMENT ON TABLE atlas.business_profiles IS
  'LEGADA (Fase 2c, 24/08/2026): não é mais lida nem escrita. O cadastro vive em shared.profiles + shared.companies e as dores/expectativas na atividade onboarding-atlas. Mantida temporariamente para conferência do backfill; quarentena no corte final.';

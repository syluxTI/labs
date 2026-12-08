-- BRL-223 Fase 2b (M2) — migração de dados: maestro.business_profiles →
-- shared.profiles (pessoa) + shared.companies (empresa).
--
-- Números de prod na data do desenho (2026-07-13): 531 linhas em
-- business_profiles; 158 usuários já com profiles.company_id (63 com nome de
-- empresa divergente → viram empresa ADICIONAL); 39 sem empresa nomeada;
-- 102 linhas em maestro.businesses (só pagos; 9 usuários com 2 negócios).
--
-- Regras:
--   * Pessoa: nunca sobrescrever o que já existe no shared (COALESCE).
--   * Empresa primária: só para quem tem profiles.company_id NULL (o campo é
--     imutável quando preenchido — a empresa Vanguard permanece primária).
--   * Cliente Vanguard com empresa maestro divergente: empresa ADICIONAL +
--     linha de sócio em shared.company_products (pertença, sem role).
--   * Faturamento: rótulo categórico (REVENUE_BRACKETS) → ponto médio NUMERIC
--     (decisão de 2026-07-13; a faixa original fica no snapshot de quarentena).
--     Prod contém APENAS os 9 rótulos canônicos (conferido em 2026-07-13);
--     variantes legadas do seed local também são mapeadas. Rótulo desconhecido
--     ABORTA a migração (guarda) em vez de virar NULL silencioso.

-- ---------------------------------------------------------------------------
-- (0) Helper temporário de conversão de faixa de faturamento.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "shared"."_brl223b_bracket_to_numeric"(v text) RETURNS numeric
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT CASE btrim(v)
    -- 9 rótulos canônicos (src/components/maestro/enrollment-form-helpers.tsx)
    WHEN 'Até R$ 10 mil'              THEN 5000
    WHEN 'R$ 10 mil – R$ 30 mil'      THEN 20000
    WHEN 'R$ 30 mil – R$ 50 mil'      THEN 40000
    WHEN 'R$ 50 mil – R$ 100 mil'     THEN 75000
    WHEN 'R$ 100 mil – R$ 250 mil'    THEN 175000
    WHEN 'R$ 250 mil – R$ 500 mil'    THEN 375000
    WHEN 'R$ 500 mil – R$ 1 milhão'   THEN 750000
    WHEN 'R$ 1 milhão – R$ 5 milhões' THEN 3000000
    WHEN 'Acima de R$ 5 milhões'      THEN 5000000  -- faixa aberta: piso
    -- Variantes legadas (presentes no seed local; ausentes em prod em 13/07)
    WHEN 'Até R$ 10.000'              THEN 5000
    WHEN 'R$ 10.000 a R$ 30.000'      THEN 20000
    WHEN 'R$ 30.000 a R$ 50.000'      THEN 40000
    WHEN 'R$ 50.000 a R$ 100.000'     THEN 75000
    WHEN 'R$ 100.000 a R$ 250.000'    THEN 175000
    WHEN 'R$ 250.000 a R$ 500.000'    THEN 375000
    WHEN 'R$ 500.000 a R$ 1.000.000'  THEN 750000
    WHEN 'Acima de R$ 1.000.000'      THEN 1000000
    ELSE NULL
  END;
$$;

-- Guarda: nenhum rótulo não-nulo pode ficar sem mapeamento.
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(DISTINCT t.current_monthly_revenue, ' | ') INTO bad
  FROM (
    SELECT current_monthly_revenue FROM maestro.business_profiles
    UNION ALL
    SELECT current_monthly_revenue FROM maestro.businesses
  ) t
  WHERE t.current_monthly_revenue IS NOT NULL
    AND btrim(t.current_monthly_revenue) <> ''
    AND shared._brl223b_bracket_to_numeric(t.current_monthly_revenue) IS NULL;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'BRL-223 2b: rótulos de faturamento sem mapeamento: %', bad;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- (1) Vínculo produto→empresa canônica: maestro.businesses.company_id.
--     businesses segue viva como escopo interno do produto (atividades por
--     negócio/produto); a empresa canônica passa a morar em shared.companies.
-- ---------------------------------------------------------------------------
ALTER TABLE "maestro"."businesses"
  ADD COLUMN IF NOT EXISTS "company_id" uuid REFERENCES "shared"."companies"("id");

COMMENT ON COLUMN "maestro"."businesses"."company_id" IS
  'Empresa canônica em shared.companies (BRL-223 Fase 2b).';

-- ---------------------------------------------------------------------------
-- (2) Pessoa → shared.profiles (nunca sobrescreve valor existente).
--     full_name/email não são tocados (fonte única desde a Fase 2a).
--     LEAST(NULL, x) = x em Postgres — mantém o aceite mais antigo.
-- ---------------------------------------------------------------------------
UPDATE shared.profiles sp SET
  phone              = COALESCE(sp.phone,              NULLIF(btrim(bp.phone), '')),
  instagram_personal = COALESCE(sp.instagram_personal, NULLIF(btrim(bp.instagram_personal), '')),
  linkedin_personal  = COALESCE(sp.linkedin_personal,  NULLIF(btrim(bp.linkedin_personal), '')),
  tiktok_personal    = COALESCE(sp.tiktok_personal,    NULLIF(btrim(bp.tiktok_personal), '')),
  accepted_terms_at  = LEAST(sp.accepted_terms_at, bp.accepted_terms_at)
FROM maestro.business_profiles bp
WHERE bp.user_id = sp.id;

-- ---------------------------------------------------------------------------
-- (3) Empresa PRIMÁRIA para quem não tem profiles.company_id.
--     Fonte: maestro.businesses primária (mais rica, só pagos) com COALESCE
--     de business_profiles (única fonte p/ usuários de evento).
--     Tabela temporária para a sequência INSERT→UPDATEs ser determinística.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE _brl223b_primary ON COMMIT DROP AS
SELECT
  bp.user_id,
  gen_random_uuid() AS cid,
  b.id AS biz_id,
  COALESCE(NULLIF(btrim(b.name), ''), NULLIF(btrim(bp.company_name), ''))       AS name,
  COALESCE(NULLIF(btrim(b.segment), ''), NULLIF(btrim(bp.segment), ''))         AS segment,
  COALESCE(b.number_employees, bp.number_employees)::text                       AS number_employees,
  COALESCE(b.years_in_business, bp.years_in_business)::numeric                  AS years_in_business,
  shared._brl223b_bracket_to_numeric(
    COALESCE(NULLIF(btrim(b.current_monthly_revenue), ''),
             NULLIF(btrim(bp.current_monthly_revenue), '')))                    AS current_monthly_revenue,
  COALESCE(b.projected_annual_revenue, bp.projected_annual_revenue)             AS projected_annual_revenue,
  bp.average_ticket                                                             AS average_ticket,
  COALESCE(b.has_partners, bp.has_partners)                                     AS has_partners,
  COALESCE(NULLIF(btrim(b.main_pain_points), ''), NULLIF(btrim(bp.main_pain_points), ''))         AS main_pain_points,
  COALESCE(NULLIF(btrim(b.website), ''), NULLIF(btrim(bp.website), ''))                           AS website,
  COALESCE(NULLIF(btrim(b.instagram_enterprise), ''), NULLIF(btrim(bp.instagram_enterprise), '')) AS instagram_handle,
  COALESCE(NULLIF(btrim(b.linkedin_company), ''), NULLIF(btrim(bp.linkedin_company), ''))         AS linkedin_handle,
  COALESCE(NULLIF(btrim(b.tiktok_enterprise), ''), NULLIF(btrim(bp.tiktok_enterprise), ''))       AS tiktok_handle,
  NULLIF(btrim(bp.main_product), '')                                            AS services_description
FROM maestro.business_profiles bp
JOIN shared.profiles sp ON sp.id = bp.user_id AND sp.company_id IS NULL
LEFT JOIN maestro.businesses b ON b.user_id = bp.user_id AND b.is_primary
WHERE COALESCE(NULLIF(btrim(b.name), ''), NULLIF(btrim(bp.company_name), '')) IS NOT NULL;

INSERT INTO shared.companies (
  id, name, segment, number_employees, years_in_business, current_monthly_revenue,
  projected_annual_revenue, average_ticket, has_partners, main_pain_points,
  website, instagram_handle, linkedin_handle, tiktok_handle,
  services_description, source, journey_status, is_active
)
SELECT cid, name, segment, number_employees, years_in_business, current_monthly_revenue,
       projected_annual_revenue, average_ticket, has_partners, main_pain_points,
       website, instagram_handle, linkedin_handle, tiktok_handle,
       services_description, 'maestro', 'client_registered', false
FROM _brl223b_primary;

UPDATE maestro.businesses b SET company_id = s.cid
FROM _brl223b_primary s WHERE b.id = s.biz_id;

-- NULL → valor passa no trigger de imutabilidade; triggers dw_* espelham a
-- pertença em company_products.
UPDATE shared.profiles sp SET company_id = s.cid
FROM _brl223b_primary s WHERE sp.id = s.user_id;

-- ---------------------------------------------------------------------------
-- (4) Empresas ADICIONAIS a partir de maestro.businesses ainda sem company_id:
--     negócios secundários dos multi-negócio E negócios (inclusive primários)
--     de usuários que já tinham empresa Vanguard. Cada uma ganha linha de
--     sócio em company_products (pertença — aparece no switcher de /produtos).
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE _brl223b_extra_biz ON COMMIT DROP AS
SELECT
  b.id AS biz_id, b.user_id, gen_random_uuid() AS cid,
  NULLIF(btrim(b.name), '') AS name, NULLIF(btrim(b.segment), '') AS segment,
  b.number_employees::text AS number_employees, b.years_in_business::numeric AS years_in_business,
  shared._brl223b_bracket_to_numeric(NULLIF(btrim(b.current_monthly_revenue), '')) AS current_monthly_revenue,
  b.projected_annual_revenue, b.has_partners,
  NULLIF(btrim(b.main_pain_points), '') AS main_pain_points,
  NULLIF(btrim(b.website), '') AS website,
  NULLIF(btrim(b.instagram_enterprise), '') AS instagram_handle,
  NULLIF(btrim(b.linkedin_company), '') AS linkedin_handle,
  NULLIF(btrim(b.tiktok_enterprise), '') AS tiktok_handle
FROM maestro.businesses b
WHERE b.company_id IS NULL AND NULLIF(btrim(b.name), '') IS NOT NULL;

INSERT INTO shared.companies (
  id, name, segment, number_employees, years_in_business, current_monthly_revenue,
  projected_annual_revenue, has_partners, main_pain_points,
  website, instagram_handle, linkedin_handle, tiktok_handle,
  source, journey_status, is_active
)
SELECT cid, name, segment, number_employees, years_in_business, current_monthly_revenue,
       projected_annual_revenue, has_partners, main_pain_points,
       website, instagram_handle, linkedin_handle, tiktok_handle,
       'maestro', 'client_registered', false
FROM _brl223b_extra_biz;

INSERT INTO shared.company_products (company_id, user_id, product)
SELECT cid, user_id, 'maestro' FROM _brl223b_extra_biz
ON CONFLICT (company_id, user_id, product) DO NOTHING;

UPDATE maestro.businesses b SET company_id = s.cid
FROM _brl223b_extra_biz s WHERE b.id = s.biz_id;

-- ---------------------------------------------------------------------------
-- (5) Usuários de EVENTO (sem businesses — FK exige paid_subscriptions) que já
--     tinham empresa Vanguard e declararam empresa DIVERGENTE no cadastro
--     maestro: empresa adicional a partir da business_profiles. Nome igual ao
--     da empresa Vanguard = mesma empresa, nada a criar.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE _brl223b_extra_bp ON COMMIT DROP AS
SELECT
  bp.user_id, gen_random_uuid() AS cid,
  NULLIF(btrim(bp.company_name), '') AS name, NULLIF(btrim(bp.segment), '') AS segment,
  bp.number_employees::text AS number_employees, bp.years_in_business::numeric AS years_in_business,
  shared._brl223b_bracket_to_numeric(NULLIF(btrim(bp.current_monthly_revenue), '')) AS current_monthly_revenue,
  bp.projected_annual_revenue, bp.average_ticket, bp.has_partners,
  NULLIF(btrim(bp.main_pain_points), '') AS main_pain_points,
  NULLIF(btrim(bp.website), '') AS website,
  NULLIF(btrim(bp.instagram_enterprise), '') AS instagram_handle,
  NULLIF(btrim(bp.linkedin_company), '') AS linkedin_handle,
  NULLIF(btrim(bp.tiktok_enterprise), '') AS tiktok_handle,
  NULLIF(btrim(bp.main_product), '') AS services_description
FROM maestro.business_profiles bp
JOIN shared.profiles sp ON sp.id = bp.user_id AND sp.company_id IS NOT NULL
JOIN shared.companies c ON c.id = sp.company_id
WHERE NULLIF(btrim(bp.company_name), '') IS NOT NULL
  AND lower(btrim(bp.company_name)) <> lower(btrim(c.name))
  AND NOT EXISTS (SELECT 1 FROM maestro.businesses b WHERE b.user_id = bp.user_id);

INSERT INTO shared.companies (
  id, name, segment, number_employees, years_in_business, current_monthly_revenue,
  projected_annual_revenue, average_ticket, has_partners, main_pain_points,
  website, instagram_handle, linkedin_handle, tiktok_handle,
  services_description, source, journey_status, is_active
)
SELECT cid, name, segment, number_employees, years_in_business, current_monthly_revenue,
       projected_annual_revenue, average_ticket, has_partners, main_pain_points,
       website, instagram_handle, linkedin_handle, tiktok_handle,
       services_description, 'maestro', 'client_registered', false
FROM _brl223b_extra_bp;

INSERT INTO shared.company_products (company_id, user_id, product)
SELECT cid, user_id, 'maestro' FROM _brl223b_extra_bp
ON CONFLICT (company_id, user_id, product) DO NOTHING;

-- ---------------------------------------------------------------------------
-- (5b) Onboarding do Maestro: maestro_expectations NÃO vira coluna em
--      shared.companies (decisão 13/07) — expectativa e dores são respostas
--      da atividade 'onboarding-maestro', em maestro.activity_submissions.
--      Aqui preservamos as respostas já dadas no cadastro antigo como uma
--      submissão sintética (day/bloco 0 = fora da estrutura do programa),
--      o que também pré-completa o gate de setup dos usuários existentes.
-- ---------------------------------------------------------------------------
INSERT INTO maestro.activity_submissions (user_id, activity_key, day, bloco_id, input, output)
SELECT
  bp.user_id,
  'onboarding-maestro',
  0,
  0,
  jsonb_strip_nulls(jsonb_build_object(
    'maestro_expectations', NULLIF(btrim(bp.maestro_expectations), ''),
    'main_pain_points',     NULLIF(btrim(bp.main_pain_points), '')
  )),
  '{}'::jsonb
FROM maestro.business_profiles bp
WHERE (NULLIF(btrim(bp.maestro_expectations), '') IS NOT NULL
       OR NULLIF(btrim(bp.main_pain_points), '') IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1 FROM maestro.activity_submissions s
    WHERE s.user_id = bp.user_id AND s.activity_key = 'onboarding-maestro'
  );

-- ---------------------------------------------------------------------------
-- (6) Guardas de paridade (padrão 20260710160000).
-- ---------------------------------------------------------------------------
DO $$
DECLARE n integer;
BEGIN
  -- (a) toda business_profiles com empresa nomeada resolve para uma empresa
  --     (primária via profiles.company_id ou adicional via company_products)
  SELECT count(*) INTO n
  FROM maestro.business_profiles bp
  WHERE NULLIF(btrim(bp.company_name), '') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM shared.profiles sp
                     WHERE sp.id = bp.user_id AND sp.company_id IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM shared.company_products cp
                     WHERE cp.user_id = bp.user_id AND cp.product = 'maestro');
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-223 2b: % business_profiles com empresa nomeada sem empresa resolvível', n;
  END IF;

  -- (b) nenhuma maestro.businesses nomeada sem company_id
  SELECT count(*) INTO n FROM maestro.businesses
  WHERE company_id IS NULL AND NULLIF(btrim(name), '') IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-223 2b: % maestro.businesses sem company_id', n;
  END IF;

  -- (c) pessoa: nenhum phone perdido
  SELECT count(*) INTO n
  FROM maestro.business_profiles bp
  JOIN shared.profiles sp ON sp.id = bp.user_id
  WHERE NULLIF(btrim(bp.phone), '') IS NOT NULL AND sp.phone IS NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-223 2b: % telefones não migrados para shared.profiles', n;
  END IF;
END $$;

DROP FUNCTION "shared"."_brl223b_bracket_to_numeric"(text);

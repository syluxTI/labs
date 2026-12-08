-- BRL-295 (parte 2) — dores e expectativas saem de shared.companies.
--
-- Regra: resposta dada pelo usuário dentro de um produto é DADO DO PRODUTO,
-- não do schema shared. shared.companies carregava main_pain_points e
-- vanguard_expectations (vindos do typeform /perfil-empresa do Vanguard e,
-- por backfills antigos, de dados do Maestro). O corte:
--   1. vanguard.company_data — nova casa (por EMPRESA, não por usuário:
--      o typeform descreve a empresa e os gates do portal são por empresa
--      primária). Espelha atlas/salus.business_profiles no papel.
--   2. Backfill integral de companies → vanguard.company_data (snapshot
--      sem perda; empresas source='maestro' inclusas — inócuo e preserva o
--      comportamento atual dos gates).
--   3. Residual Maestro: dores de empresas source='maestro' garantidas na
--      atividade 'onboarding-maestro' (podem ter sido editadas pelo admin
--      direto na company, sem espelho em businesses — 20260714210000 §1b só
--      cobre o que estava em maestro.businesses).
--   4. devolutiva_prompt_context / gather_devolutiva_data leem da tabela nova.
--      (_brl_mail_merge_* só usam os NOMES em regex de formatação — intactas.)
--   5. public.companies (view) recriada sem as colunas; colunas dropadas de
--      shared.companies.
--
-- Escritores reapontados no mesmo merge: /perfil-empresa, EditUsuarioDialog
-- (admin), cs-validate-intake (edge). Leitores: useUserCompany (gates do
-- portal), carteiras admin/consultor, _shared/profile.ts (Maestro passa a ler
-- dores APENAS da atividade de onboarding).

-- ── 1) vanguard.company_data ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vanguard.company_data (
  company_id            uuid PRIMARY KEY REFERENCES shared.companies(id) ON DELETE CASCADE,
  main_pain_points      text,
  vanguard_expectations text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE vanguard.company_data ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff manages company data" ON vanguard.company_data;
CREATE POLICY "Staff manages company data" ON vanguard.company_data
  FOR ALL TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Dono e sócios (mesma regra de edição de empresa do BRL-295 em shared.companies).
DROP POLICY IF EXISTS "Members manage member company data" ON vanguard.company_data;
CREATE POLICY "Members manage member company data" ON vanguard.company_data
  FOR ALL TO authenticated
  USING (shared.user_in_company(auth.uid(), company_id))
  WITH CHECK (shared.user_in_company(auth.uid(), company_id));

GRANT ALL ON vanguard.company_data TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_company_data_updated_at ON vanguard.company_data;
CREATE TRIGGER trg_company_data_updated_at
  BEFORE UPDATE ON vanguard.company_data
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── 2) Backfill companies → vanguard.company_data ───────────────────────
INSERT INTO vanguard.company_data (company_id, main_pain_points, vanguard_expectations)
SELECT
  c.id,
  NULLIF(btrim(c.main_pain_points), ''),
  NULLIF(btrim(c.vanguard_expectations), '')
FROM shared.companies c
WHERE NULLIF(btrim(c.main_pain_points), '') IS NOT NULL
   OR NULLIF(btrim(c.vanguard_expectations), '') IS NOT NULL
ON CONFLICT (company_id) DO NOTHING;

-- ── 3) Residual Maestro: dores → atividade de onboarding ────────────────────
-- Usuário resolvido pelo assinante do workspace da empresa (company_subscriber_id,
-- criada em 20260714210000). Empresa primária do assinante tem precedência
-- quando ele tem várias com dores. Mesmo padrão não-destrutivo do §1b: cria a
-- submissão sintética se não houver, ou mescla a chave faltante na mais recente.
CREATE TEMP TABLE _brl295_maestro_pains ON COMMIT DROP AS
SELECT DISTINCT ON (user_id) user_id, pains FROM (
  SELECT
    maestro.company_subscriber_id(c.id)   AS user_id,
    NULLIF(btrim(c.main_pain_points), '') AS pains,
    (EXISTS (SELECT 1 FROM shared.profiles p
              WHERE p.company_id = c.id
                AND p.id = maestro.company_subscriber_id(c.id))) AS is_primary
  FROM shared.companies c
  WHERE c.source = 'maestro'
    AND NULLIF(btrim(c.main_pain_points), '') IS NOT NULL
) t
WHERE user_id IS NOT NULL
ORDER BY user_id, is_primary DESC;

INSERT INTO maestro.activity_submissions (user_id, activity_key, day, bloco_id, input, output)
SELECT mp.user_id, 'onboarding-maestro', 0, 0,
       jsonb_build_object('main_pain_points', mp.pains), '{}'::jsonb
FROM _brl295_maestro_pains mp
WHERE NOT EXISTS (
  SELECT 1 FROM maestro.activity_submissions s
  WHERE s.user_id = mp.user_id AND s.activity_key = 'onboarding-maestro'
);

WITH latest_submission AS (
  SELECT DISTINCT ON (s.user_id) s.id, s.user_id, s.input
    FROM maestro.activity_submissions s
   WHERE s.activity_key = 'onboarding-maestro'
   ORDER BY s.user_id, s.created_at DESC
)
UPDATE maestro.activity_submissions s
   SET input = COALESCE(s.input, '{}'::jsonb)
             || jsonb_build_object('main_pain_points', mp.pains)
  FROM latest_submission ls
  JOIN _brl295_maestro_pains mp ON mp.user_id = ls.user_id
 WHERE s.id = ls.id
   AND NULLIF(btrim(ls.input->>'main_pain_points'), '') IS NULL;

-- ── 4) Funções de devolutiva leem da tabela nova ─────────────────────────────
CREATE OR REPLACE FUNCTION public.gather_devolutiva_data(p_company_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vanguard', 'pg_temp'
AS $function$
DECLARE
  result JSONB;
  company_row JSONB;
  sessions_arr JSONB;
  answers_arr JSONB;
  primary_contact JSONB;
BEGIN
  -- Company info (dores/expectativas agora em vanguard.company_data — BRL-295)
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'number_employees', c.number_employees,
    'cnpj', c.cnpj,
    'website', c.website,
    'instagram_handle', c.instagram_handle,
    'notes', c.notes,
    'current_monthly_revenue', c.current_monthly_revenue,
    'projected_annual_revenue', c.projected_annual_revenue,
    'average_ticket', c.average_ticket,
    'main_pain_points', vp.main_pain_points,
    'vanguard_expectations', vp.vanguard_expectations,
    'years_in_business', c.years_in_business,
    'business_units', c.business_units,
    'has_partners', c.has_partners,
    'services_description', c.services_description
  ) INTO company_row
  FROM companies c
  LEFT JOIN vanguard.company_data vp ON vp.company_id = c.id
  WHERE c.id = p_company_id;

  IF company_row IS NULL THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
  END IF;

  -- Primary contact
  SELECT jsonb_build_object(
    'name', cc.name,
    'email', cc.email,
    'phone', cc.phone,
    'role', cc.role,
    'address', cc.address
  ) INTO primary_contact
  FROM company_contacts cc
  WHERE cc.company_id = p_company_id AND cc.is_primary = true
  LIMIT 1;

  company_row = company_row || jsonb_build_object('primary_contact', COALESCE(primary_contact, 'null'::jsonb));

  -- Diagnostic sessions
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', ds.id,
      'diagnostico_slug', ds.diagnostico_slug,
      'status', ds.status,
      'metadata', ds.metadata
    )
  ), '[]'::jsonb) INTO sessions_arr
  FROM diagnostic_sessions ds
  WHERE ds.company_id = p_company_id;

  -- Answers with question + block info
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', da.question_id,
      'question_text', dq.texto,
      'input_type', CASE WHEN dq.tipo = 'escala' THEN 'likert' ELSE dq.tipo END,
      'raw_score', da.raw_score,
      'value', da.value,
      'block_slug', db.slug,
      'block_name', db.nome
    )
  ), '[]'::jsonb) INTO answers_arr
  FROM diagnostic_answers da
  JOIN diagnostic_questions dq ON dq.id = da.question_id
  JOIN diagnostic_blocks db ON db.id = dq.bloco_id
  WHERE da.company_id = p_company_id;

  result = jsonb_build_object(
    'company', company_row,
    'diagnostic_sessions', sessions_arr,
    'answers', answers_arr
  );

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.devolutiva_prompt_context(p_company_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vanguard', 'pg_temp'
AS $function$
DECLARE
  v_company JSONB;
  v_primary_contact JSONB;
  v_session_ids UUID[];
  v_sessions JSONB;
  v_answers JSONB;
  v_pillar_scores JSONB;
  v_sub_pillar_scores JSONB;
  v_qa_context JSONB;
  v_financial_materials JSONB;
BEGIN
  -- 1. Company info (dores/expectativas agora em vanguard.company_data — BRL-295)
  SELECT jsonb_build_object(
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'number_employees', c.number_employees,
    'cnpj', c.cnpj,
    'website', c.website,
    'instagram_handle', c.instagram_handle,
    'years_in_business', c.years_in_business,
    'business_units', c.business_units,
    'has_partners', c.has_partners,
    'services_description', c.services_description,
    'current_monthly_revenue', c.current_monthly_revenue,
    'projected_annual_revenue', c.projected_annual_revenue,
    'average_ticket', c.average_ticket,
    'main_pain_points', vp.main_pain_points,
    'vanguard_expectations', vp.vanguard_expectations,
    'notes', c.notes
  ) INTO v_company
  FROM companies c
  LEFT JOIN vanguard.company_data vp ON vp.company_id = c.id
  WHERE c.id = p_company_id;

  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
  END IF;

  -- 2. Primary contact
  SELECT jsonb_build_object(
    'name', cc.name, 'email', cc.email, 'phone', cc.phone,
    'role', cc.role, 'address', cc.address
  ) INTO v_primary_contact
  FROM company_contacts cc
  WHERE cc.company_id = p_company_id
    AND (cc.is_primary = true OR cc.is_decision_maker = true)
  ORDER BY cc.is_primary DESC NULLS LAST LIMIT 1;

  -- 3. Session IDs
  SELECT array_agg(ds.id), COALESCE(jsonb_agg(jsonb_build_object(
    'id', ds.id, 'metadata', ds.metadata
  )), '[]'::jsonb)
  INTO v_session_ids, v_sessions
  FROM diagnostic_sessions ds
  WHERE ds.company_id = p_company_id AND ds.status IN ('completed', 'reviewed');

  IF v_session_ids IS NULL OR array_length(v_session_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'No completed diagnostic sessions for company: %', p_company_id;
  END IF;

  -- 4. Pillar-level Likert averages
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_pillar_scores
  FROM (
    SELECT
      db.slug AS pillar,
      db.slug AS pillar_id,
      ROUND(AVG(da.raw_score)::numeric, 2) AS avg_likert,
      COUNT(*) AS likert_count
    FROM diagnostic_answers da
    JOIN diagnostic_questions dq ON dq.id = da.question_id
    JOIN diagnostic_blocks db ON db.id = dq.block_id
    WHERE da.session_id = ANY(v_session_ids)
      AND dq.input_type = 'likert'
      AND da.raw_score IS NOT NULL
      AND db.slug IN ('pessoas','financeiro','vendas','processos','marketing')
    GROUP BY db.slug
  ) t;

  -- 5. Sub-pillar breakdown (by block name within each pillar)
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_sub_pillar_scores
  FROM (
    SELECT
      db.slug AS pillar,
      db.name AS block_name,
      ROUND(AVG(da.raw_score)::numeric, 2) AS avg_likert,
      COUNT(*) AS likert_count
    FROM diagnostic_answers da
    JOIN diagnostic_questions dq ON dq.id = da.question_id
    JOIN diagnostic_blocks db ON db.id = dq.block_id
    WHERE da.session_id = ANY(v_session_ids)
      AND dq.input_type = 'likert'
      AND da.raw_score IS NOT NULL
      AND db.slug IN ('pessoas','financeiro','vendas','processos','marketing')
    GROUP BY db.slug, db.name
    ORDER BY db.slug, db.name
  ) t;

  -- 6. All Q&A (questions + answers)
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.pillar, t.block_name, t.qid), '[]'::jsonb)
  INTO v_qa_context
  FROM (
    SELECT
      db.slug AS pillar,
      db.name AS block_name,
      dq.id AS qid,
      dq.text AS question,
      dq.input_type,
      da.raw_score AS score,
      da.value
    FROM diagnostic_answers da
    JOIN diagnostic_questions dq ON dq.id = da.question_id
    JOIN diagnostic_blocks db ON db.id = dq.block_id
    WHERE da.session_id = ANY(v_session_ids)
      AND db.slug IN ('pessoas','financeiro','vendas','processos','marketing')
  ) t;

  -- 7. Financial material upload status from session metadata
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_financial_materials
  FROM (
    SELECT
      key AS material_id,
      value->>'type' AS status,
      value->>'fileName' AS file_name
    FROM diagnostic_sessions ds,
      jsonb_each(COALESCE(ds.metadata->'materialStatuses', '{}'::jsonb))
    WHERE ds.id = ANY(v_session_ids)
      AND key IN (
        'dre-dos-ultimos-3-meses','estrutura-de-plano-de-contas-financeiro',
        'balanco-patrimonial','demonstrativo-de-faturamento-mensal',
        'estrutura-de-custos-fixos-e-variaveis','controle-de-fluxo-de-caixa',
        'precificacao-dos-produtos-servicos','margem-por-produto',
        'contratos-ou-modelos-de-comissionamento','relatorios-de-inadimplencia',
        'projecoes-financeiras','orcamento'
      )
  ) t;

  RETURN jsonb_build_object(
    'company', v_company,
    'primary_contact', v_primary_contact,
    'pillar_scores', v_pillar_scores,
    'sub_pillar_scores', v_sub_pillar_scores,
    'qa', v_qa_context,
    'financial_materials', v_financial_materials,
    'sessions', v_sessions
  );
END;
$function$;

-- ── 5) View public.companies sem as colunas + drop em shared.companies ──────
-- CREATE OR REPLACE não remove colunas de view — precisa de DROP + CREATE.
-- Nenhuma view/função depende de public.companies (funções resolvem em runtime
-- via search_path); grants e security_invoker reaplicados abaixo.
DROP VIEW IF EXISTS public.companies;
CREATE VIEW public.companies
WITH (security_invoker = true) AS
SELECT
  id,
  name,
  trading_name,
  cnpj,
  segment,
  number_employees,
  website,
  logo_url,
  journey_status,
  source,
  notes,
  is_active,
  created_at,
  updated_at,
  health_score,
  onboarding_completed_at,
  diagnostic_completed_at,
  devolutiva_completed_at,
  chat_recipient_user_id,
  instagram_handle,
  years_in_business,
  business_units,
  has_partners,
  services_description,
  current_monthly_revenue,
  projected_annual_revenue,
  average_ticket,
  linkedin_handle,
  tiktok_handle
FROM shared.companies;

GRANT ALL ON public.companies TO anon, authenticated, service_role;

ALTER TABLE shared.companies DROP COLUMN IF EXISTS main_pain_points;
ALTER TABLE shared.companies DROP COLUMN IF EXISTS vanguard_expectations;

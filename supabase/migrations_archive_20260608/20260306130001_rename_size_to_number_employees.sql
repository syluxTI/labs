-- Rename companies.size → companies.number_employees.
-- Wrapped in a guard so re-applying on prod (where the rename already
-- happened) is a no-op. The file was renamed from
-- 20260306130000_rename_size_to_number_employees.sql to 20260306130001 so
-- it doesn't collide with another migration that uses the same timestamp.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'companies'
      AND column_name = 'size'
  ) THEN
    ALTER TABLE companies RENAME COLUMN size TO number_employees;
  END IF;
END $$;

-- Recreate gather_devolutiva_data to use new column name
CREATE OR REPLACE FUNCTION gather_devolutiva_data(p_company_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result JSONB;
  company_row JSONB;
  sessions_arr JSONB;
  answers_arr JSONB;
  primary_contact JSONB;
BEGIN
  -- Company info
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
    'main_pain_points', c.main_pain_points,
    'vanguard_expectations', c.vanguard_expectations,
    'years_in_business', c.years_in_business,
    'business_units', c.business_units,
    'has_partners', c.has_partners,
    'services_description', c.services_description
  ) INTO company_row
  FROM companies c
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
$$;

-- Recreate gather_brand_audit_data to use new column name
CREATE OR REPLACE FUNCTION gather_brand_audit_data(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result JSONB;
  company_row JSONB;
  session_row JSONB;
  answers_arr JSONB;
  v_company_id UUID;
BEGIN
  -- Get company_id from session
  SELECT bas.company_id INTO v_company_id
  FROM brand_audit_sessions bas
  WHERE bas.id = p_session_id;

  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Brand audit session not found: %', p_session_id;
  END IF;

  -- Company info
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'number_employees', c.number_employees,
    'website', c.website,
    'instagram_handle', c.instagram_handle,
    'logo_url', c.logo_url
  ) INTO company_row
  FROM companies c
  WHERE c.id = v_company_id;

  -- Session info
  SELECT jsonb_build_object(
    'id', bas.id,
    'status', bas.status,
    'created_at', bas.created_at,
    'ai_insights', bas.ai_insights
  ) INTO session_row
  FROM brand_audit_sessions bas
  WHERE bas.id = p_session_id;

  -- All answers for this session
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', baa.question_id,
      'value', baa.value,
      'raw_score', baa.raw_score
    )
  ), '[]'::jsonb) INTO answers_arr
  FROM brand_audit_answers baa
  WHERE baa.session_id = p_session_id;

  result = jsonb_build_object(
    'company', company_row,
    'session', session_row,
    'answers', answers_arr
  );

  RETURN result;
END;
$$;

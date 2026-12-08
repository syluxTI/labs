-- ============================================================
-- Enrich gather_devolutiva_data with new company columns + primary contact
-- ============================================================

CREATE OR REPLACE FUNCTION gather_devolutiva_data(p_company_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company JSONB;
  v_primary_contact JSONB;
  v_sessions JSONB;
  v_answers JSONB;
  v_session_ids UUID[];
BEGIN
  -- Fetch company info (including new columns from old system import)
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'size', c.size,
    'cnpj', c.cnpj,
    'website', c.website,
    'notes', c.notes,
    'instagram_handle', c.instagram_handle,
    'years_in_business', c.years_in_business,
    'business_units', c.business_units,
    'has_partners', c.has_partners,
    'services_description', c.services_description,
    'monthly_revenue_2025', c.monthly_revenue_2025,
    'projected_revenue_2026', c.projected_revenue_2026,
    'main_pain_points', c.main_pain_points,
    'vanguard_expectations', c.vanguard_expectations,
    'average_ticket', c.average_ticket
  ) INTO v_company
  FROM companies c
  WHERE c.id = p_company_id;

  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
  END IF;

  -- Fetch primary contact (owner) for this company
  SELECT jsonb_build_object(
    'name', cc.name,
    'email', cc.email,
    'phone', cc.phone,
    'role', cc.role,
    'address', cc.address
  ) INTO v_primary_contact
  FROM company_contacts cc
  WHERE cc.company_id = p_company_id
    AND (cc.is_primary = true OR cc.is_decision_maker = true)
  ORDER BY cc.is_primary DESC NULLS LAST
  LIMIT 1;

  -- Merge primary_contact into company object
  IF v_primary_contact IS NOT NULL THEN
    v_company := v_company || jsonb_build_object('primary_contact', v_primary_contact);
  END IF;

  -- Fetch completed diagnostic sessions
  SELECT array_agg(ds.id), COALESCE(jsonb_agg(jsonb_build_object(
    'id', ds.id,
    'metadata', ds.metadata
  )), '[]'::jsonb)
  INTO v_session_ids, v_sessions
  FROM diagnostic_sessions ds
  WHERE ds.company_id = p_company_id
    AND ds.status IN ('completed', 'reviewed');

  IF v_session_ids IS NULL OR array_length(v_session_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'No completed diagnostic sessions for company: %', p_company_id;
  END IF;

  -- Fetch answers with question and block info (the complex JOIN)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'raw_score', da.raw_score,
    'value', da.value,
    'question_text', dq.text,
    'input_type', dq.input_type,
    'block_slug', db.slug,
    'block_name', db.name
  )), '[]'::jsonb)
  INTO v_answers
  FROM diagnostic_answers da
  JOIN diagnostic_questions dq ON dq.id = da.question_id
  JOIN diagnostic_blocks db ON db.id = dq.block_id
  WHERE da.session_id = ANY(v_session_ids);

  RETURN jsonb_build_object(
    'company', v_company,
    'diagnostic_sessions', v_sessions,
    'answers', v_answers
  );
END;
$$;

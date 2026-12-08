-- ============================================================
-- Devolutiva RPC functions for CLI and application use
-- Replaces fragile REST API calls with single SQL function calls
-- ============================================================

-- 1. gather_devolutiva_data: Fetch all diagnostic data for a company in one call
CREATE OR REPLACE FUNCTION gather_devolutiva_data(p_company_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company JSONB;
  v_sessions JSONB;
  v_answers JSONB;
  v_session_ids UUID[];
BEGIN
  -- Fetch company info
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'size', c.size,
    'cnpj', c.cnpj,
    'website', c.website,
    'notes', c.notes
  ) INTO v_company
  FROM companies c
  WHERE c.id = p_company_id;

  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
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

-- 2. get_devolutiva_report: Fetch a stored AI report with company info
CREATE OR REPLACE FUNCTION get_devolutiva_report(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'session_id', cs.id,
    'company_id', cs.company_id,
    'company_name', c.name,
    'ai_insights', cs.ai_insights
  ) INTO v_result
  FROM consulting_sessions cs
  JOIN companies c ON c.id = cs.company_id
  WHERE cs.id = p_session_id;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Consulting session not found: %', p_session_id;
  END IF;

  IF v_result->'ai_insights' IS NULL OR v_result->>'ai_insights' = 'null' THEN
    RAISE EXCEPTION 'No AI report stored in session: %', p_session_id;
  END IF;

  RETURN v_result;
END;
$$;

-- 3. ensure_consulting_session: Get or create a consulting session for devolutiva
CREATE OR REPLACE FUNCTION ensure_consulting_session(p_company_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_id UUID;
  v_consultant_id UUID;
BEGIN
  -- Prefer a session that already has a v4+ AI report
  SELECT cs.id INTO v_session_id
  FROM consulting_sessions cs
  WHERE cs.company_id = p_company_id
    AND (cs.ai_insights->>'version')::int >= 4
  ORDER BY cs.session_date DESC NULLS LAST
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- Fall back to any existing session for this company
  SELECT cs.id INTO v_session_id
  FROM consulting_sessions cs
  WHERE cs.company_id = p_company_id
  ORDER BY cs.session_date DESC NULLS LAST
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- No session exists — create one
  -- Find first active consultant
  SELECT ur.user_id INTO v_consultant_id
  FROM user_roles ur
  WHERE ur.role = 'consultant'
  LIMIT 1;

  IF v_consultant_id IS NULL THEN
    -- Fall back to admin if no consultant exists
    SELECT ur.user_id INTO v_consultant_id
    FROM user_roles ur
    WHERE ur.role = 'admin'
    LIMIT 1;
  END IF;

  INSERT INTO consulting_sessions (
    company_id, consultant_id, session_date, status, session_type
  ) VALUES (
    p_company_id, v_consultant_id, CURRENT_DATE, 'scheduled', 'devolutiva'
  )
  RETURNING id INTO v_session_id;

  RETURN v_session_id;
END;
$$;

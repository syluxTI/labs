-- ============================================================
-- Brand Audit RPC functions for CLI and application use
-- Replaces separate REST queries with single SQL function calls
-- ============================================================

-- 1. gather_brand_audit_data: Fetch session + company in one call (for AI report generation)
CREATE OR REPLACE FUNCTION gather_brand_audit_data(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'session', jsonb_build_object(
      'id', bas.id,
      'company_id', bas.company_id,
      'answers', bas.answers,
      'overall_score', bas.overall_score,
      'overall_classification', bas.overall_classification,
      'dimension_results', bas.dimension_results,
      'segment', bas.segment,
      'main_product', bas.main_product,
      'logo_storage_path', bas.logo_storage_path
    ),
    'company', jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'segment', c.segment,
      'size', c.size
    )
  ) INTO v_result
  FROM brand_audit_sessions bas
  JOIN companies c ON c.id = bas.company_id
  WHERE bas.id = p_session_id;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Brand audit session not found: %', p_session_id;
  END IF;

  IF v_result->'session'->>'overall_score' IS NULL THEN
    RAISE EXCEPTION 'Brand audit session has no scores yet: %', p_session_id;
  END IF;

  RETURN v_result;
END;
$$;

-- 2. get_brand_audit_report: Fetch stored AI report + data needed for PDF
CREATE OR REPLACE FUNCTION get_brand_audit_report(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'session_id', bas.id,
    'company_id', bas.company_id,
    'company_name', c.name,
    'ai_insights', bas.ai_insights,
    'answers', bas.answers,
    'dimension_results', bas.dimension_results,
    'overall_score', bas.overall_score,
    'overall_classification', bas.overall_classification
  ) INTO v_result
  FROM brand_audit_sessions bas
  JOIN companies c ON c.id = bas.company_id
  WHERE bas.id = p_session_id;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Brand audit session not found: %', p_session_id;
  END IF;

  IF v_result->'ai_insights' IS NULL OR v_result->>'ai_insights' = 'null' THEN
    RAISE EXCEPTION 'No AI report stored in session: %', p_session_id;
  END IF;

  RETURN v_result;
END;
$$;

-- Atomic merge for parallel brand audit phases.
-- Each phase calls this RPC to merge its report keys into ai_insights.
-- Uses FOR UPDATE to prevent race conditions between concurrent phases.

CREATE OR REPLACE FUNCTION merge_brand_audit_phase(
  p_session_id UUID,
  p_phase_report JSONB
) RETURNS TABLE(all_done BOOLEAN, current_phases_done INT) AS $$
DECLARE
  v_current JSONB;
  v_report JSONB;
  v_done INT;
  v_total INT;
BEGIN
  -- Lock row to prevent concurrent overwrites
  SELECT ai_insights INTO v_current
  FROM brand_audit_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  -- Merge phase report keys into existing report
  v_report := COALESCE(v_current->'report', '{}'::jsonb) || p_phase_report;
  v_done := COALESCE((v_current->>'phases_done')::int, 0) + 1;
  v_total := COALESCE((v_current->>'total_phases')::int, 2);

  -- Build updated insights
  v_current := COALESCE(v_current, '{}'::jsonb);
  v_current := v_current || jsonb_build_object('report', v_report, 'phases_done', v_done);

  IF v_done >= v_total THEN
    -- All phases done — mark completed
    v_current := v_current || jsonb_build_object('generated_at', NOW()::text);
    UPDATE brand_audit_sessions
    SET ai_insights = v_current, ai_status = 'completed', ai_error = NULL
    WHERE id = p_session_id;

    all_done := TRUE;
  ELSE
    UPDATE brand_audit_sessions
    SET ai_insights = v_current
    WHERE id = p_session_id;

    all_done := FALSE;
  END IF;

  current_phases_done := v_done;
  RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

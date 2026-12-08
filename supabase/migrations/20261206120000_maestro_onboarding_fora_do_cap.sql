CREATE OR REPLACE FUNCTION maestro.enforce_attempt_limit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_attempts integer;
  v_cap integer;
BEGIN
  IF NEW.status IS DISTINCT FROM 'completed' THEN
    RETURN NEW;
  END IF;

  IF NEW.activity_key = 'onboarding-maestro' THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL OR coalesce(auth.role(), '') <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF maestro.is_admin() THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_attempts
  FROM maestro.activity_submissions s
  WHERE s.activity_key = NEW.activity_key
    AND s.status = 'completed'
    AND s.company_id IS NOT DISTINCT FROM NEW.company_id
    AND s.product_id IS NOT DISTINCT FROM NEW.product_id
    AND s.user_id IN (SELECT maestro.get_workspace_member_ids());

  v_cap := CASE
    WHEN EXISTS (
      SELECT 1 FROM maestro.paid_subscriptions ps
      WHERE ps.user_id IN (SELECT maestro.get_workspace_member_ids())
    ) THEN 3
    WHEN EXISTS (
      SELECT 1
      FROM maestro.event_enrollments ee
      JOIN maestro.program_state st ON ee.event_id = ANY (st.retry_bonus_event_ids)
      WHERE ee.user_id = NEW.user_id
    ) THEN 2
    ELSE 1
  END;

  IF v_attempts >= v_cap THEN
    RAISE EXCEPTION 'attempt_limit_reached'
      USING DETAIL = format(
              'activity_key=%s, tentativas=%s, limite=%s',
              NEW.activity_key, v_attempts, v_cap
            ),
            HINT = 'Limite de tentativas da atividade atingido (BRL-318).';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION maestro.enforce_attempt_limit() IS
  'BRL-318: cap de tentativas por (user workspace, activity_key, alvo). Admin/service_role ilimitados; pago=3; evento com bonus=2; evento=1. A atividade de cadastro onboarding-maestro e isenta do cap (formulario reeditavel, sem custo de IA).';

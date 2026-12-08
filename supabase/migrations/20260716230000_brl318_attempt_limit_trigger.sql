-- BRL-318: limite de tentativas por atividade aplicado no banco.
--
-- O cap sempre foi só client-side (useActivitySubmission): a RLS de
-- maestro.activity_submissions valida apenas user_id no INSERT, então um
-- cliente com o anon key + o próprio JWT consegue inserir tentativas
-- ilimitadas via PostgREST. Este trigger torna o limite inviolável,
-- espelhando a regra do client:
--   admin                                    → ilimitado
--   pago (workspace com paid_subscriptions)  → 3 tentativas por alvo
--   evento com bônus de retentativa          → 2
--   evento                                   → 1
--
-- Contagem por (activity_key, company_id, product_id) dentro do workspace
-- compartilhado — a mesma janela do client (.in(user_id, memberIds), BRL-223).
-- Inserts de placeholder (status='generating', capstones em background) não
-- consomem tentativa; a promoção a 'completed' é um UPDATE service-role que
-- não passa por um trigger de INSERT.

CREATE OR REPLACE FUNCTION maestro.enforce_attempt_limit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_attempts integer;
  v_cap integer;
BEGIN
  -- Só tentativas concluídas contam (mesma regra do attemptCount do client);
  -- placeholder 'generating' e reprocessos 'failed' passam livres.
  IF NEW.status IS DISTINCT FROM 'completed' THEN
    RETURN NEW;
  END IF;

  -- Fora de uma request autenticada (service_role das edge functions,
  -- migrações, reparos via SQL) não há cap; anon nunca passa da RLS.
  IF auth.uid() IS NULL OR coalesce(auth.role(), '') <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF maestro.is_admin() THEN
    RETURN NEW;
  END IF;

  -- A RLS garante NEW.user_id = auth.uid(), então get_workspace_member_ids()
  -- (baseada em auth.uid()) é exatamente o workspace de quem insere.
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
    -- Mensagem estável: o frontend (useActivitySubmission) casa por
    -- 'attempt_limit_reached' para exibir o aviso amigável.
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

DROP TRIGGER IF EXISTS tg_enforce_attempt_limit ON maestro.activity_submissions;
CREATE TRIGGER tg_enforce_attempt_limit
  BEFORE INSERT ON maestro.activity_submissions
  FOR EACH ROW EXECUTE FUNCTION maestro.enforce_attempt_limit();

COMMENT ON FUNCTION maestro.enforce_attempt_limit() IS
  'BRL-318: cap de tentativas por (user workspace, activity_key, alvo). Admin/service_role ilimitados; pago=3; evento com bônus=2; evento=1.';

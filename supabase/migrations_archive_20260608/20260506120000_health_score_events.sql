-- =====================================================
-- HEALTH SCORE - Event-sourced score per company
-- =====================================================
-- The score is the sum of non-reversed deltas, clamped to [0, 100], on a
-- baseline of 50. The log IS the table. CS reverses an event by setting
-- reversed_at/reversed_by/reversed_reason rather than deleting it.
--
-- Sources:
--   * company_tasks completion        -> +5 (one-time per task, idempotent)
--   * trilha_aula_completions insert  -> +3 (one-time per aula completion)
--   * daily inactivity decay (pg_cron)-> -2 after 7 days without positive events
--   * CS manual adjustment            -> any delta in [-20, +20]
--
-- companies.health_score is kept as a denormalized cache, refreshed by a
-- trigger on health_score_events so the listing page query stays simple.

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- =====================================================
-- 1. TABLE
-- =====================================================
CREATE TABLE public.health_score_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta BETWEEN -50 AND 50),
  reason TEXT NOT NULL,
  source_table TEXT NOT NULL CHECK (source_table IN ('company_task', 'trilha_completion', 'cs_adjustment', 'decay')),
  source_id UUID,
  source_event TEXT NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reversed_at TIMESTAMPTZ,
  reversed_by UUID,
  reversed_reason TEXT,
  CONSTRAINT health_score_events_reversal_consistent CHECK (
    (reversed_at IS NULL AND reversed_by IS NULL AND reversed_reason IS NULL)
    OR (reversed_at IS NOT NULL AND reversed_by IS NOT NULL AND reversed_reason IS NOT NULL)
  )
);

-- Idempotency: same source row + event yields a single row.
CREATE UNIQUE INDEX health_score_events_source_unique
  ON public.health_score_events (source_table, source_id, source_event)
  WHERE source_id IS NOT NULL;

-- Decay events have NULL source_id; ensure 1/day/company via this index.
CREATE UNIQUE INDEX health_score_events_decay_daily_unique
  ON public.health_score_events (company_id, source_event)
  WHERE source_table = 'decay';

CREATE INDEX idx_health_score_events_company_created
  ON public.health_score_events (company_id, created_at DESC);

CREATE INDEX idx_health_score_events_active
  ON public.health_score_events (company_id)
  WHERE reversed_at IS NULL;

-- =====================================================
-- 2. ROW LEVEL SECURITY
-- =====================================================
ALTER TABLE public.health_score_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage health score events"
  ON public.health_score_events FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- =====================================================
-- 3. RECOMPUTE (cache writeback)
-- =====================================================
CREATE OR REPLACE FUNCTION public.recompute_company_health_score(p_company_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  total INTEGER;
BEGIN
  SELECT COALESCE(SUM(delta), 0) INTO total
  FROM public.health_score_events
  WHERE company_id = p_company_id
    AND reversed_at IS NULL;

  total := GREATEST(0, LEAST(100, 50 + total));

  UPDATE shared.companies
  SET health_score = total
  WHERE id = p_company_id;

  RETURN total;
END;
$func$;

REVOKE ALL ON FUNCTION public.recompute_company_health_score(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recompute_company_health_score(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.health_score_events_after_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_company_health_score(OLD.company_id);
    RETURN OLD;
  END IF;

  PERFORM public.recompute_company_health_score(NEW.company_id);

  IF TG_OP = 'UPDATE' AND OLD.company_id IS DISTINCT FROM NEW.company_id THEN
    PERFORM public.recompute_company_health_score(OLD.company_id);
  END IF;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER trg_health_score_events_after_change
AFTER INSERT OR UPDATE OR DELETE ON public.health_score_events
FOR EACH ROW EXECUTE FUNCTION public.health_score_events_after_change();

-- =====================================================
-- 4. TASK COMPLETION TRIGGER
-- =====================================================
CREATE OR REPLACE FUNCTION public.task_completed_to_health_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
BEGIN
  IF NEW.status <> 'completed' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'completed' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    NEW.company_id,
    5,
    'Tarefa concluída: ' || COALESCE(NEW.title, 'sem título'),
    'company_task',
    NEW.id,
    'task_completed',
    NEW.completed_by
  )
  ON CONFLICT (source_table, source_id, source_event) DO NOTHING;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER trg_task_completed_to_health_event
AFTER INSERT OR UPDATE OF status ON public.company_tasks
FOR EACH ROW EXECUTE FUNCTION public.task_completed_to_health_event();

-- =====================================================
-- 5. AULA COMPLETION TRIGGER
-- =====================================================
CREATE OR REPLACE FUNCTION public.aula_completed_to_health_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_company_id UUID;
  v_aula_title TEXT;
BEGIN
  SELECT company_id INTO v_company_id
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_aula_title
  FROM public.trilha_aulas
  WHERE id = NEW.aula_id;

  INSERT INTO public.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    v_company_id,
    3,
    'Aula concluída: ' || COALESCE(v_aula_title, 'sem título'),
    'trilha_completion',
    NEW.id,
    'aula_completed',
    NEW.user_id
  )
  ON CONFLICT (source_table, source_id, source_event) DO NOTHING;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER trg_aula_completed_to_health_event
AFTER INSERT ON public.trilha_aula_completions
FOR EACH ROW EXECUTE FUNCTION public.aula_completed_to_health_event();

-- =====================================================
-- 6. DAILY INACTIVITY DECAY
-- =====================================================
CREATE OR REPLACE FUNCTION public.apply_daily_health_decay()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  inserted_count INTEGER := 0;
BEGIN
  WITH eligible AS (
    SELECT c.id AS company_id
    FROM shared.companies c
    WHERE c.created_at < now() - INTERVAL '14 days'
      AND COALESCE(c.health_score, 50) > 0
      AND c.journey_status NOT IN ('lead', 'qualified', 'proposal', 'negotiation', 'churned')
      AND NOT EXISTS (
        SELECT 1 FROM public.health_score_events e
        WHERE e.company_id = c.id
          AND e.delta > 0
          AND e.reversed_at IS NULL
          AND e.created_at >= now() - INTERVAL '7 days'
      )
  )
  INSERT INTO public.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  )
  SELECT
    e.company_id,
    -2,
    'Inatividade: 7+ dias sem engajamento',
    'decay',
    NULL,
    'inactivity_' || to_char(CURRENT_DATE, 'YYYY-MM-DD'),
    NULL
  FROM eligible e
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$func$;

REVOKE ALL ON FUNCTION public.apply_daily_health_decay() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_daily_health_decay() TO service_role;

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'health-score-daily-decay') THEN
    PERFORM cron.schedule(
      'health-score-daily-decay',
      '0 3 * * *',
      'SELECT public.apply_daily_health_decay();'
    );
  END IF;
END;
$do$;

-- =====================================================
-- 7. CS RPCs
-- =====================================================
CREATE OR REPLACE FUNCTION public.cs_adjust_health_score(
  p_company_id UUID,
  p_delta INTEGER,
  p_reason TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_event_id UUID;
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Apenas staff interno pode ajustar health score';
  END IF;

  IF p_delta IS NULL OR p_delta < -20 OR p_delta > 20 OR p_delta = 0 THEN
    RAISE EXCEPTION 'Delta deve estar entre -20 e +20 e diferente de zero';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Justificativa obrigatória';
  END IF;

  INSERT INTO public.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    p_company_id,
    p_delta,
    trim(p_reason),
    'cs_adjustment',
    NULL,
    'manual',
    auth.uid()
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$func$;

REVOKE ALL ON FUNCTION public.cs_adjust_health_score(UUID, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cs_adjust_health_score(UUID, INTEGER, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.cs_reverse_health_event(
  p_event_id UUID,
  p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_already_reversed TIMESTAMPTZ;
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Apenas staff interno pode reverter health score';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Justificativa obrigatória';
  END IF;

  SELECT reversed_at INTO v_already_reversed
  FROM public.health_score_events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Evento não encontrado';
  END IF;

  IF v_already_reversed IS NOT NULL THEN
    RAISE EXCEPTION 'Evento já foi revertido';
  END IF;

  UPDATE public.health_score_events
  SET reversed_at = now(),
      reversed_by = auth.uid(),
      reversed_reason = trim(p_reason)
  WHERE id = p_event_id;
END;
$func$;

REVOKE ALL ON FUNCTION public.cs_reverse_health_event(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cs_reverse_health_event(UUID, TEXT) TO authenticated;

-- =====================================================
-- 8. BASELINE: existing companies start at 50
-- =====================================================
UPDATE shared.companies SET health_score = 50 WHERE health_score IS NULL;

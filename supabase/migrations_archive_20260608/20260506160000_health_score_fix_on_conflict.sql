-- =====================================================
-- HEALTH SCORE - fix ON CONFLICT clauses to match partial index
-- =====================================================
-- The unique index health_score_events_source_unique is partial:
--   ON (source_table, source_id, source_event) WHERE source_id IS NOT NULL
--
-- Postgres requires the predicate be repeated in the ON CONFLICT clause
-- (inferred specification) — without it you get
--   42P10: there is no unique or exclusion constraint matching the
--   ON CONFLICT specification
-- which aborts the parent UPDATE. This was breaking the client's
-- /planejamento save flow as soon as the planning trigger fired.

-- Fix the trilha trigger function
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
  ON CONFLICT (source_table, source_id, source_event)
    WHERE source_id IS NOT NULL
    DO NOTHING;

  RETURN NEW;
END;
$func$;

-- Fix the planning trigger function
CREATE OR REPLACE FUNCTION public.planning_progress_to_health_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_phase_key TEXT;
  v_new_arr JSONB;
  v_old_arr JSONB;
  v_idx INT;
  v_new_entry JSONB;
  v_old_entry JSONB;
  v_company_id UUID;
BEGIN
  v_company_id := NEW.company_id;
  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.planning_progress IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.planning_progress IS NOT DISTINCT FROM OLD.planning_progress THEN
    RETURN NEW;
  END IF;

  FOR v_phase_key IN SELECT k FROM jsonb_object_keys(NEW.planning_progress) k LOOP
    v_new_arr := NEW.planning_progress -> v_phase_key;
    v_old_arr := COALESCE(OLD.planning_progress -> v_phase_key, '[]'::jsonb);

    IF jsonb_typeof(v_new_arr) <> 'array' THEN
      CONTINUE;
    END IF;

    FOR v_idx IN 0..jsonb_array_length(v_new_arr) - 1 LOOP
      v_new_entry := v_new_arr -> v_idx;

      IF jsonb_typeof(v_old_arr) = 'array' AND v_idx < jsonb_array_length(v_old_arr) THEN
        v_old_entry := v_old_arr -> v_idx;
      ELSE
        v_old_entry := NULL;
      END IF;

      IF public.health_planning_entry_completed(v_new_entry)
         AND NOT public.health_planning_entry_completed(v_old_entry) THEN

        INSERT INTO public.health_score_events (
          company_id, delta, reason, source_table, source_id, source_event, created_by
        ) VALUES (
          v_company_id,
          5,
          'Ação concluída no plano (Fase ' || v_phase_key || ', Ação ' || (v_idx + 1) || ')',
          'planning_action',
          NEW.id,
          'planning:phase_' || v_phase_key || ':action_' || v_idx,
          auth.uid()
        )
        ON CONFLICT (source_table, source_id, source_event)
          WHERE source_id IS NOT NULL
          DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  RETURN NEW;
END;
$func$;

-- =====================================================
-- HEALTH SCORE - swap engagement source from CS-internal tasks
-- to the client's planning actions (KR plan)
-- =====================================================
-- Initially the +5 trigger fired on public.company_tasks (CS-internal todos).
-- That was the wrong signal: those tasks track CS workload, not client
-- engagement. The actual client engagement signal lives in
-- consulting_sessions.planning_progress (JSONB) — the action checkboxes
-- the cliente marks done in /planejamento (the KR plan).
--
-- This migration:
--   1. Drops the company_tasks trigger and function.
--   2. Deletes any spurious events that may have been emitted from it.
--   3. Replaces the source_table CHECK to swap 'company_task' for
--      'planning_action'.
--   4. Adds a trigger on consulting_sessions that diffs OLD vs NEW
--      planning_progress and emits +5 per newly-completed action.
--   5. Recomputes affected companies' cached scores.

-- ---------------------------------------------------------------
-- 1. Tear down the wrong trigger
-- ---------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_task_completed_to_health_event ON public.company_tasks;
DROP FUNCTION IF EXISTS public.task_completed_to_health_event() CASCADE;

-- ---------------------------------------------------------------
-- 2. Purge any events already emitted by the wrong trigger
--    (the AFTER DELETE branch of trg_health_score_events_after_change
--    refreshes companies.health_score for each affected company)
-- ---------------------------------------------------------------
DELETE FROM public.health_score_events WHERE source_table = 'company_task';

-- ---------------------------------------------------------------
-- 3. Update the source_table CHECK constraint
-- ---------------------------------------------------------------
ALTER TABLE public.health_score_events
  DROP CONSTRAINT IF EXISTS health_score_events_source_table_check;

ALTER TABLE public.health_score_events
  ADD CONSTRAINT health_score_events_source_table_check
  CHECK (source_table IN ('planning_action', 'trilha_completion', 'cs_adjustment', 'decay'));

-- ---------------------------------------------------------------
-- 4. Helper: is this JSONB element marked as completed?
--    Mirrors src/hooks/usePlanejamento.ts:isKpiCompleted
--      null         -> false
--      true         -> true
--      { completed: true } -> true
--      anything else -> false
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.health_planning_entry_completed(p_entry JSONB)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_entry IS NULL THEN FALSE
    WHEN jsonb_typeof(p_entry) = 'null' THEN FALSE
    WHEN jsonb_typeof(p_entry) = 'boolean' THEN (p_entry)::text::boolean
    WHEN jsonb_typeof(p_entry) = 'object' THEN COALESCE((p_entry->>'completed')::boolean, FALSE)
    ELSE FALSE
  END
$$;

-- ---------------------------------------------------------------
-- 5. Trigger: emit +5 per newly-completed planning action
-- ---------------------------------------------------------------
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
  -- No company → nothing to credit.
  v_company_id := NEW.company_id;
  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Skip if planning_progress didn't actually change.
  IF NEW.planning_progress IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.planning_progress IS NOT DISTINCT FROM OLD.planning_progress THEN
    RETURN NEW;
  END IF;

  -- Walk every phase key in the new state.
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

      -- Newly completed = was not completed before AND is completed now.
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
        ON CONFLICT (source_table, source_id, source_event) DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER trg_planning_progress_to_health_event
AFTER INSERT OR UPDATE OF planning_progress ON public.consulting_sessions
FOR EACH ROW EXECUTE FUNCTION public.planning_progress_to_health_event();

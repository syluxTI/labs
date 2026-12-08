-- =====================================================
-- HEALTH SCORE - fix ON CONFLICT in the new extended-metric triggers
-- =====================================================
-- Same defect as 20260506160000: the partial unique index
-- health_score_events_source_unique requires the WHERE predicate to be
-- repeated in the ON CONFLICT clause; without it Postgres raises
--   42P10: there is no unique or exclusion constraint matching the
--   ON CONFLICT specification
-- which aborts the parent INSERT/UPDATE on the source table (here
-- trilha_aula_video_progress / trilhas_responses).

CREATE OR REPLACE FUNCTION public.video_progress_to_health_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_company_id UUID;
  v_aula_title TEXT;
  v_old_50 BOOLEAN := COALESCE(OLD.reached_50, false);
  v_old_100 BOOLEAN := COALESCE(OLD.reached_100, false);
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

  IF NEW.reached_50 AND NOT v_old_50 THEN
    INSERT INTO public.health_score_events (
      company_id, delta, reason, source_table, source_id, source_event, created_by
    ) VALUES (
      v_company_id,
      1,
      'Vídeo assistido até 50%: ' || COALESCE(v_aula_title, 'sem título'),
      'trilha_video_progress',
      NEW.id,
      'video:50_percent',
      NEW.user_id
    )
    ON CONFLICT (source_table, source_id, source_event)
      WHERE source_id IS NOT NULL
      DO NOTHING;
  END IF;

  IF NEW.reached_100 AND NOT v_old_100 THEN
    INSERT INTO public.health_score_events (
      company_id, delta, reason, source_table, source_id, source_event, created_by
    ) VALUES (
      v_company_id,
      2,
      'Vídeo assistido até 100%: ' || COALESCE(v_aula_title, 'sem título'),
      'trilha_video_progress',
      NEW.id,
      'video:100_percent',
      NEW.user_id
    )
    ON CONFLICT (source_table, source_id, source_event)
      WHERE source_id IS NOT NULL
      DO NOTHING;
  END IF;

  RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION public.trilha_response_to_health_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_aula_id UUID;
  v_company_id UUID;
  v_aula_title TEXT;
  v_required_total INT;
  v_answered INT;
BEGIN
  SELECT aula_id INTO v_aula_id
  FROM public.trilhas_questions
  WHERE id = NEW.question_id;

  IF v_aula_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT company_id INTO v_company_id
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_required_total
  FROM public.trilhas_questions
  WHERE aula_id = v_aula_id
    AND is_required = true
    AND is_active = true;

  IF v_required_total = 0 THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(DISTINCT q.id) INTO v_answered
  FROM public.trilhas_questions q
  JOIN public.trilhas_responses r ON r.question_id = q.id
  WHERE q.aula_id = v_aula_id
    AND q.is_required = true
    AND q.is_active = true
    AND r.user_id = NEW.user_id;

  IF v_answered < v_required_total THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_aula_title
  FROM public.trilha_aulas
  WHERE id = v_aula_id;

  INSERT INTO public.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    v_company_id,
    2,
    'Atividades concluídas: ' || COALESCE(v_aula_title, 'sem título'),
    'trilha_atividade',
    v_aula_id,
    'all_required_completed:user_' || NEW.user_id::text,
    NEW.user_id
  )
  ON CONFLICT (source_table, source_id, source_event)
    WHERE source_id IS NOT NULL
    DO NOTHING;

  RETURN NEW;
END;
$func$;

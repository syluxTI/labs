-- =====================================================
-- HEALTH SCORE - extended metrics
-- =====================================================
-- Extends the health_score_events system with:
--
--   * trilha_video_progress  -> +1 at 50% watched, +2 at 100% watched
--   * trilha_atividade       -> +2 when client answers all required
--                                questions of an aula
--   * chat_messages.read_at and chat_messages.first_staff_response_at
--     are recorded for the chat history UI (NOT health score deltas).
--
-- The denormalized cache shared.companies.health_score is refreshed
-- automatically by the existing trg_health_score_events_after_change.

-- ---------------------------------------------------------------
-- 1. CHAT - record durations on chat_messages
-- ---------------------------------------------------------------
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_staff_response_at TIMESTAMPTZ;

-- Backfill: for already-read messages we don't have the real read instant,
-- so use created_at as a conservative approximation.
UPDATE public.chat_messages
SET read_at = created_at
WHERE is_read = true AND read_at IS NULL;

-- 1a. When is_read flips false -> true, stamp read_at = now() (only if NULL).
CREATE OR REPLACE FUNCTION public.chat_message_set_read_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.is_read = true AND COALESCE(OLD.is_read, false) = false AND NEW.read_at IS NULL THEN
    NEW.read_at := now();
  END IF;
  RETURN NEW;
END;
$func$;

DROP TRIGGER IF EXISTS trg_chat_message_set_read_at ON public.chat_messages;
CREATE TRIGGER trg_chat_message_set_read_at
BEFORE UPDATE OF is_read ON public.chat_messages
FOR EACH ROW EXECUTE FUNCTION public.chat_message_set_read_at();

-- 1b. When a staff message is inserted, fill first_staff_response_at on
--     every prior client message of the same company that didn't yet have
--     a recorded first response.
CREATE OR REPLACE FUNCTION public.chat_message_record_first_staff_response()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
BEGIN
  IF NEW.sender_type <> 'staff' THEN
    RETURN NEW;
  END IF;

  UPDATE public.chat_messages
  SET first_staff_response_at = NEW.created_at
  WHERE company_id = NEW.company_id
    AND sender_type = 'client'
    AND first_staff_response_at IS NULL
    AND created_at <= NEW.created_at;

  RETURN NEW;
END;
$func$;

DROP TRIGGER IF EXISTS trg_chat_message_record_first_staff_response ON public.chat_messages;
CREATE TRIGGER trg_chat_message_record_first_staff_response
AFTER INSERT ON public.chat_messages
FOR EACH ROW EXECUTE FUNCTION public.chat_message_record_first_staff_response();

-- ---------------------------------------------------------------
-- 2. EXPAND source_table CHECK constraint
-- ---------------------------------------------------------------
ALTER TABLE public.health_score_events
  DROP CONSTRAINT IF EXISTS health_score_events_source_table_check;

ALTER TABLE public.health_score_events
  ADD CONSTRAINT health_score_events_source_table_check
  CHECK (source_table IN (
    'planning_action',
    'trilha_completion',
    'trilha_video_progress',
    'trilha_atividade',
    'cs_adjustment',
    'decay'
  ));

-- ---------------------------------------------------------------
-- 3. TRILHA VIDEO PROGRESS - new table
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trilha_aula_video_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id UUID NOT NULL REFERENCES public.trilha_aulas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  percent_watched INTEGER NOT NULL DEFAULT 0
    CHECK (percent_watched BETWEEN 0 AND 100),
  reached_50 BOOLEAN NOT NULL DEFAULT false,
  reached_100 BOOLEAN NOT NULL DEFAULT false,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(aula_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_trilha_aula_video_progress_user
  ON public.trilha_aula_video_progress(user_id);

ALTER TABLE public.trilha_aula_video_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "video_progress_select_own" ON public.trilha_aula_video_progress;
CREATE POLICY "video_progress_select_own" ON public.trilha_aula_video_progress
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "video_progress_insert_own" ON public.trilha_aula_video_progress;
CREATE POLICY "video_progress_insert_own" ON public.trilha_aula_video_progress
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "video_progress_update_own" ON public.trilha_aula_video_progress;
CREATE POLICY "video_progress_update_own" ON public.trilha_aula_video_progress
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "video_progress_staff_all" ON public.trilha_aula_video_progress;
CREATE POLICY "video_progress_staff_all" ON public.trilha_aula_video_progress
  FOR ALL
  USING (public.is_internal_staff(auth.uid()));

-- 3a. Trigger: emit health events when 50% / 100% milestones are reached.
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

DROP TRIGGER IF EXISTS trg_video_progress_to_health_event ON public.trilha_aula_video_progress;
CREATE TRIGGER trg_video_progress_to_health_event
AFTER INSERT OR UPDATE ON public.trilha_aula_video_progress
FOR EACH ROW EXECUTE FUNCTION public.video_progress_to_health_event();

-- ---------------------------------------------------------------
-- 4. TRILHA ATIVIDADE - emit +2 when all required questions answered
-- ---------------------------------------------------------------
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

  -- Idempotent per (aula, user) thanks to source_event including user_id.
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
  ON CONFLICT (source_table, source_id, source_event) DO NOTHING;

  RETURN NEW;
END;
$func$;

DROP TRIGGER IF EXISTS trg_trilha_response_to_health_event ON public.trilhas_responses;
CREATE TRIGGER trg_trilha_response_to_health_event
AFTER INSERT OR UPDATE ON public.trilhas_responses
FOR EACH ROW EXECUTE FUNCTION public.trilha_response_to_health_event();

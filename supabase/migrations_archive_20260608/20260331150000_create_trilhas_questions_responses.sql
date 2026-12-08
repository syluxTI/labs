-- ============================================================================
-- Trilhas Questions & Responses
-- ============================================================================

-- 1. Questions linked to aulas
CREATE TABLE public.trilhas_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id UUID NOT NULL REFERENCES public.trilha_aulas(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  description TEXT,
  input_type TEXT NOT NULL DEFAULT 'text',
  config JSONB DEFAULT '{}',
  order_index INTEGER NOT NULL DEFAULT 0,
  is_required BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_trilhas_questions_aula ON public.trilhas_questions(aula_id);

ALTER TABLE public.trilhas_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trilhas_questions_select" ON public.trilhas_questions
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "trilhas_questions_staff_all" ON public.trilhas_questions
  FOR ALL
  USING (is_internal_staff(auth.uid()));

-- 2. Responses linking a user to a question
CREATE TABLE public.trilhas_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.trilhas_questions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  value JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(question_id, user_id)
);

CREATE INDEX idx_trilhas_responses_question ON public.trilhas_responses(question_id);
CREATE INDEX idx_trilhas_responses_user ON public.trilhas_responses(user_id);

ALTER TABLE public.trilhas_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trilhas_responses_select_own" ON public.trilhas_responses
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "trilhas_responses_insert_own" ON public.trilhas_responses
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "trilhas_responses_update_own" ON public.trilhas_responses
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "trilhas_responses_staff_all" ON public.trilhas_responses
  FOR ALL
  USING (is_internal_staff(auth.uid()));

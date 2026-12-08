-- Brand Audit Sessions table
-- Stores the full audit pipeline: context (Instagram, segment, product),
-- questionnaire answers, computed scores, and AI-generated insights.

CREATE TABLE IF NOT EXISTS public.brand_audit_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Context gathering (Steps 2-4 of wizard)
  instagram_username TEXT,
  instagram_data JSONB,
  website_url TEXT,
  segment TEXT,
  main_product TEXT,

  -- Questionnaire answers (Step 5)
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Computed scores (calculated before AI generation)
  overall_score NUMERIC(3,1),
  overall_classification TEXT CHECK (overall_classification IN ('REBRANDING', 'BRAND_UPDATE', 'OK')),
  dimension_results JSONB,

  -- AI-generated report (Step 6)
  ai_insights JSONB,
  ai_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_status IN ('pending', 'generating', 'completed', 'failed')),
  ai_error TEXT,

  -- Metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for company lookup (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_brand_audit_sessions_company
  ON public.brand_audit_sessions(company_id, created_at DESC);

-- Index for user lookup
CREATE INDEX IF NOT EXISTS idx_brand_audit_sessions_user
  ON public.brand_audit_sessions(user_id);

-- Enable RLS
ALTER TABLE public.brand_audit_sessions ENABLE ROW LEVEL SECURITY;

-- Clients can read their own company's sessions
CREATE POLICY "Users can read own company brand audits"
  ON public.brand_audit_sessions FOR SELECT
  USING (
    company_id IN (
      SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- Clients can insert for their own company
CREATE POLICY "Users can create brand audits for own company"
  ON public.brand_audit_sessions FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND company_id IN (
      SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- Clients can update their own sessions (for saving progress)
CREATE POLICY "Users can update own brand audits"
  ON public.brand_audit_sessions FOR UPDATE
  USING (
    user_id = auth.uid()
    AND company_id IN (
      SELECT p.company_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- Internal staff can read all brand audits
CREATE POLICY "Staff can read all brand audits"
  ON public.brand_audit_sessions FOR SELECT
  USING (is_internal_staff(auth.uid()));

-- Internal staff can update all brand audits
CREATE POLICY "Staff can update all brand audits"
  ON public.brand_audit_sessions FOR UPDATE
  USING (is_internal_staff(auth.uid()));

-- Updated_at trigger (reuses existing function from initial migration)
CREATE TRIGGER update_brand_audit_sessions_updated_at
  BEFORE UPDATE ON public.brand_audit_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

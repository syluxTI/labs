-- Store the original AI output (snapshot, never modified after generation)
ALTER TABLE consulting_sessions
  ADD COLUMN IF NOT EXISTS ai_insights_original jsonb,
  ADD COLUMN IF NOT EXISTS implementation_timeline_original jsonb,
  ADD COLUMN IF NOT EXISTS executive_report_original jsonb;

-- Backfill: for existing sessions that already have reports but no original,
-- copy current value as the "original" (best we can do retroactively)
UPDATE consulting_sessions
SET ai_insights_original = ai_insights
WHERE ai_insights IS NOT NULL AND ai_insights_original IS NULL;

UPDATE consulting_sessions
SET implementation_timeline_original = implementation_timeline
WHERE implementation_timeline IS NOT NULL AND implementation_timeline_original IS NULL;

UPDATE consulting_sessions
SET executive_report_original = executive_report
WHERE executive_report IS NOT NULL AND executive_report_original IS NULL;

-- Table to store structured diffs between AI-generated and consultant-edited reports
CREATE TABLE public.report_diffs (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.consulting_sessions(id) ON DELETE CASCADE,
  report_type text NOT NULL CHECK (report_type IN ('devolutiva', 'cronograma', 'executive')),
  original jsonb NOT NULL,
  edited jsonb NOT NULL,
  diff jsonb NOT NULL,
  diff_summary text,
  change_count integer DEFAULT 0,
  approved_by uuid,
  company_id uuid,
  created_at timestamptz DEFAULT now()
);

-- Index for querying diffs by session and type
CREATE INDEX idx_report_diffs_session ON public.report_diffs(session_id);
CREATE INDEX idx_report_diffs_type ON public.report_diffs(report_type);
CREATE INDEX idx_report_diffs_company ON public.report_diffs(company_id);

-- RLS
ALTER TABLE public.report_diffs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "report_diffs_staff_access" ON public.report_diffs
  FOR ALL TO authenticated
  USING (public.is_internal_staff(auth.uid()));

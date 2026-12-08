-- LinkedIn profile analysis results for MaestroIA students
CREATE TABLE maestro.linkedin_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  linkedin_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  scraped_data JSONB,
  analysis_result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- Index for user lookups
CREATE INDEX idx_maestro_li_analyses_user ON maestro.linkedin_analyses(user_id);

-- RLS
ALTER TABLE maestro.linkedin_analyses ENABLE ROW LEVEL SECURITY;

-- Students can read their own analyses
CREATE POLICY "Students can view own linkedin analyses"
  ON maestro.linkedin_analyses FOR SELECT
  USING (auth.uid() = user_id);

-- Students can insert their own analyses
CREATE POLICY "Students can create own linkedin analyses"
  ON maestro.linkedin_analyses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Students can update their own analyses
CREATE POLICY "Students can update own linkedin analyses"
  ON maestro.linkedin_analyses FOR UPDATE
  USING (auth.uid() = user_id);

-- Admins can view all analyses
CREATE POLICY "Admins can view all linkedin analyses"
  ON maestro.linkedin_analyses FOR SELECT
  USING (maestro.is_admin());

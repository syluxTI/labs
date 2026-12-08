-- Website analysis results for MaestroIA students
CREATE TABLE maestro.website_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  website_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  scraped_data JSONB,
  analysis_result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- Index for user lookups
CREATE INDEX idx_maestro_web_analyses_user ON maestro.website_analyses(user_id);

-- RLS
ALTER TABLE maestro.website_analyses ENABLE ROW LEVEL SECURITY;

-- Students can read their own analyses
CREATE POLICY "Students can view own website analyses"
  ON maestro.website_analyses FOR SELECT
  USING (auth.uid() = user_id);

-- Students can insert their own analyses
CREATE POLICY "Students can create own website analyses"
  ON maestro.website_analyses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Students can update their own analyses (for status changes from edge function via service role)
CREATE POLICY "Students can update own website analyses"
  ON maestro.website_analyses FOR UPDATE
  USING (auth.uid() = user_id);

-- Admins can view all analyses
CREATE POLICY "Admins can view all website analyses"
  ON maestro.website_analyses FOR SELECT
  USING (maestro.is_admin());

-- TikTok profile analysis results for MaestroIA students.
-- Mirrors instagram_analyses / linkedin_analyses: scraped Apify payload in
-- scraped_data, AI-generated feedback in analysis_result.
CREATE TABLE maestro.tiktok_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tiktok_username TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  scraped_data JSONB,
  analysis_result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_maestro_tt_analyses_user ON maestro.tiktok_analyses(user_id);

ALTER TABLE maestro.tiktok_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own tiktok analyses"
  ON maestro.tiktok_analyses FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Students can create own tiktok analyses"
  ON maestro.tiktok_analyses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Students can update own tiktok analyses"
  ON maestro.tiktok_analyses FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all tiktok analyses"
  ON maestro.tiktok_analyses FOR SELECT
  USING (maestro.is_admin());

-- Google Reviews analysis results for MaestroIA students.
-- Two-step flow: user searches by company name, picks a candidate, then
-- the edge function scrapes up to 50 reviews for the chosen place.
CREATE TABLE maestro.google_reviews_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The original text the user typed
  search_query TEXT NOT NULL,
  -- Snapshot of the place the user selected from search candidates
  place_name TEXT,
  place_url TEXT,
  place_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  scraped_data JSONB,
  analysis_result JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_maestro_gr_analyses_user ON maestro.google_reviews_analyses(user_id);

ALTER TABLE maestro.google_reviews_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own google reviews analyses"
  ON maestro.google_reviews_analyses FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Students can create own google reviews analyses"
  ON maestro.google_reviews_analyses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Students can update own google reviews analyses"
  ON maestro.google_reviews_analyses FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all google reviews analyses"
  ON maestro.google_reviews_analyses FOR SELECT
  USING (maestro.is_admin());

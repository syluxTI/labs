-- Polymorphic submissions table for MaestroIA interactive activities.
-- Each activity in the Turbo curriculum (keyed by activity_key) writes
-- one row per attempt here. History is preserved so later exercises
-- can diff against earlier ones (e.g. Anatomia do Prompt Perfeito vs.
-- the baseline Prompt Inicial).
CREATE TABLE maestro.activity_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_key TEXT NOT NULL,
  day INTEGER NOT NULL,
  bloco_id INTEGER NOT NULL,
  input JSONB NOT NULL,
  output JSONB NOT NULL,
  model TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_maestro_activity_submissions_user_key_created
  ON maestro.activity_submissions (user_id, activity_key, created_at DESC);

ALTER TABLE maestro.activity_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own activity submissions"
  ON maestro.activity_submissions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own activity submissions"
  ON maestro.activity_submissions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all activity submissions"
  ON maestro.activity_submissions FOR SELECT
  USING (maestro.is_admin());

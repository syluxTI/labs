ALTER TABLE consulting_sessions
  ADD COLUMN IF NOT EXISTS ai_report_status TEXT
    DEFAULT NULL
    CHECK (ai_report_status IN ('pending', 'draft', 'approved'));

-- Backfill existing reports so they remain visible
UPDATE consulting_sessions
SET ai_report_status = 'approved'
WHERE ai_insights IS NOT NULL
  AND (ai_insights->>'version')::int >= 4
  AND ai_report_status IS NULL;

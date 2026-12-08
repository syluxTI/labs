-- Add columns for executive report and implementation timeline
ALTER TABLE consulting_sessions
  ADD COLUMN IF NOT EXISTS executive_report JSONB,
  ADD COLUMN IF NOT EXISTS executive_report_status TEXT DEFAULT NULL
    CHECK (executive_report_status IN ('pending', 'generating', 'draft', 'approved', 'failed')),
  ADD COLUMN IF NOT EXISTS implementation_timeline JSONB,
  ADD COLUMN IF NOT EXISTS implementation_timeline_status TEXT DEFAULT NULL
    CHECK (implementation_timeline_status IN ('pending', 'generating', 'draft', 'approved', 'failed'));

ALTER TABLE consulting_sessions
  ADD COLUMN IF NOT EXISTS meeting_code TEXT,
  ADD COLUMN IF NOT EXISTS recording_status TEXT DEFAULT NULL
    CHECK (recording_status IN ('pending','processing','ready','failed','not_available')),
  ADD COLUMN IF NOT EXISTS recording_url TEXT,
  ADD COLUMN IF NOT EXISTS recording_drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS transcript_status TEXT DEFAULT NULL
    CHECK (transcript_status IN ('pending','processing','ready','failed','not_available')),
  ADD COLUMN IF NOT EXISTS transcript_text TEXT,
  ADD COLUMN IF NOT EXISTS transcript_entries JSONB,
  ADD COLUMN IF NOT EXISTS meeting_artifacts_fetched_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_sessions_pending_artifacts
  ON consulting_sessions(recording_status)
  WHERE recording_status IN ('pending', 'processing');

-- When a session with a meeting_code is marked as completed,
-- automatically set recording_status and transcript_status to 'pending'
CREATE OR REPLACE FUNCTION set_recording_pending_on_complete()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed'
     AND (OLD.status IS DISTINCT FROM 'completed')
     AND NEW.meeting_code IS NOT NULL
     AND NEW.recording_status IS NULL
  THEN
    NEW.recording_status := 'pending';
    NEW.transcript_status := 'pending';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_recording_pending ON consulting_sessions;
CREATE TRIGGER trg_set_recording_pending
  BEFORE UPDATE ON consulting_sessions
  FOR EACH ROW
  EXECUTE FUNCTION set_recording_pending_on_complete();


-- Add per-meeting AI-extracted interview data + raw transcript.
--
-- `transcript`  — raw text from the Meet recording transcription.
-- `extraction`  — structured JSONB filled by the AI that parses the
--                 transcript against the interview roteiro. Shape is
--                 the consumer's contract (see entrevista-dono-roteiro.ts):
--                 { blocks: { <block_id>: { answers: { <q_id>: text }, ... } }, summary: ... }
--
-- Both nullable; populated post-meeting.
ALTER TABLE core.meetings
  ADD COLUMN IF NOT EXISTS transcript text,
  ADD COLUMN IF NOT EXISTS extraction jsonb,
  ADD COLUMN IF NOT EXISTS extraction_status text DEFAULT 'pending'
    CHECK (extraction_status IN ('pending', 'processing', 'ready', 'failed')),
  ADD COLUMN IF NOT EXISTS extracted_at timestamptz;

COMMENT ON COLUMN core.meetings.transcript IS
  'Raw transcript of the Google Meet recording, ingested post-meeting.';
COMMENT ON COLUMN core.meetings.extraction IS
  'AI-structured answers + signals derived from the transcript, keyed by interview-roteiro block id. Shape contract lives in src/data/core/entrevista-dono-roteiro.ts.';
COMMENT ON COLUMN core.meetings.extraction_status IS
  'Lifecycle of the AI extraction job: pending → processing → ready/failed.';
;

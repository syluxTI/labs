-- ATA (meeting minutes) approval workflow for Vanguard consulting sessions.
-- Each consulting_sessions row carries one ATA generated from its transcript.
-- The consultant generates → edits (draft) → approves; once approved the client
-- can download the ATA PDF in the matching meeting card on /vanguard/consultorias.
-- "Reabrir para edição" moves it back to draft, hiding the client download again.

ALTER TABLE consulting_sessions
  -- ata / ata_generated_at already exist in prod (added out-of-band); keep IF NOT
  -- EXISTS so the migration is self-contained for fresh/local databases.
  ADD COLUMN IF NOT EXISTS ata JSONB,
  ADD COLUMN IF NOT EXISTS ata_generated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ata_status TEXT DEFAULT NULL
    CHECK (ata_status IN ('generating', 'draft', 'approved', 'failed')),
  ADD COLUMN IF NOT EXISTS ata_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ata_approved_by UUID REFERENCES auth.users(id),
  -- Snapshot of the AI-generated ATA before consultant edits (mirrors
  -- ai_insights_original) — used for diff tracking / "revert".
  ADD COLUMN IF NOT EXISTS ata_original JSONB;

-- Backfill: rows that already have an ATA (generated before this workflow existed)
-- become drafts so the consultant can review/approve them.
UPDATE consulting_sessions
  SET ata_status = 'draft'
  WHERE ata IS NOT NULL AND ata_status IS NULL;

-- CORE Atas de Reunião: link an ATA artifact to the meeting whose transcript
-- produced it, so atas can be auto-generated (one per meeting) and surfaced
-- per source meeting in the Empresas → Atas tab.

alter table core.artifacts
  add column if not exists source_meeting_id uuid
    references core.meetings(id) on delete set null;

comment on column core.artifacts.source_meeting_id is
  'For ata_quinzenal artifacts auto-generated from a meeting transcript: the source core.meetings row. NULL for manually-created / non-ata artifacts.';

-- Exactly one ata per source meeting → idempotent auto-generation (repeated
-- poller runs can''t create duplicates).
create unique index if not exists artifacts_ata_source_meeting_uidx
  on core.artifacts (source_meeting_id)
  where artifact_type = 'ata_quinzenal' and source_meeting_id is not null;

-- The poller now pulls transcripts for EVERY meeting kind (not just the owner/
-- leader interviews) so it can draft an ATA for each. Broaden the partial index
-- accordingly — drop the interview-only `kind IN (...)` predicate from
-- 20260521180000_core_meetings_transcript_polling.sql.
drop index if exists core.meetings_transcript_pending_idx;
create index if not exists meetings_transcript_pending_idx
  on core.meetings (session_date)
  where transcript is null and meeting_code is not null and status <> 'cancelled';

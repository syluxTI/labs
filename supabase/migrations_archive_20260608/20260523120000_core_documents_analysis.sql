-- CORE diagnostic pipeline — document evidence lifecycle.
--
-- Implements docs/core/calculo.md §B4-B5: document scores feed
-- `core.subcriterio_scores` and OUTRANK transcript-based notas (dono +
-- leader) at the aggregation step. Today documents in
-- `core.onboarding_documents` sit unused; this migration adds:
--   1. A status lifecycle on the documents table for the consultor
--      approval flow + AI analysis result storage.
--   2. A 'document' value in the subcriterio_scores respondent_kind
--      check so the analyzer can persist its notas alongside dono/leader.

-- 1) Documents — analysis lifecycle.
alter table core.onboarding_documents
  add column analysis_status text not null default 'pending'
    check (analysis_status in (
      'pending',     -- uploaded by the dono, awaiting consultor review
      'approved',    -- staff marked for analysis (edge fn picks up)
      'analyzing',   -- AI call in flight
      'analyzed',    -- notas persisted on core.subcriterio_scores
      'failed',      -- AI call failed; re-approve to retry
      'rejected',    -- staff dismissed as off-topic
      'skipped'      -- format unsupported (e.g. Excel parse fail)
    )),
  add column analysis_findings jsonb,                     -- per Zod tool output
  add column analyzed_at timestamptz,
  add column approved_by uuid references auth.users(id),
  add column approved_at timestamptz,
  add column rejected_reason text;

-- Partial index: queue of pending/approved docs the staff UI lists.
create index if not exists onboarding_documents_analysis_status_idx
  on core.onboarding_documents (analysis_status)
  where analysis_status in ('pending','approved','analyzing','failed');

-- 2) subcriterio_scores — allow document respondent.
alter table core.subcriterio_scores
  drop constraint subcriterio_scores_respondent_kind_check,
  add constraint subcriterio_scores_respondent_kind_check
    check (respondent_kind in ('dono','leader','document'));

comment on column core.subcriterio_scores.respondent_kind is
  'Source of the nota: dono/leader (transcript) or document (file analysis). Per docs/core/calculo.md §B4, document notas override narrative at aggregation time.';
comment on column core.subcriterio_scores.respondent_id is
  'For document: references core.onboarding_documents.id. For leader: references core.leader_contacts.id. NULL for dono. Loose FK by convention (no cascade).';

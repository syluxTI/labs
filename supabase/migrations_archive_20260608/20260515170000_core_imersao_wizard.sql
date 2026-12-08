-- =========================================================================
-- CORE — Imersão wizard state.
--
-- The Imersão page now drives a forced 3-step flow:
--   1. Adicionar líderes (deferred email)
--   2. Enviar documentos
--   3. Agendar entrevista do dono
--
-- Two pieces of state are required:
--
-- - `core.leader_contacts.invited_at`: the moment the booking-link email
--   was actually dispatched. Previously the add-leader function fired the
--   email inline; now the email goes out only after the owner clicks
--   "Confirmar líderes e enviar convites", which sets this timestamp.
--   NULL means the contact has been added but not yet invited.
--
-- - `core.cycles.imersao_docs_confirmed_at`: the owner-acknowledgement
--   that all required cold documents are uploaded. The wizard advances
--   from Passo 2 to Passo 3 only when this is non-NULL.
--
-- Backfill: existing leader_contacts were already emailed under the old
-- flow, so treat them as already invited (`invited_at = added_at`).
-- `imersao_docs_confirmed_at` stays NULL — affected engagements will need
-- to click the new "Concluir etapa" button once. The team has confirmed
-- no production CORE engagement has reached real Imersão yet, so the
-- one-time re-click is acceptable.
-- =========================================================================

ALTER TABLE core.leader_contacts
  ADD COLUMN IF NOT EXISTS invited_at TIMESTAMPTZ;

UPDATE core.leader_contacts
  SET invited_at = added_at
  WHERE invited_at IS NULL;

ALTER TABLE core.cycles
  ADD COLUMN IF NOT EXISTS imersao_docs_confirmed_at TIMESTAMPTZ;

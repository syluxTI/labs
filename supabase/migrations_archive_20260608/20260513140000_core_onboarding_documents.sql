-- =========================================================================
-- CORE — onboarding "Documentos Frios" (cold-data documents).
--
-- Tracks the business documents the cliente uploads during Onboarding so
-- the consultor walks into the entrevista with data on the table
-- ("sem dados na mesa, a entrevista vira achismo" — Playbook Artefato 14.7).
--
-- Files themselves live in the existing `core-documents` storage bucket
-- under `<uploader_user_id>/<engagement_id>/documentos/<filename>`. This
-- table holds the metadata + the slot the file fulfils.
-- =========================================================================

CREATE TABLE core.onboarding_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id UUID NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  -- Nullable so a document survives if its cycle is recreated. We still
  -- record the cycle that was active at upload time for traceability.
  cycle_id UUID REFERENCES core.cycles(id) ON DELETE SET NULL,
  slot TEXT NOT NULL
    CHECK (slot IN (
      -- 5 canonical "Documentos Frios" from the playbook (line 158)
      'faturamento_6m',
      'dre_simplificado',
      'organograma',
      'lista_processos_areas',
      'indicadores_acompanhados',
      -- Optional / pillar-specific add-ons
      'funil_comercial',
      'lista_clientes',
      'headcount_folha',
      'contratos_fornecedores',
      'outros'
    )),
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  notes TEXT,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_core_onboarding_docs_engagement
  ON core.onboarding_documents(engagement_id);
CREATE INDEX idx_core_onboarding_docs_engagement_slot
  ON core.onboarding_documents(engagement_id, slot);
CREATE INDEX idx_core_onboarding_docs_uploaded_by
  ON core.onboarding_documents(uploaded_by);

CREATE TRIGGER set_updated_at_core_onboarding_docs
  BEFORE UPDATE ON core.onboarding_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.onboarding_documents IS
  'Documentos frios (faturamento, DRE, organograma, processos, indicadores) carregados pelo cliente na fase de Onboarding do ciclo CORE. Arquivos ficam no bucket core-documents; esta tabela guarda metadados + slot.';

-- =========================================================================
-- RLS
-- =========================================================================

ALTER TABLE core.onboarding_documents ENABLE ROW LEVEL SECURITY;

-- Staff (consultant / CS / admin / director): full access.
CREATE POLICY "core.onboarding_documents: staff full access"
  ON core.onboarding_documents
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner of the engagement: full access on rows of their engagement.
CREATE POLICY "core.onboarding_documents: owner full access"
  ON core.onboarding_documents
  FOR ALL
  USING (core.is_engagement_owner(auth.uid(), engagement_id))
  WITH CHECK (core.is_engagement_owner(auth.uid(), engagement_id));

-- Leader: can read all documents of their engagement, and write only their
-- own rows. Slot is shared (a leader can fulfil a slot the owner left blank).
CREATE POLICY "core.onboarding_documents: leader read"
  ON core.onboarding_documents
  FOR SELECT
  USING (core.is_engagement_leader(auth.uid(), engagement_id));

CREATE POLICY "core.onboarding_documents: leader insert own"
  ON core.onboarding_documents
  FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid()
    AND core.is_engagement_leader(auth.uid(), engagement_id)
  );

CREATE POLICY "core.onboarding_documents: leader update own"
  ON core.onboarding_documents
  FOR UPDATE
  USING (
    uploaded_by = auth.uid()
    AND core.is_engagement_leader(auth.uid(), engagement_id)
  )
  WITH CHECK (
    uploaded_by = auth.uid()
    AND core.is_engagement_leader(auth.uid(), engagement_id)
  );

CREATE POLICY "core.onboarding_documents: leader delete own"
  ON core.onboarding_documents
  FOR DELETE
  USING (
    uploaded_by = auth.uid()
    AND core.is_engagement_leader(auth.uid(), engagement_id)
  );

-- =========================================================================
-- Grants — required for PostgREST exposure on the `core` schema.
-- =========================================================================

GRANT SELECT, INSERT, UPDATE, DELETE
  ON core.onboarding_documents
  TO authenticated, service_role;

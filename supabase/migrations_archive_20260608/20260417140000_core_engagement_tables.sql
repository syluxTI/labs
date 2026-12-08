-- Core product: engagement tables.
--
-- Foundation tables for the CORE program:
--   engagements           — one CORE relationship per company (the "cliente" relationship)
--   cycles                — a 6-month ciclo within an engagement (a client can do multiple cicles over time)
--   engagement_participants — líderes attached to the engagement, each with pilar_responsavel
--   artifacts             — documents generated per fase (termo, diagnóstico, mapa, blueprint, OKR, RACI, plano, etc.)
--
-- Cross-schema rule (see docs/architecture/database.md):
--   core.*  → shared.*  ONLY.  Never public.*, never other product schemas.
--
-- RLS strategy:
--   Internal staff (consultant / CS / admin / director) = full access.
--   Cliente/dono (owner_user_id)                        = full access to their engagement and children.
--   Líder (engagement_participants)                     = read engagement + own data; write only own pilar scoped rows.
--   Everyone else                                       = no access.

-- =========================================================================
-- 1. engagements — one CORE relationship per company
-- =========================================================================

CREATE TABLE core.engagements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'onboarding'
    CHECK (status IN ('onboarding', 'active', 'paused', 'completed', 'cancelled')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id)
);

CREATE INDEX idx_core_engagements_company ON core.engagements(company_id);
CREATE INDEX idx_core_engagements_owner ON core.engagements(owner_user_id);
CREATE INDEX idx_core_engagements_status ON core.engagements(status);

CREATE TRIGGER set_updated_at_core_engagements
  BEFORE UPDATE ON core.engagements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.engagements IS
  'One CORE relationship per company. owner_user_id is the cliente/dono who signed the contract.';

-- =========================================================================
-- 2. cycles — a 6-month ciclo within an engagement
-- =========================================================================

CREATE TABLE core.cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id UUID NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  cycle_number INT NOT NULL CHECK (cycle_number >= 1),
  ciclo_maturidade TEXT NOT NULL
    CHECK (ciclo_maturidade IN ('organizacao_controle', 'performance_eficiencia', 'escala_sustentacao')),
  current_fase TEXT NOT NULL DEFAULT 'imersao'
    CHECK (current_fase IN (
      'imersao', 'diagnostico', 'priorizacao', 'arquitetura',
      'execucao_guiada', 'controle', 'consolidacao'
    )),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
  consultant_user_id UUID REFERENCES auth.users(id),
  cs_user_id UUID REFERENCES auth.users(id),
  pilar_principal TEXT
    CHECK (pilar_principal IN ('gestao', 'pessoas', 'operacao', 'receita')),
  pilar_secundario TEXT
    CHECK (pilar_secundario IN ('gestao', 'pessoas', 'operacao', 'receita')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expected_end_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (engagement_id, cycle_number),
  CHECK (
    pilar_principal IS NULL
    OR pilar_secundario IS NULL
    OR pilar_principal <> pilar_secundario
  )
);

CREATE INDEX idx_core_cycles_engagement ON core.cycles(engagement_id);
CREATE INDEX idx_core_cycles_status ON core.cycles(status);
CREATE INDEX idx_core_cycles_consultant ON core.cycles(consultant_user_id);
CREATE INDEX idx_core_cycles_cs ON core.cycles(cs_user_id);

CREATE TRIGGER set_updated_at_core_cycles
  BEFORE UPDATE ON core.cycles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.cycles IS
  'A 6-month ciclo of the CORE program. Multiple cycles per engagement as the client progresses through the 3 ciclos de maturidade.';

-- =========================================================================
-- 3. engagement_participants — líderes attached to the engagement
-- =========================================================================

CREATE TABLE core.engagement_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id UUID NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  pilar_responsavel TEXT
    CHECK (pilar_responsavel IN ('gestao', 'pessoas', 'operacao', 'receita')),
  cargo TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (engagement_id, user_id)
);

CREATE INDEX idx_core_participants_engagement ON core.engagement_participants(engagement_id);
CREATE INDEX idx_core_participants_user ON core.engagement_participants(user_id);
CREATE INDEX idx_core_participants_pilar ON core.engagement_participants(pilar_responsavel);

CREATE TRIGGER set_updated_at_core_participants
  BEFORE UPDATE ON core.engagement_participants
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.engagement_participants IS
  'Líderes do cliente participando do engagement. Cada líder é um usuário autenticado (auth.users) ligado à mesma empresa do dono, com um pilar_responsavel atribuído.';

-- =========================================================================
-- 4. artifacts — documents generated per fase
-- =========================================================================

CREATE TABLE core.artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  fase TEXT NOT NULL
    CHECK (fase IN (
      'imersao', 'diagnostico', 'priorizacao', 'arquitetura',
      'execucao_guiada', 'controle', 'consolidacao'
    )),
  artifact_type TEXT NOT NULL,
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'review', 'approved', 'signed', 'archived')),
  pilar TEXT
    CHECK (pilar IS NULL OR pilar IN ('gestao', 'pessoas', 'operacao', 'receita')),
  signed_by UUID REFERENCES auth.users(id),
  signed_at TIMESTAMPTZ,
  file_url TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_core_artifacts_cycle ON core.artifacts(cycle_id);
CREATE INDEX idx_core_artifacts_fase ON core.artifacts(fase);
CREATE INDEX idx_core_artifacts_type ON core.artifacts(artifact_type);
CREATE INDEX idx_core_artifacts_status ON core.artifacts(status);
CREATE INDEX idx_core_artifacts_pilar ON core.artifacts(pilar);

CREATE TRIGGER set_updated_at_core_artifacts
  BEFORE UPDATE ON core.artifacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.artifacts IS
  'Artefatos produzidos no ciclo CORE (termo, diagnóstico, matrizes, blueprint, OKR, RACI, plano 16 semanas, relatório final). content JSONB carrega a estrutura específica de cada tipo.';

-- =========================================================================
-- Authorization helper: is the user a leader on this engagement?
-- =========================================================================

CREATE OR REPLACE FUNCTION core.is_engagement_leader(_user_id UUID, _engagement_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = core, shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM core.engagement_participants
    WHERE engagement_id = _engagement_id
      AND user_id = _user_id
      AND active = TRUE
  );
$$;

GRANT EXECUTE ON FUNCTION core.is_engagement_leader(UUID, UUID)
  TO authenticated, anon, service_role;

COMMENT ON FUNCTION core.is_engagement_leader(UUID, UUID) IS
  'Returns true if the user is an active líder on the given engagement.';

-- =========================================================================
-- Authorization helper: is the user the owner of this engagement?
-- =========================================================================

CREATE OR REPLACE FUNCTION core.is_engagement_owner(_user_id UUID, _engagement_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = core, shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM core.engagements
    WHERE id = _engagement_id
      AND owner_user_id = _user_id
  );
$$;

GRANT EXECUTE ON FUNCTION core.is_engagement_owner(UUID, UUID)
  TO authenticated, anon, service_role;

COMMENT ON FUNCTION core.is_engagement_owner(UUID, UUID) IS
  'Returns true if the user is the cliente/dono of the given engagement.';

-- =========================================================================
-- RLS: engagements
-- =========================================================================

ALTER TABLE core.engagements ENABLE ROW LEVEL SECURITY;

-- Internal staff: full access.
CREATE POLICY "core.engagements: staff full access"
  ON core.engagements
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner (cliente): full access to own engagement.
CREATE POLICY "core.engagements: owner read"
  ON core.engagements
  FOR SELECT
  USING (owner_user_id = auth.uid());

CREATE POLICY "core.engagements: owner update"
  ON core.engagements
  FOR UPDATE
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

-- Líder: read-only access to engagement they participate in.
CREATE POLICY "core.engagements: leader read"
  ON core.engagements
  FOR SELECT
  USING (core.is_engagement_leader(auth.uid(), id));

-- =========================================================================
-- RLS: cycles
-- =========================================================================

ALTER TABLE core.cycles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.cycles: staff full access"
  ON core.cycles
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner can read and update cycles of their engagement.
CREATE POLICY "core.cycles: owner read"
  ON core.cycles
  FOR SELECT
  USING (core.is_engagement_owner(auth.uid(), engagement_id));

CREATE POLICY "core.cycles: owner update"
  ON core.cycles
  FOR UPDATE
  USING (core.is_engagement_owner(auth.uid(), engagement_id))
  WITH CHECK (core.is_engagement_owner(auth.uid(), engagement_id));

-- Líder can read cycles of engagements they participate in.
CREATE POLICY "core.cycles: leader read"
  ON core.cycles
  FOR SELECT
  USING (core.is_engagement_leader(auth.uid(), engagement_id));

-- =========================================================================
-- RLS: engagement_participants
-- =========================================================================

ALTER TABLE core.engagement_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.participants: staff full access"
  ON core.engagement_participants
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner: full access to participants of own engagement.
CREATE POLICY "core.participants: owner full access"
  ON core.engagement_participants
  FOR ALL
  USING (core.is_engagement_owner(auth.uid(), engagement_id))
  WITH CHECK (core.is_engagement_owner(auth.uid(), engagement_id));

-- Líder: read everyone on same engagement (so they see peers), update own row only.
CREATE POLICY "core.participants: leader read"
  ON core.engagement_participants
  FOR SELECT
  USING (core.is_engagement_leader(auth.uid(), engagement_id));

CREATE POLICY "core.participants: leader update own"
  ON core.engagement_participants
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- =========================================================================
-- RLS: artifacts
-- =========================================================================

ALTER TABLE core.artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.artifacts: staff full access"
  ON core.artifacts
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner: full access to artifacts of cycles of own engagement.
CREATE POLICY "core.artifacts: owner full access"
  ON core.artifacts
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.artifacts.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.artifacts.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  );

-- Líder: read artifacts of engagements they participate in;
-- write only artifacts tied to their own pilar.
CREATE POLICY "core.artifacts: leader read"
  ON core.artifacts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.artifacts.cycle_id
        AND core.is_engagement_leader(auth.uid(), c.engagement_id)
    )
  );

CREATE POLICY "core.artifacts: leader write own pilar"
  ON core.artifacts
  FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.artifacts.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.artifacts.pilar
    )
  );

CREATE POLICY "core.artifacts: leader update own pilar"
  ON core.artifacts
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.artifacts.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.artifacts.pilar
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.artifacts.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.artifacts.pilar
    )
  );

-- =========================================================================
-- Grants — required even with RLS on schemas exposed via PostgREST.
-- =========================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON core.engagements              TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.cycles                   TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.engagement_participants  TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.artifacts                TO authenticated, service_role;

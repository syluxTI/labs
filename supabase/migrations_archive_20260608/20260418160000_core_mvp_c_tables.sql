-- CORE MVP C — tables for Fases 5, 6, 7.
--
-- Adds:
--   core.kpi_measurements     — time-series of KPI values by cycle/pilar/kpi
--   core.plan_action_progress — state of each Plano de 16 Semanas action
--   core.nps_responses        — formal NPS capture at Consolidação (Fase 7)
--
-- Everything else (atas, checkpoint, relatórios de evolução, relatório final,
-- PESTEL completo, avaliação de liderança) continues to fit core.artifacts
-- via new artifact_type values.

-- =========================================================================
-- 1. core.kpi_measurements — time-series
-- =========================================================================

CREATE TABLE core.kpi_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  pilar TEXT NOT NULL
    CHECK (pilar IN ('gestao', 'pessoas', 'operacao', 'receita')),
  kpi_name TEXT NOT NULL,
  value NUMERIC NOT NULL,
  unit TEXT,
  target_value NUMERIC,
  status TEXT NOT NULL DEFAULT 'on_track'
    CHECK (status IN ('on_track', 'attention', 'critical')),
  note TEXT,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  measured_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_core_kpi_measurements_cycle ON core.kpi_measurements(cycle_id);
CREATE INDEX idx_core_kpi_measurements_pilar ON core.kpi_measurements(pilar);
CREATE INDEX idx_core_kpi_measurements_measured_at
  ON core.kpi_measurements(measured_at DESC);
CREATE INDEX idx_core_kpi_measurements_kpi
  ON core.kpi_measurements(cycle_id, pilar, kpi_name);

CREATE TRIGGER set_updated_at_core_kpi_measurements
  BEFORE UPDATE ON core.kpi_measurements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.kpi_measurements IS
  'Time-series of KPI measurements during execution (Fase 5/6). Leader logs quinzenalmente, staff and owner consume.';

-- RLS
ALTER TABLE core.kpi_measurements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.kpi_measurements: staff full access"
  ON core.kpi_measurements
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner can read everything and update own-engagement measurements.
CREATE POLICY "core.kpi_measurements: owner read"
  ON core.kpi_measurements
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.kpi_measurements.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  );

CREATE POLICY "core.kpi_measurements: owner write"
  ON core.kpi_measurements
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.kpi_measurements.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.kpi_measurements.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  );

-- Leader can read full series of their engagement and write only own pilar.
CREATE POLICY "core.kpi_measurements: leader read"
  ON core.kpi_measurements
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.kpi_measurements.cycle_id
        AND core.is_engagement_leader(auth.uid(), c.engagement_id)
    )
  );

CREATE POLICY "core.kpi_measurements: leader write own pilar"
  ON core.kpi_measurements
  FOR INSERT
  WITH CHECK (
    measured_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.kpi_measurements.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.kpi_measurements.pilar
    )
  );

CREATE POLICY "core.kpi_measurements: leader update own pilar"
  ON core.kpi_measurements
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.kpi_measurements.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.kpi_measurements.pilar
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.kpi_measurements.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.kpi_measurements.pilar
    )
  );

-- =========================================================================
-- 2. core.plan_action_progress — state of each action in Plano 16 Semanas
-- =========================================================================

CREATE TABLE core.plan_action_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  pilar TEXT NOT NULL
    CHECK (pilar IN ('gestao', 'pessoas', 'operacao', 'receita')),
  action_key TEXT NOT NULL,       -- "week-5-action-1" format, derived from plano_16_semanas_report
  week_number INT NOT NULL CHECK (week_number BETWEEN 1 AND 16),
  title TEXT NOT NULL,
  owner_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'done', 'blocked', 'cancelled')),
  evidence_url TEXT,
  evidence_note TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, pilar, action_key)
);

CREATE INDEX idx_core_plan_progress_cycle_pilar
  ON core.plan_action_progress(cycle_id, pilar);
CREATE INDEX idx_core_plan_progress_status
  ON core.plan_action_progress(status);
CREATE INDEX idx_core_plan_progress_week
  ON core.plan_action_progress(cycle_id, pilar, week_number);

CREATE TRIGGER set_updated_at_core_plan_progress
  BEFORE UPDATE ON core.plan_action_progress
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.plan_action_progress IS
  'Rolling state of each action from Plano de 16 Semanas. Leader marks done, attaches evidence; staff cobra execução.';

ALTER TABLE core.plan_action_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.plan_progress: staff full access"
  ON core.plan_action_progress
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "core.plan_progress: owner full access"
  ON core.plan_action_progress
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.plan_action_progress.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.plan_action_progress.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  );

CREATE POLICY "core.plan_progress: leader read"
  ON core.plan_action_progress
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.plan_action_progress.cycle_id
        AND core.is_engagement_leader(auth.uid(), c.engagement_id)
    )
  );

CREATE POLICY "core.plan_progress: leader update own pilar"
  ON core.plan_action_progress
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.plan_action_progress.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.plan_action_progress.pilar
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM core.cycles c
      JOIN core.engagement_participants p
        ON p.engagement_id = c.engagement_id AND p.user_id = auth.uid()
      WHERE c.id = core.plan_action_progress.cycle_id
        AND p.active = TRUE
        AND p.pilar_responsavel = core.plan_action_progress.pilar
    )
  );

-- =========================================================================
-- 3. core.nps_responses — formal NPS captured at Fase 7
-- =========================================================================

CREATE TABLE core.nps_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  respondent_user_id UUID NOT NULL REFERENCES auth.users(id),
  score INT NOT NULL CHECK (score BETWEEN 0 AND 10),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, respondent_user_id)
);

CREATE INDEX idx_core_nps_cycle ON core.nps_responses(cycle_id);

COMMENT ON TABLE core.nps_responses IS
  'Formal NPS captured in the Consolidação reunion (Fase 7). One per respondent per cycle.';

ALTER TABLE core.nps_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.nps: staff full access"
  ON core.nps_responses
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Respondent can insert their own response.
CREATE POLICY "core.nps: self insert"
  ON core.nps_responses
  FOR INSERT
  WITH CHECK (respondent_user_id = auth.uid());

-- Anyone participating in the cycle can read the aggregate.
CREATE POLICY "core.nps: engagement read"
  ON core.nps_responses
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.nps_responses.cycle_id
        AND (
          core.is_engagement_owner(auth.uid(), c.engagement_id)
          OR core.is_engagement_leader(auth.uid(), c.engagement_id)
        )
    )
  );

-- =========================================================================
-- Grants
-- =========================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON core.kpi_measurements
  TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.plan_action_progress
  TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.nps_responses
  TO authenticated, service_role;

-- BRL-28: a leader can be responsible for multiple pilares.
--
-- Converts `core.engagement_participants.pilar_responsavel` from a single
-- TEXT to a TEXT[] so a single participant can be tagged with more than
-- one pilar. Backfills the existing single value into a 1-element array
-- (or NULL → '{}'), recreates the dependent leader-write RLS policies
-- (artifacts, kpi_measurements, plan_action_progress) using array
-- containment, and updates the dual-write trigger that mirrors
-- pilar_responsavel into shared.company_members.metadata.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Drop policies that join on pilar_responsavel = pilar (need recreation).
-- ─────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "core.artifacts: leader write own pilar"  ON core.artifacts;
DROP POLICY IF EXISTS "core.artifacts: leader update own pilar" ON core.artifacts;

DROP POLICY IF EXISTS "core.kpi_measurements: leader write own pilar"
  ON core.kpi_measurements;
DROP POLICY IF EXISTS "core.kpi_measurements: leader update own pilar"
  ON core.kpi_measurements;

DROP POLICY IF EXISTS "core.plan_progress: leader update own pilar"
  ON core.plan_action_progress;

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Drop old CHECK + single-column index, convert column to TEXT[].
-- ─────────────────────────────────────────────────────────────────────────

ALTER TABLE core.engagement_participants
  DROP CONSTRAINT IF EXISTS engagement_participants_pilar_responsavel_check;

DROP INDEX IF EXISTS core.idx_core_participants_pilar;

ALTER TABLE core.engagement_participants
  ALTER COLUMN pilar_responsavel TYPE TEXT[]
  USING CASE
    WHEN pilar_responsavel IS NULL THEN NULL
    ELSE ARRAY[pilar_responsavel]
  END;

-- Allow empty arrays as "no pilar yet"; otherwise every element must be one
-- of the 4 valid pilares.
ALTER TABLE core.engagement_participants
  ADD CONSTRAINT engagement_participants_pilar_responsavel_check
  CHECK (
    pilar_responsavel IS NULL
    OR pilar_responsavel <@ ARRAY['gestao','pessoas','operacao','receita']::TEXT[]
  );

CREATE INDEX idx_core_participants_pilar_gin
  ON core.engagement_participants USING GIN (pilar_responsavel);

COMMENT ON COLUMN core.engagement_participants.pilar_responsavel IS
  'Pilares pelos quais o líder é responsável. Array porque um líder pode acumular pilares (ex.: financeiro + gestão).';

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Recreate leader-write policies using array containment.
-- ─────────────────────────────────────────────────────────────────────────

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
        AND core.artifacts.pilar = ANY(p.pilar_responsavel)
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
        AND core.artifacts.pilar = ANY(p.pilar_responsavel)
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
        AND core.artifacts.pilar = ANY(p.pilar_responsavel)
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
        AND core.kpi_measurements.pilar = ANY(p.pilar_responsavel)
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
        AND core.kpi_measurements.pilar = ANY(p.pilar_responsavel)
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
        AND core.kpi_measurements.pilar = ANY(p.pilar_responsavel)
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
        AND core.plan_action_progress.pilar = ANY(p.pilar_responsavel)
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
        AND core.plan_action_progress.pilar = ANY(p.pilar_responsavel)
    )
  );

-- ─────────────────────────────────────────────────────────────────────────
-- 4. Update dual-write trigger so it stores the array (consumers can read
--    either a string or an array since metadata is jsonb).
-- ─────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION shared.dw_engagement_participants_to_members()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = shared, core, public, pg_temp
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    SELECT company_id INTO v_company_id FROM core.engagements WHERE id = NEW.engagement_id;
  ELSE
    SELECT company_id INTO v_company_id FROM core.engagements WHERE id = OLD.engagement_id;
  END IF;
  IF v_company_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
    VALUES (v_company_id, NEW.user_id, 'core',
            jsonb_build_object('pilar_responsavel', to_jsonb(NEW.pilar_responsavel),
                               'cargo', NEW.cargo,
                               'engagement_id', NEW.engagement_id,
                               'active', NEW.active),
            NEW.added_at)
    ON CONFLICT (company_id, user_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.company_members
       SET metadata = jsonb_build_object('pilar_responsavel', to_jsonb(NEW.pilar_responsavel),
                                         'cargo', NEW.cargo,
                                         'engagement_id', NEW.engagement_id,
                                         'active', NEW.active)
     WHERE company_id = v_company_id AND user_id = NEW.user_id AND product = 'core';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_members
      WHERE company_id = v_company_id AND user_id = OLD.user_id AND product = 'core';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

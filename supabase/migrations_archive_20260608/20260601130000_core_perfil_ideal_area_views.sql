-- Tracks which "Perfil Ideal" area cards the CLIENT (engagement owner) has
-- opened and seen. Only the owner writes here; staff (and the owner) read it.
-- This is what drives the green "concluído" check on the Perfil sidebar tab —
-- the check reflects the CLIENT's progress, not whoever happens to be logged in,
-- so a consultant sees it turn green once the client has seen all 4 areas.

CREATE TABLE IF NOT EXISTS core.perfil_ideal_area_views (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id       UUID NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  area_id        TEXT NOT NULL
    CHECK (area_id IN ('comercial_marketing', 'financeiro', 'gestao', 'pessoas')),
  viewer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Only the owner inserts, so one row per area per cycle is enough.
  UNIQUE (cycle_id, area_id)
);

CREATE INDEX IF NOT EXISTS idx_core_perfil_views_cycle
  ON core.perfil_ideal_area_views (cycle_id);

ALTER TABLE core.perfil_ideal_area_views ENABLE ROW LEVEL SECURITY;

-- Idempotente: policies não suportam IF NOT EXISTS, então dropamos antes de
-- recriar (a tabela foi aplicada antes em prod via tooling — db push/reset
-- não pode falhar por "policy already exists").
DROP POLICY IF EXISTS "core.perfil_ideal_area_views: staff full access"
  ON core.perfil_ideal_area_views;
DROP POLICY IF EXISTS "core.perfil_ideal_area_views: owner read"
  ON core.perfil_ideal_area_views;
DROP POLICY IF EXISTS "core.perfil_ideal_area_views: owner insert own"
  ON core.perfil_ideal_area_views;

-- Staff: full access (read the client's progress; also lets support fix state).
CREATE POLICY "core.perfil_ideal_area_views: staff full access"
  ON core.perfil_ideal_area_views
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Owner: read the views of their own engagement's cycle.
CREATE POLICY "core.perfil_ideal_area_views: owner read"
  ON core.perfil_ideal_area_views
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.perfil_ideal_area_views.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  );

-- Owner: log their own view (the only writer of "seen" state).
CREATE POLICY "core.perfil_ideal_area_views: owner insert own"
  ON core.perfil_ideal_area_views
  FOR INSERT
  WITH CHECK (
    viewer_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM core.cycles c
      WHERE c.id = core.perfil_ideal_area_views.cycle_id
        AND core.is_engagement_owner(auth.uid(), c.engagement_id)
    )
  );

GRANT SELECT, INSERT ON core.perfil_ideal_area_views TO authenticated, service_role;

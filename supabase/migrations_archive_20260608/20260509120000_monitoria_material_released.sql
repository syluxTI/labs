-- ============================================================================
-- Monitorias: manual material release controlled by CS.
-- Replaces the time-based unlock window (data + 2 days) with an explicit
-- boolean toggled by staff in the CS portal.
-- ============================================================================

ALTER TABLE public.monitorias
  ADD COLUMN IF NOT EXISTS material_released BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_monitorias_material_released
  ON public.monitorias(material_released) WHERE material_released = true;

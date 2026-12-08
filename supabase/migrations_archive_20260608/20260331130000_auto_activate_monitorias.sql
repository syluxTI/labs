-- ============================================================================
-- Auto-activate/deactivate monitorias based on date + enforce 7-day spacing
-- ============================================================================

-- 1. BEFORE trigger: auto-set is_active on the row being inserted/updated
CREATE OR REPLACE FUNCTION public.set_monitoria_active()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.is_active := (
    CURRENT_DATE >= NEW.data
    AND CURRENT_DATE <= NEW.data + INTERVAL '6 days'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_monitoria_active
  BEFORE INSERT OR UPDATE OF data ON public.monitorias
  FOR EACH ROW
  EXECUTE FUNCTION public.set_monitoria_active();

-- 2. BEFORE trigger: enforce 7-day minimum spacing between monitorias
CREATE OR REPLACE FUNCTION public.check_monitoria_spacing()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM monitorias
    WHERE id != NEW.id
      AND ABS(NEW.data - data) < 7
  ) THEN
    RAISE EXCEPTION 'Monitorias devem ter no mínimo 7 dias de intervalo entre si.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_check_monitoria_spacing
  BEFORE INSERT OR UPDATE OF data ON public.monitorias
  FOR EACH ROW
  EXECUTE FUNCTION public.check_monitoria_spacing();

-- 3. Initial refresh: set correct is_active for existing rows
-- (Direct UPDATE won't trigger spacing check since date doesn't change)
UPDATE monitorias
SET is_active = (
  CURRENT_DATE >= data
  AND CURRENT_DATE <= data + INTERVAL '6 days'
);

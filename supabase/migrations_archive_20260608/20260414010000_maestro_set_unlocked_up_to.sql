-- Admin-only: set the unlock frontier to any target (0..15).
-- Enables per-module block/unblock from the dashboard while keeping the
-- sequential `unlocked_up_to` model intact.
CREATE OR REPLACE FUNCTION maestro.set_unlocked_up_to(target INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result INTEGER;
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state';
  END IF;

  IF target < 0 OR target > 15 THEN
    RAISE EXCEPTION 'target must be between 0 and 15';
  END IF;

  UPDATE maestro.program_state
  SET unlocked_up_to = target,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_up_to INTO result;

  RETURN result;
END;
$$;

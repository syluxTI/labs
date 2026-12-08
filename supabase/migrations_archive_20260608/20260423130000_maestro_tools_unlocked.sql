-- Add per-event tools access flag to the global program state.
ALTER TABLE maestro.program_state
  ADD COLUMN IF NOT EXISTS tools_unlocked BOOLEAN NOT NULL DEFAULT false;

-- RPC: toggle tools access (admin only).
CREATE OR REPLACE FUNCTION maestro.set_tools_unlocked(unlocked BOOLEAN)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result BOOLEAN;
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state';
  END IF;

  UPDATE maestro.program_state
  SET tools_unlocked = unlocked,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING tools_unlocked INTO result;

  RETURN result;
END;
$$;

-- Global one-shot flag: when true, every student gets +1 retry on every activity.
-- Admins are always uncapped regardless; default state remains 1 attempt per activity.
ALTER TABLE maestro.program_state
  ADD COLUMN IF NOT EXISTS retry_bonus_granted BOOLEAN NOT NULL DEFAULT false;

-- RPC: grant/revoke the retry bonus (admin only).
CREATE OR REPLACE FUNCTION maestro.set_retry_bonus_granted(granted BOOLEAN)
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
  SET retry_bonus_granted = granted,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING retry_bonus_granted INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION maestro.set_retry_bonus_granted(BOOLEAN) TO authenticated;

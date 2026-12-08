-- Replace the linear-frontier unlock model with an individual-module set.
ALTER TABLE maestro.program_state
  ADD COLUMN IF NOT EXISTS unlocked_modules INTEGER[] NOT NULL DEFAULT '{}';

-- toggle_module: add the position if absent, remove it if present.
CREATE OR REPLACE FUNCTION maestro.toggle_module(target INTEGER)
RETURNS INTEGER[]
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state';
  END IF;

  IF target < 1 OR target > 43 THEN
    RAISE EXCEPTION 'target must be between 1 and 43';
  END IF;

  UPDATE maestro.program_state
  SET unlocked_modules = CASE
        WHEN target = ANY(unlocked_modules)
          THEN array_remove(unlocked_modules, target)
        ELSE unlocked_modules || target
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_modules INTO result;

  RETURN result;
END;
$$;

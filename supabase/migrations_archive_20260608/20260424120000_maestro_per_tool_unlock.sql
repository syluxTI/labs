-- Replace the global tools_unlocked boolean with a per-tool array, mirroring
-- the unlocked_modules / toggle_module pattern used for blocos. Each integer
-- in unlocked_tools is a tool id (1-based) that is currently unlocked for
-- non-admin students. Admins can toggle any tool id freely.

-- 1. Add the new column.
ALTER TABLE maestro.program_state
  ADD COLUMN IF NOT EXISTS unlocked_tools INTEGER[] NOT NULL DEFAULT '{}';

-- 2. Drop the old global flag and its RPC.
DROP FUNCTION IF EXISTS maestro.set_tools_unlocked(BOOLEAN);
ALTER TABLE maestro.program_state DROP COLUMN IF EXISTS tools_unlocked;

-- 3. New RPC: toggle a single tool id on/off (admin only).
CREATE OR REPLACE FUNCTION maestro.toggle_tool(target INTEGER)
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

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE maestro.program_state
  SET
    unlocked_tools = CASE
      WHEN target = ANY(unlocked_tools)
        THEN array_remove(unlocked_tools, target)
      ELSE
        array_append(unlocked_tools, target)
    END,
    updated_at  = now(),
    updated_by  = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_tools INTO result;

  RETURN result;
END;
$$;

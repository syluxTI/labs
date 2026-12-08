-- Migration: Eliminate consultants table — use profiles + user_roles instead
-- The consultants table duplicates data from profiles and doesn't scale for per-role tables.
-- After this migration, consultant_id in consulting_sessions points to profiles.id (= auth.users.id).

BEGIN;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 1. Add consultant-specific columns to profiles
-- ═══════════════════════════════════════════════════════════════════════════════
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS specialties TEXT[],
  ADD COLUMN IF NOT EXISTS google_calendar_id TEXT,
  ADD COLUMN IF NOT EXISTS google_refresh_token TEXT,
  ADD COLUMN IF NOT EXISTS google_calendar_connected BOOLEAN DEFAULT false;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 2. Copy data from consultants → profiles (only rows with a linked user_id)
-- ═══════════════════════════════════════════════════════════════════════════════
UPDATE public.profiles p
SET
  bio = c.bio,
  specialties = c.specialties,
  google_calendar_id = c.google_calendar_id,
  google_refresh_token = c.google_refresh_token,
  google_calendar_connected = COALESCE(c.google_calendar_connected, false)
FROM public.consultants c
WHERE c.user_id = p.id
  AND c.user_id IS NOT NULL;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 3. Remap consulting_sessions.consultant_id from consultants.id → profiles.id
-- ═══════════════════════════════════════════════════════════════════════════════

-- 3a. Add temporary column
ALTER TABLE public.consulting_sessions
  ADD COLUMN new_consultant_id UUID;

-- 3b. Populate from consultants.user_id
UPDATE public.consulting_sessions cs
SET new_consultant_id = c.user_id
FROM public.consultants c
WHERE cs.consultant_id = c.id;

-- 3c. Safety check — abort if any session has no mapping
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.consulting_sessions
    WHERE new_consultant_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Some consulting_sessions have NULL new_consultant_id — cannot proceed. Fix orphaned consultant references first.';
  END IF;
END $$;

-- 3d. Drop old FK, indexes, and column
ALTER TABLE public.consulting_sessions
  DROP CONSTRAINT IF EXISTS consulting_sessions_consultant_id_fkey;

DROP INDEX IF EXISTS idx_consulting_sessions_consultant_id;
DROP INDEX IF EXISTS idx_sessions_consultant_date;

ALTER TABLE public.consulting_sessions
  DROP COLUMN consultant_id;

-- 3e. Rename new column
ALTER TABLE public.consulting_sessions
  RENAME COLUMN new_consultant_id TO consultant_id;

-- 3f. Add NOT NULL constraint + new FK → profiles(id)
ALTER TABLE public.consulting_sessions
  ALTER COLUMN consultant_id SET NOT NULL;

ALTER TABLE public.consulting_sessions
  ADD CONSTRAINT consulting_sessions_consultant_id_fkey
  FOREIGN KEY (consultant_id) REFERENCES public.profiles(id);

-- 3g. Recreate indexes
CREATE INDEX idx_consulting_sessions_consultant_id
  ON public.consulting_sessions(consultant_id);

CREATE INDEX idx_sessions_consultant_date
  ON public.consulting_sessions(consultant_id, session_date);

-- ═══════════════════════════════════════════════════════════════════════════════
-- 4. Update can_view_profile() — let clients see active consultant profiles
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.can_view_profile(_viewer_id uuid, _profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    -- Can view own profile
    _viewer_id = _profile_id
    OR
    -- Staff can view all profiles
    EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = _viewer_id AND ur.role IN ('admin', 'director', 'consultant', 'cs'))
    OR
    -- Client can view their company's chat recipient
    EXISTS (
      SELECT 1 FROM companies c
      WHERE c.chat_recipient_user_id = _profile_id
      AND c.id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
    OR
    -- Client can view active consultant profiles (for scheduling + session display)
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = _profile_id AND ur.role = 'consultant'
    )
    AND (SELECT is_active FROM profiles WHERE id = _profile_id) = true
$$;

-- ═══════════════════════════════════════════════════════════════════════════════
-- 5. Drop consultants table (CASCADE handles triggers, policies, etc.)
-- ═══════════════════════════════════════════════════════════════════════════════
DROP TABLE IF EXISTS public.consultants CASCADE;

COMMIT;

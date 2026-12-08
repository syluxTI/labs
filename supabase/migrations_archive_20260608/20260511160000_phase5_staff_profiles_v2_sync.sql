-- Phase 5: ensure staff_profiles auto-creation works for v2-only staff.
--
-- The existing trigger handle_staff_role_assigned fires on INSERT into
-- shared.user_roles, which mirrors the legacy Vanguard table. A user who is
-- an admin only in maestro.user_roles never triggers it (because shared has
-- no row for them) — the original bug the product owner flagged: Maestro
-- admins were missing staff_profiles entries and thus is_internal_staff()
-- returned false for them.
--
-- Phase 4 fixed the read side (is_internal_staff is now v2-backed).  This
-- migration also fixes the auto-provision side: any insert into v2 with a
-- non-client role creates a staff_profiles row if missing.

-- ===========================================================================
-- 1. Trigger function — auto-create staff_profiles from v2
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.handle_v2_staff_role_assigned()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, shared, pg_temp
AS $$
BEGIN
  IF NEW.role <> 'client'::shared.app_role_v2 THEN
    -- staff_profiles.id FKs to shared.profiles(id), which itself FKs to
    -- auth.users(id). If the profiles row doesn't exist yet (admin created
    -- the user but the profile insert hasn't fired), skip — the existing
    -- profiles trigger will create it later, then this can be retried.
    INSERT INTO public.staff_profiles (id) VALUES (NEW.user_id)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_v2_staff_role_assigned
AFTER INSERT ON shared.user_roles_v2
FOR EACH ROW EXECUTE FUNCTION public.handle_v2_staff_role_assigned();

-- ===========================================================================
-- 2. Backfill — provision staff_profiles for any pre-existing v2 staff that
--    doesn't have one yet (covers the Maestro-admin case)
-- ===========================================================================

INSERT INTO public.staff_profiles (id)
SELECT DISTINCT user_id
FROM shared.user_roles_v2
WHERE role <> 'client'
  AND user_id IN (SELECT id FROM shared.profiles)
ON CONFLICT (id) DO NOTHING;

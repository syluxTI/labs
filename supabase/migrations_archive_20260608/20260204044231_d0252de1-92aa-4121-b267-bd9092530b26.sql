-- Drop the problematic policy that causes infinite recursion
DROP POLICY IF EXISTS "Clients can view team member profiles" ON public.profiles;

-- Create a security definer function to check if user can view a profile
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
    is_internal_staff(_viewer_id)
    OR
    -- Can view team members of own company
    EXISTS (
      SELECT 1 FROM company_team_members ctm
      WHERE ctm.user_id = _profile_id
      AND ctm.company_id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
    OR
    -- Can view chat recipient of own company
    EXISTS (
      SELECT 1 FROM companies c
      WHERE c.chat_recipient_user_id = _profile_id
      AND c.id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
$$;

-- Create new policy using the security definer function
CREATE POLICY "Users can view allowed profiles"
ON public.profiles
FOR SELECT
USING (can_view_profile(auth.uid(), id));
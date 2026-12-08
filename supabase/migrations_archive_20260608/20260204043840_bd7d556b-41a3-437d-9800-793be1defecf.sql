-- Allow clients to view profiles of team members assigned to their company
CREATE POLICY "Clients can view team member profiles"
ON public.profiles
FOR SELECT
USING (
  id IN (
    SELECT ctm.user_id 
    FROM company_team_members ctm
    WHERE ctm.company_id IN (
      SELECT p.company_id 
      FROM profiles p 
      WHERE p.id = auth.uid()
    )
  )
  OR
  id IN (
    SELECT c.chat_recipient_user_id
    FROM companies c
    WHERE c.id IN (
      SELECT p.company_id 
      FROM profiles p 
      WHERE p.id = auth.uid()
    )
  )
);
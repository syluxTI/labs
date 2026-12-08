-- Allow authenticated users to see CS roles in user_roles
-- (mirrors the existing "Authenticated users can view consultant roles" policy)
CREATE POLICY "Authenticated users can view cs roles"
  ON user_roles
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND role = 'cs'::app_role
  );

-- Allow CS users to see all CS assignments in company_team_members
CREATE POLICY "CS staff can view all cs assignments"
  ON company_team_members
  FOR SELECT
  USING (
    role = 'cs'
    AND EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'cs'::app_role
    )
  );

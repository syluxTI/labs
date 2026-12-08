-- Allow clients to update planning_progress on their own company's sessions
CREATE POLICY "Clients can update planning progress"
ON consulting_sessions
FOR UPDATE
USING (
  company_id IN (
    SELECT profiles.company_id
    FROM profiles
    WHERE profiles.id = auth.uid()
  )
)
WITH CHECK (
  company_id IN (
    SELECT profiles.company_id
    FROM profiles
    WHERE profiles.id = auth.uid()
  )
);

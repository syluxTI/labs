-- Allow clients to update their own company (used by the profile typeform)
CREATE POLICY "Clients can update own company profile"
ON companies
FOR UPDATE
USING (id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()))
WITH CHECK (id IN (SELECT profiles.company_id FROM profiles WHERE profiles.id = auth.uid()));

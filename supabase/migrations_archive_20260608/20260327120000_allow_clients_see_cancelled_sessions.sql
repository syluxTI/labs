-- Allow clients to see their own cancelled sessions.
-- The existing "Clients can view own company sessions" policy should already cover this,
-- but the "Authenticated users can view booked session slots" policy (which only allows
-- scheduled/confirmed) may be shadowing it in some Supabase configurations.
-- This explicit policy ensures clients can always see cancelled sessions for their company,
-- which is needed for the one-time reschedule limit check.
CREATE POLICY "Clients can view own cancelled sessions"
ON public.consulting_sessions
FOR SELECT
USING (
  status = 'cancelled'
  AND company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
);

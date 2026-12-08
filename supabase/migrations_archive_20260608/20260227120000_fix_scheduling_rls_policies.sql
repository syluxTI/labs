-- Fix: clients cannot see consultant blocks or other companies' sessions,
-- causing the scheduling calendar to show incorrect availability.
-- The assign-consultant edge function (using adminClient) sees the real
-- conflicts and rejects the booking, producing user-facing errors.

-- 1. Allow any authenticated user to view consultant blocks (date ranges only, not sensitive)
CREATE POLICY "Authenticated users can view blocks"
ON public.consultant_blocks
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- 2. Allow any authenticated user to see scheduled/confirmed sessions across all companies.
-- This is needed so the availability calendar can accurately hide already-booked slots.
-- The existing "Clients can view own company sessions" policy still applies for own-company
-- data (including completed/cancelled sessions). Multiple SELECT policies are OR'd by Postgres.
CREATE POLICY "Authenticated users can view booked session slots"
ON public.consulting_sessions
FOR SELECT
USING (
  auth.uid() IS NOT NULL
  AND status IN ('scheduled', 'confirmed')
);


-- Add OAuth columns to consultants table
ALTER TABLE public.consultants
ADD COLUMN IF NOT EXISTS google_refresh_token text,
ADD COLUMN IF NOT EXISTS google_calendar_connected boolean DEFAULT false;

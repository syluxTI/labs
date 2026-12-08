-- Store delivery telemetry from Resend (email.delivered, email.bounced, etc.).
-- Populated by the `resend-webhook` edge function. Rows are written with the
-- service-role key (RLS bypassed); reads are limited to internal staff.

CREATE TABLE IF NOT EXISTS public.email_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Svix message id from the `svix-id` header. Unique so retried deliveries of
  -- the same event are idempotent (Resend retries on non-2xx).
  svix_id      text UNIQUE,
  event_type   text NOT NULL,             -- e.g. email.delivered, email.bounced
  email_id     text,                       -- Resend email id (data.email_id)
  recipient    text[],                     -- data.to
  sender       text,                       -- data.from
  subject      text,                       -- data.subject
  bounce_type  text,                       -- data.bounce.type when bounced
  payload      jsonb NOT NULL,             -- full event body for forensics
  occurred_at  timestamptz,                -- event created_at reported by Resend
  received_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_events_email_id_idx    ON public.email_events (email_id);
CREATE INDEX IF NOT EXISTS email_events_event_type_idx  ON public.email_events (event_type);
CREATE INDEX IF NOT EXISTS email_events_received_at_idx ON public.email_events (received_at DESC);
-- Fast lookup of problem emails (bounces / complaints) in the dashboard.
CREATE INDEX IF NOT EXISTS email_events_recipient_idx   ON public.email_events USING gin (recipient);

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;

-- Internal staff (admin/director/consultant/cs/...) can read delivery telemetry.
-- No INSERT/UPDATE policy: only the service-role edge function writes here.
CREATE POLICY "Internal staff can read email events"
  ON public.email_events
  FOR SELECT
  USING (public.is_internal_staff(auth.uid()));

COMMENT ON TABLE public.email_events IS
  'Resend webhook delivery events (delivered/bounced/complained/...). Written by the resend-webhook edge function.';

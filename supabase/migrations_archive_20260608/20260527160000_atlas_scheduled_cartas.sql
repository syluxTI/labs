-- Atlas: scheduled delivery queue for "Carta para o Futuro" (d1-b6-carta-futuro).
--
-- The student submits the carta through the existing atlas.activity_submissions
-- table. An INSERT trigger fans the row out into atlas.scheduled_cartas with
-- send_at = now() + 90 days, and a daily pg_cron invokes the
-- atlas-deliver-cartas-futuro edge function to send via Resend.
--
-- A student is allowed to redo (admin Refazer or just re-submit) — to avoid
-- the queue accumulating duplicates per user, the trigger replaces any prior
-- pending carta for the same user before inserting the new one.

-- ───────────────────────────────────────────────────────────────────────
-- Table
CREATE TABLE IF NOT EXISTS atlas.scheduled_cartas (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_id   uuid REFERENCES atlas.activity_submissions(id) ON DELETE CASCADE,
  recipient_email text NOT NULL,
  subject         text NOT NULL,
  body            text NOT NULL,
  signature_png   text NOT NULL,  -- base64 data URL; inlined into the delivered email
  send_at         timestamptz NOT NULL,
  delivered_at    timestamptz,
  status          text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed')),
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scheduled_cartas_status_send_at_idx
  ON atlas.scheduled_cartas (status, send_at);

CREATE INDEX IF NOT EXISTS scheduled_cartas_user_id_idx
  ON atlas.scheduled_cartas (user_id);

-- ───────────────────────────────────────────────────────────────────────
-- RLS: students see only their own; admins see all; service_role bypasses.
ALTER TABLE atlas.scheduled_cartas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS scheduled_cartas_select_own ON atlas.scheduled_cartas;
CREATE POLICY scheduled_cartas_select_own
  ON atlas.scheduled_cartas
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_internal_staff(auth.uid()));

DROP POLICY IF EXISTS scheduled_cartas_admin_all ON atlas.scheduled_cartas;
CREATE POLICY scheduled_cartas_admin_all
  ON atlas.scheduled_cartas
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- No client-side INSERT policy: rows are only inserted by the trigger (which
-- runs with the submission_insert role) and by the service_role worker.

-- ───────────────────────────────────────────────────────────────────────
-- Enqueue trigger on atlas.activity_submissions
CREATE OR REPLACE FUNCTION atlas.enqueue_carta_futuro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = atlas, public, auth
AS $func$
DECLARE
  v_email   text;
  v_subject text;
  v_body    text;
  v_sig     text;
BEGIN
  IF NEW.activity_key <> 'd1-b6-carta-futuro' THEN
    RETURN NEW;
  END IF;

  v_subject := COALESCE(NEW.input->>'assunto', '');
  v_body    := COALESCE(NEW.input->>'corpo', '');
  v_sig     := COALESCE(NEW.input->>'assinatura_png', '');

  IF length(v_subject) = 0 OR length(v_body) = 0 OR length(v_sig) = 0 THEN
    -- Defensive: shouldn't happen with the new component, but don't
    -- enqueue an empty carta if older clients somehow insert one.
    RETURN NEW;
  END IF;

  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = NEW.user_id;
  IF v_email IS NULL OR length(v_email) = 0 THEN
    RETURN NEW;
  END IF;

  -- Replace any pending carta from a previous attempt by the same user.
  DELETE FROM atlas.scheduled_cartas
   WHERE user_id = NEW.user_id AND status = 'pending';

  INSERT INTO atlas.scheduled_cartas
    (user_id, submission_id, recipient_email, subject, body, signature_png, send_at)
  VALUES
    (NEW.user_id, NEW.id, v_email, v_subject, v_body, v_sig, now() + INTERVAL '90 days');

  RETURN NEW;
END;
$func$;

REVOKE ALL ON FUNCTION atlas.enqueue_carta_futuro() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas.enqueue_carta_futuro() TO authenticated, service_role;

DROP TRIGGER IF EXISTS activity_submissions_enqueue_carta_futuro
  ON atlas.activity_submissions;

CREATE TRIGGER activity_submissions_enqueue_carta_futuro
  AFTER INSERT ON atlas.activity_submissions
  FOR EACH ROW
  EXECUTE FUNCTION atlas.enqueue_carta_futuro();

-- ───────────────────────────────────────────────────────────────────────
-- pg_cron: daily sweep at 09:00 UTC (~06:00 BRT). Uses the same shared-secret
-- pattern as core-poll-meeting-transcripts (vault.decrypted_secrets +
-- ATLAS_DELIVER_CARTAS_CRON_SECRET in the function env).
--
-- The secret itself must be present in vault.secrets before this cron fires
-- successfully (set out-of-band, e.g. by an admin via `select vault.create_secret(...)`).
-- If absent, the http_post header degrades to 'Bearer ' which the edge function
-- rejects and logs — no carta will be delivered until the secret is set.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $do$
DECLARE
  v_project_url text := 'https://blrufsaciiefiujeeifn.supabase.co';
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'atlas-deliver-cartas-futuro') THEN
    PERFORM cron.unschedule('atlas-deliver-cartas-futuro');
  END IF;

  PERFORM cron.schedule(
    'atlas-deliver-cartas-futuro',
    '0 9 * * *',
    format($cron$
      SELECT net.http_post(
        url := %L,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || COALESCE(
            (SELECT decrypted_secret FROM vault.decrypted_secrets
              WHERE name = 'atlas_deliver_cartas_cron_secret' LIMIT 1),
            ''
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$, v_project_url || '/functions/v1/atlas-deliver-cartas-futuro')
  );
END
$do$;

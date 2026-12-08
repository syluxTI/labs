-- ============================================================================
-- Match: audit de envios de notificação no interest
-- ============================================================================
--
-- Quando um membro dispara "Dar Match", o edge function match-notify envia
-- email (Resend) e WhatsApp (Zapier webhook). Antes só logava em console;
-- agora gravamos o resultado por interest pra debug e estatística.

BEGIN;

ALTER TABLE match.interests
  ADD COLUMN IF NOT EXISTS notify_email_status    text,
  ADD COLUMN IF NOT EXISTS notify_whatsapp_status text;

COMMENT ON COLUMN match.interests.notify_email_status IS
  'Audit do envio do email (Resend): sent | skipped_no_email | failed:<motivo>';
COMMENT ON COLUMN match.interests.notify_whatsapp_status IS
  'Audit do disparo Zapier webhook: sent | skipped_no_phone | failed:<motivo>';

COMMIT;

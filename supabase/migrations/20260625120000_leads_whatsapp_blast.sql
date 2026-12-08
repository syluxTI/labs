-- leads.whatsapp_blast
--
-- Backs the Salus SP WhatsApp blast system (two edge functions):
--   * whatsapp-blast   (Etapa 1) — imports an .xls of contacts and sends the
--                       `salus_sao_paulo_junho` template to each at 1/sec.
--   * whatsapp-webhook (Etapa 2) — when a contact replies, sends the parabéns
--                       message + "Me inscrever" CTA button and tags them in
--                       Clint. Must never reply twice to the same number.
--
-- One row per (campaign, phone). `phone` is normalized to international digits
-- with no '+' (e.g. 5511999999999) so the outbound import and the inbound
-- webhook key on the same value.
--
-- Idempotency: `reply_sent_at` is the gate. The webhook claims a row with a
-- conditional UPDATE (... WHERE reply_sent_at IS NULL) — Postgres re-checks the
-- predicate under the row lock, so concurrent/duplicate Meta deliveries can
-- never both win the claim, guaranteeing a single reply per number.

CREATE TABLE IF NOT EXISTS "leads"."whatsapp_blast" (
  "id"                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign"            text NOT NULL,
  "nome"                text,
  "phone"              text NOT NULL,

  -- Etapa 1: outbound template send
  "template_status"     text NOT NULL DEFAULT 'pending'
                          CHECK ("template_status" IN ('pending', 'sent', 'failed')),
  "template_message_id" text,
  "template_error"      text,
  "template_sent_at"    timestamptz,

  -- Etapa 2: inbound reply handling (idempotency gate = reply_sent_at)
  "replied_at"          timestamptz,   -- first inbound message observed
  "reply_message_id"    text,          -- our parabéns+CTA send
  "reply_sent_at"       timestamptz,   -- claim/sent marker — gates double reply
  "reply_error"         text,
  "clint_contact_id"    text,
  "clint_tagged_at"     timestamptz,
  "clint_error"         text,

  "created_at"          timestamptz NOT NULL DEFAULT now(),
  "updated_at"          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT "whatsapp_blast_campaign_phone_key" UNIQUE ("campaign", "phone")
);

ALTER TABLE "leads"."whatsapp_blast" OWNER TO "postgres";

-- Drain query for the blast: pending rows for a campaign, oldest first.
CREATE INDEX IF NOT EXISTS "whatsapp_blast_pending_idx"
  ON "leads"."whatsapp_blast" ("campaign", "created_at")
  WHERE "template_status" = 'pending';

-- keep updated_at fresh
CREATE OR REPLACE FUNCTION "leads"."whatsapp_blast_touch_updated_at"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "whatsapp_blast_touch" ON "leads"."whatsapp_blast";
CREATE TRIGGER "whatsapp_blast_touch"
  BEFORE UPDATE ON "leads"."whatsapp_blast"
  FOR EACH ROW EXECUTE FUNCTION "leads"."whatsapp_blast_touch_updated_at"();

-- RLS: edge functions use the service role (bypasses RLS); internal staff get
-- read-only visibility for monitoring the campaign, mirroring leads.leads.
ALTER TABLE "leads"."whatsapp_blast" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read whatsapp_blast" ON "leads"."whatsapp_blast"
  FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "leads"."whatsapp_blast" TO "service_role";
GRANT SELECT ON TABLE "leads"."whatsapp_blast" TO "authenticated";

-- ============================================================================
-- Match: tabela de templates de notificação editáveis pelo admin
-- ============================================================================
--
-- Hoje os subjects/HTML/whatsapp das notificações estão hardcoded nas edge
-- functions match-notify e register-company. Mudar texto exige redeploy.
--
-- Esta migration move pra DB: 6 templates (3 keys × 2 channels), seedados
-- com o conteúdo atual. Edge functions passam a ler/renderizar a partir
-- daqui; se algo falhar, têm fallback pro hardcoded.
--
-- Variáveis suportadas viram convenção `{{snake_case}}` substituídas pelo
-- helper renderTemplate. A coluna `variables jsonb` lista quais são válidas
-- pra cada template (alimenta o painel "Variáveis disponíveis" da UI admin).

BEGIN;

CREATE TABLE IF NOT EXISTS match.notification_templates (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key         TEXT NOT NULL CHECK (key IN ('match_received','match_mutual','referral_joined')),
  channel     TEXT NOT NULL CHECK (channel IN ('email','whatsapp')),
  subject     TEXT,                                    -- só faz sentido pra email
  body        TEXT NOT NULL,
  variables   JSONB NOT NULL DEFAULT '[]'::jsonb,      -- ["sender_name","sender_company",...]
  enabled     BOOLEAN NOT NULL DEFAULT true,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (key, channel)
);

CREATE INDEX idx_match_notification_templates_lookup
  ON match.notification_templates(key, channel) WHERE enabled = true;

COMMENT ON TABLE match.notification_templates IS
  'Templates editáveis pelo admin pra notificações automáticas do Match (email/WhatsApp). Edge functions resolvem por (key, channel), substituem {{var}} pelos valores reais. Fallback hardcoded se DB falhar.';

CREATE OR REPLACE FUNCTION match.touch_notification_template_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_touch_notification_template
  BEFORE UPDATE ON match.notification_templates
  FOR EACH ROW EXECUTE FUNCTION match.touch_notification_template_updated_at();

-- RLS: admin gerencia tudo; service_role bypassa (edge functions).
ALTER TABLE match.notification_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin manages notification templates"
  ON match.notification_templates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

GRANT SELECT, INSERT, UPDATE, DELETE ON match.notification_templates
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Seed: 6 templates com o conteúdo atual hardcoded
-- ---------------------------------------------------------------------------

INSERT INTO match.notification_templates (key, channel, subject, body, variables) VALUES
(
  'match_received',
  'email',
  'Você recebeu um match no BRL Match — {{sender_company}}',
  '<!DOCTYPE html><html><body style="font-family:Inter,system-ui,sans-serif;background:#f5f5f5;margin:0;padding:24px"><table role="presentation" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px"><tr><td><h1 style="margin:0 0 8px;color:#93000E;font-size:22px">Você recebeu um match</h1><p style="margin:0 0 20px;color:#374151;font-size:14px">No BRL Match alguém demonstrou interesse no seu perfil:</p><div style="background:#fafafa;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin-bottom:20px"><p style="margin:0 0 8px;color:#111;font-size:16px"><strong>{{sender_name}}</strong></p><p style="margin:0 0 8px;color:#6b7280;font-size:13px">{{sender_company}}</p>{{product_line}}{{contacts_block}}</div><a href="{{matches_url}}" style="display:inline-block;background:#93000E;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:600;font-size:14px">Ver no BRL Match</a><p style="margin:24px 0 0;color:#9ca3af;font-size:11px">Você está recebendo este email porque seu perfil está publicado no BRL Match.</p></td></tr></table></body></html>',
  '["sender_name","sender_company","product_line","contacts_block","matches_url"]'::jsonb
),
(
  'match_received',
  'whatsapp',
  NULL,
  '🤝 *Você recebeu um match no BRL Match!*

*{{sender_name}}* de *{{sender_company}}* demonstrou interesse no seu perfil.
{{product_text}}{{contacts_text}}

Responda no app: {{matches_url}}',
  '["sender_name","sender_company","product_text","contacts_text","matches_url"]'::jsonb
),
(
  'match_mutual',
  'email',
  '🎉 Match mútuo com {{sender_company}} no BRL Match',
  '<!DOCTYPE html><html><body style="font-family:Inter,system-ui,sans-serif;background:#f5f5f5;margin:0;padding:24px"><table role="presentation" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px"><tr><td><h1 style="margin:0 0 8px;color:#93000E;font-size:22px">Match mútuo!</h1><p style="margin:0 0 20px;color:#374151;font-size:14px">Vocês dois demonstraram interesse — comece a conversa:</p><div style="background:#fafafa;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin-bottom:20px"><p style="margin:0 0 8px;color:#111;font-size:16px"><strong>{{sender_name}}</strong></p><p style="margin:0 0 8px;color:#6b7280;font-size:13px">{{sender_company}}</p>{{product_line}}{{contacts_block}}</div><a href="{{matches_url}}" style="display:inline-block;background:#93000E;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:600;font-size:14px">Ver no BRL Match</a><p style="margin:24px 0 0;color:#9ca3af;font-size:11px">Você está recebendo este email porque seu perfil está publicado no BRL Match.</p></td></tr></table></body></html>',
  '["sender_name","sender_company","product_line","contacts_block","matches_url"]'::jsonb
),
(
  'match_mutual',
  'whatsapp',
  NULL,
  '🎉 *Match mútuo no BRL Match!*

Vocês dois demonstraram interesse. *{{sender_name}}* de *{{sender_company}}* tá pronto pra conversar.
{{product_text}}{{contacts_text}}

Conversa no app: {{matches_url}}',
  '["sender_name","sender_company","product_text","contacts_text","matches_url"]'::jsonb
),
(
  'referral_joined',
  'email',
  '{{invited_name}} se cadastrou usando sua indicação 🎉',
  '<!DOCTYPE html><html><body style="font-family:Inter,system-ui,sans-serif;background:#f5f5f5;margin:0;padding:24px"><table role="presentation" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px"><tr><td><h1 style="margin:0 0 8px;color:#93000E;font-size:22px">Sua indicação se cadastrou!</h1><p style="margin:0 0 20px;color:#374151;font-size:14px">Olá {{referrer_name}}, alguém entrou no BRL Match pelo seu link:</p><div style="background:#fafafa;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin-bottom:20px"><p style="margin:0 0 8px;color:#111;font-size:16px"><strong>{{invited_name}}</strong></p><p style="margin:0 0 8px;color:#6b7280;font-size:13px">{{invited_company}}</p><p style="margin:0;color:#6b7280;font-size:13px">{{invited_email}}</p></div><a href="{{perfil_url}}" style="display:inline-block;background:#93000E;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:600;font-size:14px">Ver minhas indicações</a><p style="margin:24px 0 0;color:#9ca3af;font-size:11px">Você está recebendo este email porque seu link de indicação BRL Match foi usado.</p></td></tr></table></body></html>',
  '["referrer_name","invited_name","invited_company","invited_email","perfil_url"]'::jsonb
),
(
  'referral_joined',
  'whatsapp',
  NULL,
  '🎉 *Sua indicação se cadastrou no BRL Match!*

*{{invited_name}}* de *{{invited_company}}* entrou pela sua indicação.
Email: {{invited_email}}

Veja suas indicações: {{perfil_url}}',
  '["referrer_name","invited_name","invited_company","invited_email","perfil_url"]'::jsonb
)
ON CONFLICT (key, channel) DO NOTHING;

COMMIT;

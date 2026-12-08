CREATE TABLE IF NOT EXISTS public.convite_whatsapp_settings (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled     boolean NOT NULL DEFAULT false,
  instance_id uuid REFERENCES public.whatsapp_instances(id) ON DELETE SET NULL,
  template    text NOT NULL DEFAULT 'Oi, {{primeiro_nome}}! Você recebeu acesso aos conteúdos da BRL Educação: {{produtos}}.

Para criar sua senha e entrar, use este link: {{link}}

Qualquer dúvida, responda esta mensagem.',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.convite_whatsapp_settings IS
  'Integração uazapi dos convites de cadastro (Hub › Configurações › Convite por WhatsApp). Uma linha só; editada pela edge function convite-whatsapp-settings (admin/diretor). O token da instância nunca chega ao navegador.';
COMMENT ON COLUMN public.convite_whatsapp_settings.enabled IS
  'Desligada (false) = o convite sai só por e-mail, mesmo com WhatsApp informado no envio.';
COMMENT ON COLUMN public.convite_whatsapp_settings.instance_id IS
  'Instância de public.whatsapp_instances por onde o convite é enviado. NULL = integração desligada na prática.';
COMMENT ON COLUMN public.convite_whatsapp_settings.template IS
  'Texto da mensagem, com os placeholders {{nome}}, {{primeiro_nome}}, {{produtos}}, {{empresa}} e {{link}}.';

INSERT INTO public.convite_whatsapp_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.convite_whatsapp_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_invites
  ADD COLUMN IF NOT EXISTS client_whatsapp text,
  ADD COLUMN IF NOT EXISTS whatsapp_status  text,
  ADD COLUMN IF NOT EXISTS whatsapp_error   text;

COMMENT ON COLUMN public.client_invites.client_whatsapp IS
  'WhatsApp do convidado em E.164 (+55...), informado no envio. NULL = convite só por e-mail.';
COMMENT ON COLUMN public.client_invites.whatsapp_status IS
  'Resultado do envio por WhatsApp: sent, skipped_* (integração desligada, sem instância ou sem número) ou failed:uazapi_*.';
COMMENT ON COLUMN public.client_invites.whatsapp_error IS
  'Mensagem do erro quando whatsapp_status começa com failed.';

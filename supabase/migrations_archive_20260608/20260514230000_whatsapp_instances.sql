-- =========================================================================
-- whatsapp_instances — registry of uazapi WhatsApp instances used by
-- edge functions (clint-webhook, process-notification-event, etc.).
--
-- Each row holds the connection details for one WhatsApp number/instance
-- managed via the uazapi gateway. Edge functions read from this table
-- via the service role; the frontend should never read api_key.
-- =========================================================================

CREATE TABLE public.whatsapp_instances (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,
  api_url     TEXT NOT NULL,
  api_key     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'disconnected'
              CHECK (status IN ('disconnected', 'connecting', 'connected')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER set_updated_at_whatsapp_instances
  BEFORE UPDATE ON public.whatsapp_instances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.whatsapp_instances IS
  'uazapi WhatsApp instances used by edge functions. api_key is sensitive — service role only.';
COMMENT ON COLUMN public.whatsapp_instances.name IS
  'Human-readable label, matches uazapi instance name (e.g. "Comercial - Automação"). Used as lookup key from functions.';
COMMENT ON COLUMN public.whatsapp_instances.api_url IS
  'Base URL of the uazapi server (no trailing slash), e.g. https://brleducacao.uazapi.com.';
COMMENT ON COLUMN public.whatsapp_instances.api_key IS
  'Per-instance token sent in the "token" header to uazapi.';

-- RLS: lock everything down. Service role bypasses RLS, which is the only
-- caller we want today. Add per-role policies later if a UI ever needs read access.
ALTER TABLE public.whatsapp_instances ENABLE ROW LEVEL SECURITY;

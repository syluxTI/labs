-- Disparo TURBO (WhatsApp) — funil interativo do whatsapp-webhook.
--
-- 1. public.clint_forwarded_deals ganha contact_name + tags: quando o contato
--    clica em qualquer botão do funil, o webhook grava o nome do perfil do
--    WhatsApp e adiciona a tag 'disparo_turbo' em todas as linhas daquele
--    telefone.
-- 2. leads.turbo_funnel — estado do funil por telefone (máquina de estados do
--    webhook). `stage` = última mensagem enviada (1..4). O avanço de estágio é
--    um UPDATE condicional (WHERE stage = N), no mesmo padrão de claim do
--    leads.whatsapp_blast: retries/duplicatas da Meta nunca reenviam uma etapa.
-- 3. Bucket público `whatsapp-media` — os vídeos do funil são enviados por
--    link (Cloud API busca a URL pública; media ID da Meta expira em 30 dias).

-- 1. Tag + nome na clint_forwarded_deals ------------------------------------------
ALTER TABLE public.clint_forwarded_deals
  ADD COLUMN IF NOT EXISTS contact_name text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.clint_forwarded_deals.contact_name IS
  'Nome do perfil do WhatsApp, capturado quando o contato interage com um funil (ex.: disparo TURBO).';
COMMENT ON COLUMN public.clint_forwarded_deals.tags IS
  'Tags de campanha. disparo_turbo = clicou em algum botão do funil TURBO.';

CREATE INDEX IF NOT EXISTS clint_forwarded_deals_tags_idx
  ON public.clint_forwarded_deals USING gin (tags);

-- 2. Estado do funil ---------------------------------------------------------------
-- stage: 1 = msg de abertura enviada; 2 = vídeo depoimento enviado;
--        3 = vídeo turbo enviado; 4 = link de inscrição enviado (fim do funil).
CREATE TABLE IF NOT EXISTS leads.turbo_funnel (
  phone           text PRIMARY KEY, -- dígitos internacionais sem '+' (5511999999999)
  nome            text,             -- nome do perfil WhatsApp (melhor esforço)
  stage           smallint NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 4),
  opted_out_at    timestamptz,      -- clicou "Não tenho interesse" (em qualquer etapa)
  completed_at    timestamptz,      -- clicou "Quero participar" na etapa final
  tagged_at       timestamptz,      -- nome+tag propagados para clint_forwarded_deals
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE leads.turbo_funnel OWNER TO postgres;

DROP TRIGGER IF EXISTS turbo_funnel_touch ON leads.turbo_funnel;
CREATE TRIGGER turbo_funnel_touch
  BEFORE UPDATE ON leads.turbo_funnel
  FOR EACH ROW EXECUTE FUNCTION leads.whatsapp_blast_touch_updated_at();

-- RLS: edge function usa service role (bypassa RLS); staff interno tem leitura
-- para acompanhar a campanha, espelhando leads.whatsapp_blast.
ALTER TABLE leads.turbo_funnel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can read turbo_funnel" ON leads.turbo_funnel;
CREATE POLICY "Staff can read turbo_funnel" ON leads.turbo_funnel
  FOR SELECT USING (public.is_internal_staff(auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE leads.turbo_funnel TO service_role;
GRANT SELECT ON TABLE leads.turbo_funnel TO authenticated;

-- 3. Propagação de nome + tag para clint_forwarded_deals ---------------------------
-- Chamada pelo webhook a cada clique de botão. Idempotente: a tag só é
-- adicionada uma vez, e o nome não sobrescreve um valor já preenchido com NULL.
-- O telefone da tabela está em formato nacional (sem 55) e pode ter pontuação;
-- o webhook recebe o formato internacional — a comparação normaliza os dois.
CREATE OR REPLACE FUNCTION leads.turbo_tag_clint_deals(p_phone text, p_nome text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_national text := CASE WHEN p_phone LIKE '55%' THEN substr(p_phone, 3) ELSE p_phone END;
  v_count integer;
BEGIN
  UPDATE public.clint_forwarded_deals
  SET contact_name = COALESCE(p_nome, contact_name),
      tags = CASE
               WHEN tags @> ARRAY['disparo_turbo'] THEN tags
               ELSE array_append(tags, 'disparo_turbo')
             END
  WHERE regexp_replace(coalesce(contact_phone, ''), '\D', '', 'g') IN (p_phone, v_national);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION leads.turbo_tag_clint_deals(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION leads.turbo_tag_clint_deals(text, text) TO service_role;

-- 4. Bucket público para os vídeos do funil ----------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'whatsapp-media',
  'whatsapp-media',
  true,      -- público: a Cloud API busca o vídeo pela URL /object/public/...
  16777216,  -- 16 MB — limite de vídeo da própria Cloud API
  ARRAY['video/mp4', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

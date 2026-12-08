-- BRL Match — WhatsApp configurado pelo admin (Match › Configurações › WhatsApp).
--
-- Até aqui os avisos de WhatsApp do Match (match recebido, match mútuo,
-- indicação cadastrada) usavam "qualquer" linha de public.whatsapp_instances
-- (`.limit(1)`), sem escolha de ninguém — e a instância que caía ali respondia
-- 503 desde o fim de julho. Agora o admin escolhe (ou cadastra) a instância
-- uazapi do Match; todos os avisos do Match saem por ela, inclusive o aviso de
-- nova empresa do interesse com os botões Match / Recomendar / Ignorar, cujos
-- cliques voltam pelo webhook da instância (edge function
-- match-whatsapp-webhook). Sem instância escolhida, o WhatsApp do Match fica
-- desligado (status `skipped_not_configured`); push e e-mail seguem.
--
-- 1. match.whatsapp_settings — uma linha só: a instância escolhida.
-- 2. match.whatsapp_processed — ids de mensagens do webhook já tratadas (a
--    uazapi pode entregar o mesmo clique mais de uma vez).
-- Escrita e leitura só pelas edge functions (service role): o token da
-- instância nunca chega ao navegador.

CREATE TABLE IF NOT EXISTS match.whatsapp_settings (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  instance_id uuid REFERENCES public.whatsapp_instances(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE match.whatsapp_settings IS
  'Instância uazapi (public.whatsapp_instances) usada por todos os avisos de WhatsApp do BRL Match. Uma linha só; editada pela edge function match-whatsapp-settings (admin).';

INSERT INTO match.whatsapp_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS match.whatsapp_processed (
  message_id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE match.whatsapp_processed IS
  'Mensagens do webhook da uazapi já tratadas por match-whatsapp-webhook (evita responder duas vezes ao mesmo clique). Linhas com mais de 7 dias são apagadas pela própria função.';

CREATE INDEX IF NOT EXISTS whatsapp_processed_created_idx ON match.whatsapp_processed (created_at);

ALTER TABLE match.whatsapp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.whatsapp_processed ENABLE ROW LEVEL SECURITY;

-- Mesma exigência de acesso das demais tabelas do schema
-- (20261019120000_match_pwa_acesso_swipes_push). Sem policy permissiva: só o
-- service role lê e grava.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['whatsapp_settings', 'whatsapp_processed']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON match.%I', 'Match: exige acesso ao produto', t);
    EXECUTE format(
      'CREATE POLICY %I ON match.%I AS RESTRICTIVE FOR ALL TO authenticated, anon '
      'USING ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name))) '
      'WITH CHECK ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name)))',
      'Match: exige acesso ao produto', t, 'match', 'match'
    );
  END LOOP;
END $$;

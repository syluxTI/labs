-- BRL-348 — leitura POR USUÁRIO no chat de grupo do CORE.
--
-- Problema: `chat_messages.is_read` é um booleano ÚNICO na mensagem. No grupo
-- do CORE (todos os consultores/CS são membros), quando um consultor abre a
-- conversa o is_read vira true "pra todo mundo" — aí o CS deixa de ver o
-- badge/notificação mesmo sem ter visto a mensagem.
--
-- Solução: uma tabela de leituras por usuário. `is_read` continua servindo
-- pro indicador "Visto em" do cliente (basta 1 staff ver), mas os badges e
-- notificações do staff passam a olhar "EU já li?" via chat_message_reads.
--
-- Idempotente (IF NOT EXISTS / DROP POLICY IF EXISTS / CREATE OR REPLACE).

-- 1. Tabela de leituras por usuário --------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_message_reads (
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_message_reads_user ON public.chat_message_reads (user_id);

ALTER TABLE public.chat_message_reads ENABLE ROW LEVEL SECURITY;

-- Cada usuário gerencia só as próprias marcações de leitura.
DROP POLICY IF EXISTS "chat reads: manage own" ON public.chat_message_reads;
CREATE POLICY "chat reads: manage own" ON public.chat_message_reads
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 2. Marca as mensagens de cliente de uma company CORE como lidas pelo user ----
CREATE OR REPLACE FUNCTION public.mark_core_chat_read(p_company_id uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$
  INSERT INTO public.chat_message_reads (message_id, user_id)
  SELECT m.id, auth.uid()
  FROM public.chat_messages m
  WHERE m.company_id = p_company_id
    AND m.product = 'core'
    AND m.sender_type = 'client'
    AND auth.uid() IS NOT NULL
    AND public.is_internal_staff(auth.uid())
  ON CONFLICT (message_id, user_id) DO NOTHING;
$$;

-- 3. Company_ids CORE com >=1 mensagem de cliente NÃO lida pelo user atual ------
CREATE OR REPLACE FUNCTION public.core_unread_companies_for_me()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT DISTINCT m.company_id
  FROM public.chat_messages m
  WHERE m.product = 'core'
    AND m.sender_type = 'client'
    AND auth.uid() IS NOT NULL
    AND public.is_internal_staff(auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_reads r
      WHERE r.message_id = m.id AND r.user_id = auth.uid()
    );
$$;

-- 4. Message_ids que o user já leu entre as companies dadas --------------------
CREATE OR REPLACE FUNCTION public.core_my_read_message_ids(p_company_ids uuid[])
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT r.message_id
  FROM public.chat_message_reads r
  JOIN public.chat_messages m ON m.id = r.message_id
  WHERE r.user_id = auth.uid()
    AND auth.uid() IS NOT NULL
    AND public.is_internal_staff(auth.uid())
    AND m.product = 'core'
    AND m.company_id = ANY(p_company_ids);
$$;

GRANT EXECUTE ON FUNCTION public.mark_core_chat_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.core_unread_companies_for_me() TO authenticated;
GRANT EXECUTE ON FUNCTION public.core_my_read_message_ids(uuid[]) TO authenticated;
